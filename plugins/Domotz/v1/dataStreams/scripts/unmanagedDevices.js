const collector = context.objects?.[0];

result = (data || []).map((d) => ({
    id: String(d.id),
    name: d.display_name ?? null,
    firstSeen: d.first_seen_on ?? null,
    ipAddresses: d.ip_addresses || [],
    macAddress: d.mac ?? null,
    vendor: d.vendor ?? null,
    model: d.model ?? null,
    type: d.type?.label || d.type || null,
    collectorId: collector?.rawId == null ? null : String([].concat(collector.rawId)[0]),
    collectorName: collector?.name ?? null,
}));
