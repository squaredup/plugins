// The statistics response has no device name or id, so add them from the scoped device.
// The id is the Site Manager style id (the object's rawId) used to link the row to the device.
// Basic devices (e.g. USW Flex Mini) don't report every statistic, so each column is always
// emitted, as null when missing, rather than leaving tiles to fail on an absent column.
const prop = (v) => (Array.isArray(v) ? v[0] : v);
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const device = context.objects[0] || {};

result = [
    {
        deviceName: prop(device.name),
        deviceId: prop(device.rawId),
        uptimeSec: num(data.uptimeSec),
        cpuUtilizationPct: num(data.cpuUtilizationPct),
        memoryUtilizationPct: num(data.memoryUtilizationPct),
        loadAverage1Min: num(data.loadAverage1Min),
        loadAverage5Min: num(data.loadAverage5Min),
        loadAverage15Min: num(data.loadAverage15Min),
        'uplink.txRateBps': num(data.uplink?.txRateBps),
        'uplink.rxRateBps': num(data.uplink?.rxRateBps),
        lastHeartbeatAt: data.lastHeartbeatAt ?? null,
        nextHeartbeatAt: data.nextHeartbeatAt ?? null
    }
];
