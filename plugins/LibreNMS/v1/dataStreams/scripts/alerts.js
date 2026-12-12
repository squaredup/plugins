// list_alerts has no device filter, so the optional Device(s) picker filters here. The response
// isn't paged, so this sees every alert in the requested state.
const first = (v) => (Array.isArray(v) ? v[0] : v);
const selected = ((context.config && context.config.device) || []).map((o) => String(first(o.rawId)));
const states = { 0: 'OK', 1: 'Alerting', 2: 'Acknowledged', 3: 'Worse', 4: 'Better', 5: 'Changed' };

result = ((data && data.alerts) || [])
    .filter((a) => !selected.length || selected.indexOf(String(a.device_id)) >= 0)
    .map((a) => ({
        alertId: String(a.id),
        rule: a.name || (a.rule_id ? `Rule ${a.rule_id}` : null),
        device: a.hostname || String(a.device_id),
        deviceId: String(a.device_id),
        severity: a.severity || null,
        status: states[a.state] || String(a.state),
        since: a.timestamp || null,
        notes: a.notes || null
    }));
