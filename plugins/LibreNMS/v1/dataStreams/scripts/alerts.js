// The LibreNMS API has no device filter on /alerts, so the optional Device(s) picker filters here (the
// rule filter is pushed to the API as alert_rule). The response isn't paged, so this sees every alert
// in the requested state.
// Alert times are stored in the server's own time zone with no offset ("2026-12-16 10:54:22"); the
// Server time zone on the data source is used to convert each one back to UTC.
const first = (v) => (Array.isArray(v) ? v[0] : v);
const selected = ((context.config && context.config.device) || []).map((o) => String(first(o.rawId)));
const states = { 0: 'OK', 1: 'Alerting', 2: 'Acknowledged', 3: 'Worse', 4: 'Better', 5: 'Changed' };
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

// entity_key is "sensor|<device>|snmp|state|<sensor name>|<index>" for sensors, "bgppeer|<device>||<peer ip>"
// for BGP peers and a bare id for everything else. Details aren't output (they embed SNMP credentials).
const describe = (a) => {
    const type = a.entity_type;
    if (!type) {
        return null;
    }
    const parts = String(a.entity_key || '').split('|');
    if (type === 'sensor' && parts[4]) {
        return `sensor: ${parts[4]}`;
    }
    if (type === 'bgppeer' && parts.length > 1 && parts[parts.length - 1]) {
        return `bgppeer: ${parts[parts.length - 1]}`;
    }
    return type;
};

result = ((data && data.alerts) || [])
    .filter((a) => !selected.length || selected.indexOf(String(a.device_id)) >= 0)
    .map((a) => ({
        alertId: String(a.id),
        rule: a.name || (a.rule_id ? `Rule ${a.rule_id}` : null),
        ruleId: a.rule_id === null || a.rule_id === undefined ? null : String(a.rule_id),
        device: a.hostname || String(a.device_id),
        deviceId: String(a.device_id),
        severity: a.severity || null,
        status: states[a.state] || String(a.state),
        entity: describe(a),
        firstSeen: toUtc(a.first_seen),
        lastSeen: toUtc(a.last_seen),
        since: toUtc(a.timestamp),
        note: a.note || null,
        notes: a.notes || null
    }));
