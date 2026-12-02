// Adds the site each row belongs to, so rows from several sites can be told apart and imported
// objects can be related to their site and console. Clients also get their MAC address in the form
// Site Manager uses for device IDs, and the name of the device they connect through (looked up with
// one request per page). If the device lookup fails the clients are still returned without it.
const prop = (v) => (Array.isArray(v) ? v[0] : v);
const site = context.objects[0] || {};
const hostId = prop(site.hostId);
const consoleName = prop(site.consoleName);
const networkSiteId = prop(site.networkSiteId);
const normaliseMac = (mac) => (mac || '').replace(/[^0-9a-fA-F]/g, '').toUpperCase();

const devicesById = {};
const clients = data.data || [];
// The empty page that ends paging needs no lookup
if (clients.length) try {
    const apiKey = headers['X-API-KEY'] ?? headers['x-api-key'];
    const base = `https://${url.host}/v1/connector/consoles/${encodeURIComponent(hostId)}/proxy/network/integration/v1/sites/${encodeURIComponent(networkSiteId)}/devices`;
    for (let offset = 0; ; offset += 200) {
        const resp = await fetch(`${base}?limit=200&offset=${offset}`, {
            headers: { 'X-API-KEY': apiKey, Accept: 'application/json' }
        });
        if (!resp.ok) {
            throw new Error(`${resp.status} ${resp.statusText}`);
        }
        const page = await resp.json();
        for (const d of page.data || []) {
            devicesById[d.id] = { name: d.name ?? null, mac: normaliseMac(d.macAddress) || null };
        }
        if (!page.data?.length || offset + 200 >= (page.totalCount ?? 0)) {
            break;
        }
    }
} catch (err) {
    api.report.warning(`Couldn't read the site's devices, so uplink device names are missing: ${err.message}`);
}

result = (data.data || []).map((r) => {
    const uplink = devicesById[r.uplinkDeviceId];
    return {
        ...r,
        ...(r.macAddress ? { clientMac: normaliseMac(r.macAddress) } : {}),
        objectId: `${hostId}-${r.id}`,
        objectName: `${consoleName} / ${r.name}`,
        site: prop(site.name),
        siteKey: prop(site.rawId),
        networkSiteId,
        hostId,
        uplinkDeviceName: uplink?.name ?? null,
        uplinkDeviceSourceId: uplink?.mac ?? null
    };
});
