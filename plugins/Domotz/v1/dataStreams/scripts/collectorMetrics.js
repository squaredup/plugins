const collector = context.objects?.[0];

// Some metrics have no label. Connectivity checks are named after the address they check.
const label = (path) =>
    ({
        "agent_performance/dhcp/request-rate": "DHCP request rate",
        "agent_performance/dhcp/unknown_devices_count": "DHCP unknown devices",
    })[path] || path.replace(/^agent-diagnostics\/firewall\//, "Can reach ");

result = (data || []).map((v) => ({
    id: String(v.id),
    label: v.label || label(v.path),
    value: v.value ?? null,
    numericValue: /^-?\d+(\.\d+)?$/.test(v.value ?? "") ? Number(v.value) : null,
    unit: v.unit ?? null,
    path: v.path ?? null,
    metric: v.metric ?? null,
    hasHistory: v.has_history ?? null,
    updatedAt: v.value_update_time ?? null,
    collectorId: collector?.rawId == null ? null : String([].concat(collector.rawId)[0]),
    collectorName: collector?.name ?? null,
}));
