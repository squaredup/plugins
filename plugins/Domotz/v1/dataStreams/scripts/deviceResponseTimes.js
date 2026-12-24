const collector = context.objects?.[0];

result = (data || []).map((r) => ({
    ...r,
    collectorId: collector?.rawId == null ? null : String([].concat(collector.rawId)[0]),
    collectorName: collector?.name ?? null,
}));
