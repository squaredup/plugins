result = (data || []).map((r) => ({
    id: String(r.id),
    name: r.name ?? null,
    severity: r.severity ?? null,
    status: { ENABLED: "Enabled", DISABLED: "Disabled" }[r.status] || r.status,
    contactChannels: (r["contact-channels"] || []).length,
    createdAt: r.creation_time ?? null,
}));
