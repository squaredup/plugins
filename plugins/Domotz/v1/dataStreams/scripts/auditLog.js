const text = (v) => (v == null ? null : String(v));

result = (data?.audit_logs || []).map((e) => ({
    id: e.id ?? null,
    timestamp: e.timestamp ?? null,
    operation: e.operation ?? null,
    category: e.category ?? null,
    description: e.description ?? null,
    outcome: e.outcome ?? null,
    source: e.source ?? null,
    sourceIp: e.source_ip === "0.0.0.0" ? null : e.source_ip,
    actor: e.actor?.name ?? null,
    targetType: e.target?.type ?? null,
    target: e.target?.name ?? null,
    collectorId: text(e.context?.collector_id),
    deviceId: text(e.context?.device_id),
}));
