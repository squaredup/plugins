const selected = (name) =>
    new Set([].concat(context.config?.[name] || []).map((o) => String([].concat(o.rawId)[0])));
const collectors = selected("collector");
const devices = selected("device");
const rules = selected("alertRule");
const text = (v) => (v == null ? null : String(v));

// The API filters by a single ID, so larger selections are filtered here.
result = (data?.alerts || [])
    .map((a) => ({
        id: a.id ?? null,
        triggeredAt: a.triggered_at ?? null,
        closedAt: a.closed_at ?? null,
        status: a.status ?? null,
        severity: a.severity ?? null,
        durationSeconds: a.duration_seconds ?? null,
        condition: a.trigger_condition_repr ?? null,
        triggerValue: a.trigger_value || [],
        collectorId: text(a.collector_id),
        deviceId: text(a.device_id),
        alertRuleId: text(a.alert_rule_id),
    }))
    .filter(
        (a) =>
            (!collectors.size || collectors.has(a.collectorId)) &&
            (!devices.size || devices.has(a.deviceId)) &&
            (!rules.size || rules.has(a.alertRuleId)),
    );
