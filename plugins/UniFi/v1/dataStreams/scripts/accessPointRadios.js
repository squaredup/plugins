// One row per radio. Radio configuration comes from the device details; the health figure
// (TX retries) lives on the statistics endpoint, so fetch it and join on frequency.
// Devices without radios (switches, gateways) return no rows and no statistics call is made.
const prop = (v) => (Array.isArray(v) ? v[0] : v);
const obj = context.objects[0] || {};
const radios = (data.interfaces && data.interfaces.radios) || [];

const bandLabel = (ghz) => (ghz == null ? null : `${ghz} GHz`);
const retries = {};

if (radios.length) {
    const statsUrl =
        `https://${url.host}/v1/connector/consoles/${prop(obj.hostId)}/proxy/network/integration/v1` +
        `/sites/${prop(obj.networkSiteId)}/devices/${prop(obj.networkDeviceId)}/statistics/latest`;
    try {
        const res = await fetch(statsUrl, { headers: { 'X-API-KEY': headers['X-API-KEY'] } });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const stats = await res.json();
        ((stats.interfaces && stats.interfaces.radios) || []).forEach((r) => {
            retries[r.frequencyGHz] = r.txRetriesPct;
        });
    } catch (e) {
        api.report.warning(`Could not load radio statistics (TX retries left blank): ${e.message}`);
    }
}

result = radios.map((r) => ({
    deviceName: prop(obj.name),
    deviceId: prop(obj.rawId),
    band: bandLabel(r.frequencyGHz),
    frequencyGHz: r.frequencyGHz,
    channel: r.channel ?? null,
    channelWidthMHz: r.channelWidthMHz ?? null,
    wlanStandard: r.wlanStandard ?? null,
    txPowerMode: r.txPowerMode ?? null,
    txRetriesPct: retries[r.frequencyGHz] ?? null
}));
