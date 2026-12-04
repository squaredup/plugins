// The request returns every sensor on the first selected object's console. Keep only the sensors that
// were selected (other Protect objects - cameras, chimes - produce no row). Objects on other consoles
// need their own request, made here with the same API key.
const prop = (v) => (Array.isArray(v) ? v[0] : v);
const selected = context.objects.map((o) => ({ id: prop(o.rawId), hostId: prop(o.hostId) }));
const firstHost = selected[0] && selected[0].hostId;
const ids = new Set(selected.map((o) => o.id));

let sensors = Array.isArray(data) ? data : [];
const otherHosts = [...new Set(selected.map((o) => o.hostId).filter((h) => h && h !== firstHost))];
for (const host of otherHosts) {
    try {
        const res = await fetch(`https://${url.host}/v1/connector/consoles/${host}/proxy/protect/integration/v1/sensors`, {
            headers: { 'X-API-KEY': headers['X-API-KEY'] }
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = await res.json();
        if (Array.isArray(body)) sensors = sensors.concat(body);
    } catch (err) {
        api.report.warning(`Could not read sensors for console ${host}: ${err.message}`);
    }
}

// Values the sensor reports when a channel is absent or disabled
const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v > -1000 ? v : null);
// Event times arrive as Unix milliseconds
const iso = (ms) => (ms ? new Date(ms).toISOString() : null);

result = sensors
    .filter((s) => ids.has(s.id))
    .map((s) => ({
        id: s.id,
        name: s.name,
        state: s.state,
        model: s.type,
        mountType: s.mountType,
        batteryPercentage: num(s.batteryStatus && s.batteryStatus.percentage),
        batteryIsLow: s.batteryStatus ? s.batteryStatus.isLow : null,
        temperature: num(s.stats && s.stats.temperature && s.stats.temperature.value),
        humidity: num(s.stats && s.stats.humidity && s.stats.humidity.value),
        light: num(s.stats && s.stats.light && s.stats.light.value),
        isOpened: s.isOpened,
        isMotionDetected: s.isMotionDetected,
        leakDetectedAt: iso(s.leakDetectedAt),
        motionDetectedAt: iso(s.motionDetectedAt),
        openStatusChangedAt: iso(s.openStatusChangedAt)
    }));
