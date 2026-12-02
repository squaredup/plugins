// The console's speed test results (undocumented Network endpoint) cover every WAN on the site, keyed
// WAN, WAN2, ... like Site Manager's WAN statistics. The scoped WAN is matched to its key by name: the
// Network API WAN name against the ISP name Site Manager reports. A site with a single WAN on each side
// is paired directly. Anything ambiguous or unmatched returns no rows and a warning, never a guess.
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
        return res.ok ? await res.json() : null;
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

// The Site Manager site (and the site's internal reference, which is its name there)
let candidates = (data.data || []).filter((s) => s.hostId === hostId);
let ref = candidates[0]?.meta?.name;
if (candidates.length > 1) {
    const sites = await getJson(`${console_}/integration/v1/sites?limit=200`);
    ref = sites?.data?.find((s) => s.id === networkSiteId)?.internalReference;
    candidates = candidates.filter((s) => s.meta?.name === ref);
}
const entries = Object.entries(candidates[0]?.statistics?.wans ?? {});

let match = entries.filter(([, w]) => w.ispInfo?.name && norm(w.ispInfo.name) === norm(wanName));
if (match.length === 0 && siteWans.length === 1 && entries.length === 1) {
    match = entries;
}

result = [];
if (candidates.length !== 1 || match.length !== 1 || !ref) {
    api.report.warning(
        match.length > 1
            ? `WAN "${wanName}" matches ${match.length} Site Manager WAN connections by ISP name; speed tests not reported`
            : `No Site Manager WAN connection matches WAN "${wanName}" (it is matched by ISP name); speed tests not reported`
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
