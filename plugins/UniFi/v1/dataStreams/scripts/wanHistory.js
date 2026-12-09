// ISP metrics are reported per Site Manager site, keyed wan, wan2, ... with no id shared with the Network
// API's WAN objects. The scoped WAN is matched to its series by that key, read from the console's network
// configuration. When the key can't be read, the Network API WAN name is matched against the ISP name in
// the metrics, and a site with a single WAN on each side is paired directly. Anything ambiguous or
// unmatched returns no rows and a warning, never a guess.
const prop = (v) => (Array.isArray(v) ? v[0] : v);
const wan = context.objects[0] || {};
const hostId = prop(wan.hostId);
const wanId = prop(wan.rawId);
const networkSiteId = prop(wan.networkSiteId);
const norm = (s) => String(s ?? '').trim().toLowerCase();
const network = `https://${url.host}/v1/connector/consoles/${encodeURIComponent(hostId)}/proxy/network`;
const connector = `${network}/integration/v1/sites`;
const getJson = async (u) => {
    try {
        const res = await fetch(u, { headers: { 'X-API-KEY': headers['X-API-KEY'] } });
        return res.ok ? await res.json() : null;
    } catch (e) {
        return null;
    }
};
// Site Manager lists are paged by nextToken; a failed page ends the list with what was read
const getList = async (u) => {
    const rows = [];
    let token = null;
    do {
        const body = await getJson(`${u}${token ? `?nextToken=${encodeURIComponent(token)}` : ''}`);
        rows.push(...(body?.data ?? []));
        token = body?.nextToken ?? null;
    } while (token);
    return rows;
};
let smSitesCache;
const getSmSites = async () => (smSitesCache ??= await getList(`https://${url.host}/v1/sites`));

// The WAN's own name and the number of WANs on its site, from the Network API
const wanList = await getJson(`${connector}/${networkSiteId}/wans?limit=200`);
const siteWans = wanList?.data ?? [];
const self = siteWans.find((w) => w.id === wanId);
const wanName = self?.name ?? String(prop(wan.name) ?? '').replace(/^.*? \/ /, '');

// The WAN's key on its site (WAN, WAN2, ...), which Site Manager and the speed test results also use, from the
// console's network configuration (undocumented Network endpoint). A WAN has the same name there as in the
// Network API, and names are unique on a site. Only the key is read: the record also holds WAN credentials.
const wanKeyFor = async (ref) => {
    if (!ref) return null;
    const conf = await getJson(`${network}/api/s/${encodeURIComponent(ref)}/rest/networkconf`);
    const hits = (conf?.data ?? []).filter((n) => n.purpose === 'wan' && norm(n.name) === norm(wanName));
    return hits.length === 1 && hits[0].wan_networkgroup ? norm(hits[0].wan_networkgroup) : null;
};

// The Site Manager site for this Network site: by host, and by internal reference when the host has several
let candidates = (data.data || []).filter((s) => s.hostId === hostId);
if (candidates.length > 1) {
    const sites = await getJson(connector);
    const ref = sites?.data?.find((s) => s.id === networkSiteId)?.internalReference;
    const smSiteIds = (await getSmSites())
        .filter((s) => s.hostId === hostId && s.meta?.name === ref)
        .map((s) => s.siteId);
    candidates = candidates.filter((s) => smSiteIds.includes(s.siteId));
}

// The Site Manager site's name is the Network site's internal reference
const entry = candidates[0];
const smSite = entry
    ? (await getSmSites()).find((s) => s.hostId === entry.hostId && s.siteId === entry.siteId)
    : null;

// Each WAN key in the site's series and the ISP name it reports
const periods = entry?.periods ?? [];
const isps = {};
for (const p of periods) {
    for (const [key, m] of Object.entries(p.data ?? {})) {
        if (m?.ispName) isps[key] = m.ispName;
        else if (!(key in isps)) isps[key] = null;
    }
}
const keys = Object.keys(isps);

const wanKey = await wanKeyFor(smSite?.meta?.name);
let match = wanKey
    ? keys.filter((k) => norm(k) === wanKey)
    : keys.filter((k) => isps[k] && norm(isps[k]) === norm(wanName));
if (!wanKey && match.length === 0 && siteWans.length === 1 && keys.length === 1) {
    match = keys;
}

if (candidates.length !== 1 || match.length !== 1) {
    api.report.warning(
        match.length > 1
            ? `WAN "${wanName}" matches ${match.length} Site Manager WAN connections by ISP name; history not reported`
            : wanKey
              ? `Site Manager reports no ${wanKey.toUpperCase()} connection for WAN "${wanName}"; history not reported`
              : `No Site Manager WAN connection matches WAN "${wanName}" (its WAN key could not be read, and no ISP name matches); history not reported`
    );
    result = [];
} else {
    const key = match[0];

    // Measured speed: the latest passed speed test (that direction above zero) at or before each period,
    // from the console's speed test results (undocumented Network endpoint, keyed WAN, WAN2, ...). Download
    // and upload are looked up separately, as a test can pass in one direction only. A read failure leaves
    // the measured speeds null with a warning. Site Manager's own speed values are the configured speed.
    const passed = { download: [], upload: [] };
    const body = smSite?.meta?.name
        ? await getJson(
              `https://${url.host}/v1/connector/consoles/${encodeURIComponent(hostId)}/proxy/network/v2/api/site/${encodeURIComponent(smSite.meta.name)}/speedtest`
          )
        : null;
    if (!body) {
        api.report.warning('The speed test results could not be read from the console; measured speeds are not reported');
    }
    for (const r of [...(body?.data ?? [])].sort((a, b) => a.time - b.time)) {
        if (String(r.wan_networkgroup ?? '').toLowerCase() !== key.toLowerCase()) continue;
        if (r.download_mbps > 0) passed.download.push({ time: r.time, mbps: r.download_mbps });
        if (r.upload_mbps > 0) passed.upload.push({ time: r.time, mbps: r.upload_mbps });
    }
    const latest = (list, at) => {
        let found = null;
        for (const t of list) {
            if (t.time > at) break;
            found = t;
        }
        return found;
    };

    result = periods
        .filter((p) => p.data?.[key])
        .map((p) => {
            const m = p.data[key];
            const at = Date.parse(p.metricTime);
            const down = latest(passed.download, at);
            const up = latest(passed.upload, at);
            return {
                timestamp: p.metricTime,
                avgLatency: m.avgLatency ?? null,
                maxLatency: m.maxLatency ?? null,
                packetLoss: m.packetLoss ?? null,
                downtime: m.downtime ?? null,
                download_kbps: down ? down.mbps * 1000 : null,
                upload_kbps: up ? up.mbps * 1000 : null,
                speedTestAt: down ? new Date(down.time).toISOString() : null,
                uploadSpeedTestAt: up ? new Date(up.time).toISOString() : null,
                configuredDownload_kbps: m.download_kbps ?? null,
                configuredUpload_kbps: m.upload_kbps ?? null,
                uptime: m.uptime ?? null,
                ispName: m.ispName ?? null,
                wanKey: key,
                hostId: entry.hostId ?? null,
                siteId: entry.siteId ?? null
            };
        });
}
