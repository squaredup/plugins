// The console's speed test results (undocumented Network endpoint) cover every WAN on the site, keyed
// WAN, WAN2, ... like Site Manager's WAN statistics. The scoped WAN's key is read from the console's
// network configuration. When it can't be read, the Network API WAN name is matched against the ISP name
// Site Manager reports, and a site with a single WAN on each side is paired directly. Anything ambiguous
// or unmatched returns no rows and a warning, never a guess.
const prop = (v) => (Array.isArray(v) ? v[0] : v);
const wan = context.objects[0] || {};
const hostId = prop(wan.hostId);
const wanId = prop(wan.rawId);
const networkSiteId = prop(wan.networkSiteId);
const norm = (s) => String(s ?? '').trim().toLowerCase();
const console_ = `https://${url.host}/v1/connector/consoles/${encodeURIComponent(hostId)}/proxy/network`;
const getJson = async (u) => {
    try {
        const res = await fetch(u, { headers: { 'X-API-KEY': headers['X-API-KEY'] } });
        if (!res.ok) {
            api.report.warning(`Request failed: HTTP ${res.status}`);
            return null;
        }
        return await res.json();
    } catch (err) {
        api.report.warning(`Request failed: ${err.message}`);
        return null;
    }
};

// The WAN's own name and the number of WANs on its site, from the Network API
const wanList = await getJson(`${console_}/integration/v1/sites/${networkSiteId}/wans?limit=200`);
const siteWans = wanList?.data ?? [];
const self = siteWans.find((w) => w.id === wanId);
const wanName = self?.name ?? String(prop(wan.name) ?? '').replace(/^.*? \/ /, '');

// The WAN's key on its site (WAN, WAN2, ...), which Site Manager and the speed test results also use, from the
// console's network configuration (undocumented Network endpoint). A WAN has the same name there as in the
// Network API, and names are unique on a site. Only the key is read: the record also holds WAN credentials.
const wanKeyFor = async (ref) => {
    if (!ref) return null;
    const conf = await getJson(`${console_}/api/s/${encodeURIComponent(ref)}/rest/networkconf`);
    const hits = (conf?.data ?? []).filter((n) => n.purpose === 'wan' && norm(n.name) === norm(wanName));
    return hits.length === 1 && hits[0].wan_networkgroup ? norm(hits[0].wan_networkgroup) : null;
};

// Site Manager lists are paged by nextToken: the first page arrives as data, later pages are read here.
// A failed page leaves no site to choose from, as a partial list could offer another site on the same host.
const smSites = [...(data.data ?? [])];
let sitesComplete = true;
for (let token = data.nextToken; token; ) {
    const page = await getJson(`https://${url.host}/v1/sites?nextToken=${encodeURIComponent(token)}`);
    if (!page) {
        sitesComplete = false;
        break;
    }
    smSites.push(...(page.data ?? []));
    token = page.nextToken ?? null;
}

// The Site Manager site (and the site's internal reference, which is its name there)
let candidates = sitesComplete ? smSites.filter((s) => s.hostId === hostId) : [];
let ref = candidates[0]?.meta?.name;
if (candidates.length > 1) {
    const sites = await getJson(`${console_}/integration/v1/sites?limit=200`);
    ref = sites?.data?.find((s) => s.id === networkSiteId)?.internalReference;
    candidates = candidates.filter((s) => s.meta?.name === ref);
}
const entries = Object.entries(candidates[0]?.statistics?.wans ?? {});

const wanKey = await wanKeyFor(ref);
let match = wanKey
    ? entries.filter(([k]) => norm(k) === wanKey)
    : entries.filter(([, w]) => w.ispInfo?.name && norm(w.ispInfo.name) === norm(wanName));
if (!wanKey && match.length === 0 && siteWans.length === 1 && entries.length === 1) {
    match = entries;
}

result = [];
if (candidates.length !== 1 || match.length !== 1 || !ref) {
    api.report.warning(
        !sitesComplete
            ? 'The Site Manager site list could not be read in full; speed tests not reported'
            : match.length > 1
              ? `WAN "${wanName}" matches ${match.length} Site Manager WAN connections by ISP name; speed tests not reported`
              : wanKey
                ? `Site Manager reports no ${wanKey.toUpperCase()} connection for WAN "${wanName}"; speed tests not reported`
                : `No Site Manager WAN connection matches WAN "${wanName}" (its WAN key could not be read, and no ISP name matches); speed tests not reported`
    );
} else {
    const key = match[0][0];
    const body = await getJson(`${console_}/v2/api/site/${encodeURIComponent(ref)}/speedtest`);
    if (!body) {
        api.report.warning('The speed test results could not be read from the console');
    } else {
        // The endpoint ignores any range, so both ends of the timeframe are applied here
        const start = Date.parse(context.timeframe?.start);
        const end = Date.parse(context.timeframe?.end);
        result = (body.data || [])
            .filter((r) => r.wan_networkgroup === key)
            .filter((r) => (Number.isNaN(start) || r.time >= start) && (Number.isNaN(end) || r.time <= end))
            .sort((a, b) => a.time - b.time)
            .map((r) => {
                const download = r.download_mbps > 0 ? r.download_mbps : null;
                const upload = r.upload_mbps > 0 ? r.upload_mbps : null;
                const passed = download !== null && upload !== null;
                const failed = download === null && upload === null;
                return {
                    id: r.id,
                    timestamp: new Date(r.time).toISOString(),
                    download,
                    upload,
                    latencyMs: failed && !(r.latency_ms > 0) ? null : (r.latency_ms ?? null),
                    result: passed ? 'Passed' : failed ? 'Failed' : 'Partial',
                    state: passed ? 'success' : failed ? 'error' : 'warning',
                    interfaceName: r.interface_name ?? null,
                    wanKey: r.wan_networkgroup ?? null
                };
            });
    }
}
