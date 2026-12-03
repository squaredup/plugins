// Site Manager reports WAN health per site, keyed WAN, WAN2, ... with no id shared with the Network
// API's WAN objects. The WAN is matched to its Site Manager entry by that key, read from the console's
// network configuration. When the key can't be read, the Network API WAN name is matched against the
// ISP name Site Manager reports, and a site with a single WAN on each side is paired directly.
// Anything ambiguous or unmatched returns the WAN with an unknown state and a warning, never a guess.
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

// The Site Manager site for this Network site: by host, and by internal reference when the host has several
let candidates = sitesComplete ? smSites.filter((s) => s.hostId === hostId) : [];
let ref = candidates[0]?.meta?.name;
if (candidates.length > 1) {
    const sites = await getJson(connector);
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

const base = { name: wanName, id: wanId };
if (match.length !== 1) {
    api.report.warning(
        !sitesComplete
            ? 'The Site Manager site list could not be read in full; health not reported'
            : match.length > 1
              ? `WAN "${wanName}" matches ${match.length} Site Manager WAN connections by ISP name; health not reported`
              : wanKey
                ? `Site Manager reports no ${wanKey.toUpperCase()} connection for WAN "${wanName}"; health not reported`
                : `No Site Manager WAN connection matches WAN "${wanName}" (its WAN key could not be read, and no ISP name matches); health not reported`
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
