// Site Manager lists every device but not where it sits in the network. For hosts running the
// Network application, each site's integration API (device UUIDs) and topology (uplinks) are read
// through the Site Manager Cloud Connector and joined to the devices by MAC address. The topology
// endpoint is not part of the documented API; if it, or the connector, is unavailable the devices
// are still returned without the topology columns.
const types = { protect: 'UniFi Protect', network: 'UniFi Network', access: 'UniFi Access' };
const apiKey = headers['X-API-KEY'] ?? headers['x-api-key'];
const normaliseMac = (mac) => (mac || '').replace(/[^0-9a-fA-F]/g, '').toUpperCase();

const getJson = async (path) => {
    const resp = await fetch(`https://${url.host}${path}`, {
        headers: { 'X-API-KEY': apiKey, Accept: 'application/json' }
    });
    if (!resp.ok) {
        throw new Error(`${resp.status} ${resp.statusText}`);
    }
    return resp.json();
};

const getAll = async (path) => {
    const rows = [];
    for (let offset = 0; ; offset += 200) {
        const page = await getJson(`${path}${path.includes('?') ? '&' : '?'}limit=200&offset=${offset}`);
        rows.push(...(page.data || []));
        if (!page.data?.length || rows.length >= (page.totalCount ?? 0)) {
            return rows;
        }
    }
};

const topologyForHost = async (hostId, hostName) => {
    const byMac = {};
    const connector = `/v1/connector/consoles/${encodeURIComponent(hostId)}/proxy/network`;
    try {
        const sites = await getAll(`${connector}/integration/v1/sites`);
        for (const site of sites) {
            const siteKey = `${hostId}-${site.id}`;
            let devices;
            try {
                devices = await getAll(`${connector}/integration/v1/sites/${site.id}/devices`);
            } catch (err) {
                // One failing site leaves only its own devices without the Network columns
                api.report.warning(`Couldn't read the devices of ${hostName} / ${site.name}: ${err.message}`);
                continue;
            }
            for (const d of devices) {
                byMac[normaliseMac(d.macAddress)] = { siteKey, networkSiteId: site.id, networkDeviceId: d.id };
            }
            try {
                const topology = await getJson(
                    `${connector}/v2/api/site/${encodeURIComponent(site.internalReference)}/topology`
                );
                const deviceMacs = new Set(
                    (topology.vertices || []).filter((v) => v.type === 'DEVICE').map((v) => normaliseMac(v.mac))
                );
                for (const edge of topology.edges || []) {
                    const mac = normaliseMac(edge.downlinkMac);
                    if (deviceMacs.has(mac) && byMac[mac]) {
                        byMac[mac].uplinkDeviceMac = normaliseMac(edge.uplinkMac);
                        byMac[mac].uplinkPort = edge.uplinkPortNumber ?? null;
                        byMac[mac].uplinkType = edge.type ?? null;
                    }
                }
            } catch (err) {
                api.report.warning(`Couldn't read the topology of ${hostName} / ${site.name}: ${err.message}`);
            }
        }
    } catch (err) {
        api.report.warning(`Couldn't reach the Network application on ${hostName}: ${err.message}`);
    }
    return byMac;
};

const hosts = await Promise.all(
    data.data.map(async (s) => {
        const hasNetwork = (s.devices || []).some((d) => d.productLine === 'network');
        const topology = hasNetwork ? await topologyForHost(s.hostId, s.hostName) : {};
        return s.devices.map((d) => {
            const sourceType = types[d.productLine] || d.productLine;
            return {
                site: s.hostName,
                ...d,
                sourceType,
                sourceId: d.id,
                hostId: s.hostId,
                ...(topology[normaliseMac(d.mac)] || {})
            };
        });
    })
);

result = hosts.flat();
