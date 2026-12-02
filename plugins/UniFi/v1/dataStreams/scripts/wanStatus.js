// Site Manager reports WAN health per site, keyed WAN, WAN2, ... with no id shared with the Network
// API's WAN objects. The WAN is matched to its Site Manager entry by name: the Network API WAN name
// against the ISP name Site Manager reports. A site with a single WAN on each side is paired directly.
// Anything ambiguous or unmatched returns the WAN with an unknown state and a warning, never a guess.
const prop = (v) => (Array.isArray(v) ? v[0] : v);
const wan = context.objects[0] || {};
const hostId = prop(wan.hostId);
const wanId = prop(wan.rawId);
const networkSiteId = prop(wan.networkSiteId);
const norm = (s) => String(s ?? '').trim().toLowerCase();
const connector = `https://${url.host}/v1/connector/consoles/${encodeURIComponent(hostId)}/proxy/network/integration/v1/sites`;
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
const wanList = await getJson(`${connector}/${networkSiteId}/wans?limit=200`);
const siteWans = wanList?.data ?? [];
const self = siteWans.find((w) => w.id === wanId);
const wanName = self?.name ?? String(prop(wan.name) ?? '').replace(/^.*? \/ /, '');

// The Site Manager site for this Network site: by host, and by internal reference when the host has several
let candidates = (data.data || []).filter((s) => s.hostId === hostId);
if (candidates.length > 1) {
    const sites = await getJson(connector);
    const ref = sites?.data?.find((s) => s.id === networkSiteId)?.internalReference;
    candidates = candidates.filter((s) => s.meta?.name === ref);
}
const entries = Object.entries(candidates[0]?.statistics?.wans ?? {});

let match = entries.filter(([, w]) => w.ispInfo?.name && norm(w.ispInfo.name) === norm(wanName));
if (match.length === 0 && siteWans.length === 1 && entries.length === 1) {
    match = entries;
}

const base = { name: wanName, id: wanId };
if (match.length !== 1) {
    api.report.warning(
        match.length > 1
            ? `WAN "${wanName}" matches ${match.length} Site Manager WAN connections by ISP name; health not reported`
            : `No Site Manager WAN connection matches WAN "${wanName}" (it is matched by ISP name); health not reported`
    );
    // Every column is present, so the WAN's tiles show blanks rather than failing on a missing column
    result = [
        {
            ...base,
            wanKey: null,
            isp: null,
            ispOrganization: null,
            asn: null,
            externalIp: null,
            portUp: null,
            uptime: null,
            failoverPriority: null,
            issues: null,
            state: 'unknown'
        }
    ];
} else {
    const [key, w] = match[0];
    const uptime = w.wanUptime ?? null;
    const portUp = w.portUp ?? null;
    result = [
        {
            ...base,
            wanKey: key,
            isp: w.ispInfo?.name ?? null,
            ispOrganization: w.ispInfo?.organization ?? null,
            asn: w.ispInfo?.asn ?? null,
            externalIp: w.externalIp ?? null,
            portUp,
            uptime,
            failoverPriority: w.failoverPriority ?? null,
            issues: w.wanIssues?.length ?? 0,
            state:
                portUp === false || (uptime !== null && uptime < 90)
                    ? 'error'
                    : uptime !== null && uptime < 98
                      ? 'warning'
                      : portUp === true && uptime !== null
                        ? 'success'
                        : 'unknown'
        }
    ];
}
