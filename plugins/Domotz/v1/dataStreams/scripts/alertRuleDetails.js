// Contact channels hold email addresses, so only how many there are is returned.
result = [].concat(data || []).map((r) => ({
    id: String(r.id),
    name: r.name ?? null,
    severity: r.severity ?? null,
    status: { ENABLED: "Enabled", DISABLED: "Disabled" }[r.status] || r.status,
    metric: r.datapoint_label ?? null,
    condition: r.condition_repr ?? null,
    unit: r.datapoint_unit ?? null,
    appliedTo: r.applied_count ?? null,
    contactChannels: (r["contact-channels"] || []).length,
    createdAt: r.creation_time ?? null,
}));
