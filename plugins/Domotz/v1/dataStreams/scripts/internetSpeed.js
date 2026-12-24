const collector = context.objects?.[0];

result = (data || []).map((s) => ({
    timestamp: s.timestamp ?? null,
    download: s.values?.[0],
    upload: s.values?.[1],
    collectorId: collector?.rawId == null ? null : String([].concat(collector.rawId)[0]),
    collectorName: collector?.name ?? null,
}));
