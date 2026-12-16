// LibreNMS stores alert log times in the server's own time zone with no offset ("2026-12-16 10:54:22"),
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
const first = (v) => (Array.isArray(v) ? v[0] : v);
// The alert log API has no rule filter, so the optional Alert rule picker filters here.
const rules = ((context.config && context.config.rule) || []).map((o) => String(first(o.rawId)));
const states = { 0: 'Recovered', 1: 'Alerted', 2: 'Acknowledged', 3: 'Worse', 4: 'Better', 5: 'Changed' };
const idOrNull = (v) => (v === null || v === undefined ? null : String(v));

// details is never output: it embeds full device rows including SNMP credentials.
result = ((data && data.logs) || [])
    .filter((e) => !rules.length || rules.indexOf(String(e.rule_id)) >= 0)
    .map((e) => ({
        logId: String(e.id),
        time: toUtc(e.time_logged),
        event: states[Number(e.state)] || 'Unknown',
        device: e.hostname || e.sysName || idOrNull(e.device_id),
        deviceId: idOrNull(e.device_id),
        ruleId: idOrNull(e.rule_id)
    }));
