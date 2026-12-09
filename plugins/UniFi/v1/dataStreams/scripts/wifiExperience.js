// One row per connected wireless client, read from the site topology (an undocumented Network
// endpoint, also used for device uplinks). Each wireless edge joins a client (downlink) to the
// access point (uplink) it is associated with.
const prop = (v) => (Array.isArray(v) ? v[0] : v);
const site = context.objects[0] || {};
const normaliseMac = (mac) => (mac || '').replace(/[^0-9a-fA-F]/g, '').toUpperCase();
const bands = { ng: '2.4 GHz', na: '5 GHz', '6e': '6 GHz' };

const vertices = {};
for (const v of data.vertices || []) {
    vertices[normaliseMac(v.mac)] = v;
}

const experience = (score) => {
    if (typeof score !== 'number') return 'Unknown';
    if (score >= 80) return 'Good';
    if (score >= 50) return 'Fair';
    return 'Poor';
};

result = (data.edges || [])
    .filter((e) => e.type === 'WIRELESS')
    .map((e) => {
        const clientMac = normaliseMac(e.downlinkMac);
        const apSourceId = normaliseMac(e.uplinkMac);
        const client = vertices[clientMac] || {};
        const ap = vertices[apSourceId] || {};
        return {
            name: client.name || e.downlinkMac || null,
            clientMac: clientMac || null,
            apSourceId: apSourceId || null,
            apName: ap.name || e.uplinkMac || null,
            ssid: e.essid ?? null,
            band: bands[e.radioBand] ?? e.radioBand ?? null,
            channel: e.channel ?? null,
            protocol: e.protocol ?? null,
            experienceScore: typeof e.experienceScore === 'number' ? e.experienceScore : null,
            experience: experience(e.experienceScore),
            // Plain-text copy of the rating for grouping and labels; `experience` carries the health colour
            rating: experience(e.experienceScore),
            site: prop(site.name) ?? null
        };
    });
