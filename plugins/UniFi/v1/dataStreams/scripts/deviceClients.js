// The clients API can't filter by uplink device, so the site's clients are paged by the stream and
// the ones connected through this device are kept here. Wireless clients get their Wi-Fi experience
// from the Network application's topology (not part of the documented API), read once per page;
// if it can't be read the clients are still returned without those columns.
const prop = (v) => (Array.isArray(v) ? v[0] : v);
const device = context.objects[0] || {};
const hostId = prop(device.hostId);
const networkSiteId = prop(device.networkSiteId);
const deviceId = prop(device.networkDeviceId);
const normaliseMac = (mac) => (mac || '').replace(/[^0-9a-fA-F]/g, '').toUpperCase();
const bands = { ng: '2.4 GHz', na: '5 GHz', '6e': '6 GHz' };

const mine = (data.data || []).filter((c) => c.uplinkDeviceId === deviceId);

const wifi = {};
if (mine.some((c) => c.type === 'WIRELESS')) {
    try {
        const apiKey = headers['X-API-KEY'] ?? headers['x-api-key'];
        const connector = `https://${url.host}/v1/connector/consoles/${encodeURIComponent(hostId)}/proxy/network`;
        const getJson = async (u) => {
            const resp = await fetch(u, { headers: { 'X-API-KEY': apiKey, Accept: 'application/json' } });
            if (!resp.ok) {
                throw new Error(`${resp.status} ${resp.statusText}`);
            }
            return resp.json();
        };
        // The topology is addressed by the site's internal reference, which isn't on the device object
        let ref;
        for (let offset = 0; !ref; offset += 200) {
            const sites = await getJson(`${connector}/integration/v1/sites?limit=200&offset=${offset}`);
            ref = (sites.data || []).find((s) => s.id === networkSiteId)?.internalReference;
            if (!sites.data?.length || offset + 200 >= (sites.totalCount ?? 0)) {
                break;
            }
        }
        if (!ref) {
            throw new Error('site not found');
        }
        const topology = await getJson(`${connector}/v2/api/site/${encodeURIComponent(ref)}/topology`);
        for (const e of topology.edges || []) {
            if (e.type === 'WIRELESS') {
                wifi[normaliseMac(e.downlinkMac)] = e;
            }
        }
    } catch (err) {
        api.report.warning(`Couldn't read Wi-Fi experience for ${prop(device.name)}: ${err.message}`);
    }
}

result = mine.map((c) => {
    const e = c.type === 'WIRELESS' ? wifi[normaliseMac(c.macAddress)] : null;
    return {
        id: c.id,
        name: c.name ?? null,
        type: c.type ?? null,
        ipAddress: c.ipAddress ?? null,
        macAddress: c.macAddress ?? null,
        connectedAt: c.connectedAt ?? null,
        ssid: e?.essid ?? null,
        band: e ? (bands[e.radioBand] ?? e.radioBand ?? null) : null,
        channel: e?.channel ?? null,
        protocol: e?.protocol ?? null,
        experienceScore: typeof e?.experienceScore === 'number' ? e.experienceScore : null
    };
});
