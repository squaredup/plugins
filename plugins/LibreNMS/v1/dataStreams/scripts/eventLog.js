// LibreNMS stores event times in the server's own time zone with no offset ("2026-12-16 10:54:22"),
// and filters from/to the same way. The request converts the timeframe into the Server time zone
// from the data source; this converts each row back to UTC so tiles show the right time.
// The time zone dropdown stores [{ value }]; an older free-text value is a plain string.
const tzRaw = [].concat((context.dataSources && context.dataSources[0] && context.dataSources[0].timeZone) || [])[0];
const tz = String((tzRaw && typeof tzRaw === 'object' ? tzRaw.value : tzRaw) || '').trim() || 'UTC';
let fmt = null;
try {
    fmt = new Intl.DateTimeFormat('sv-SE', {
        timeZone: tz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23'
    });
} catch (e) {
    fmt = null;
}
const toUtc = (local) => {
    if (!local) {
        return null;
    }
    const guess = Date.parse(String(local).replace(' ', 'T') + 'Z');
    if (isNaN(guess) || !fmt) {
        return isNaN(guess) ? local : new Date(guess).toISOString();
    }
    const shown = Date.parse(fmt.format(new Date(guess)).replace(' ', 'T') + 'Z');
    return new Date(guess - (shown - guess)).toISOString();
};
const severities = ['Unknown', 'OK', 'Info', 'Notice', 'Warning', 'Error'];

result = ((data && data.logs) || []).map((e) => ({
    time: toUtc(e.datetime),
    message: e.message || null,
    severity: severities[Number(e.severity)] || (e.severity === null || e.severity === undefined ? null : String(e.severity)),
    type: e.type || null,
    device: e.hostname || e.sysName || (e.device_id ? String(e.device_id) : null),
    username: e.username || null,
    reference: e.reference === null || e.reference === undefined ? null : String(e.reference),
    deviceId: e.device_id === null || e.device_id === undefined ? null : String(e.device_id),
    eventId: String(e.event_id)
}));
