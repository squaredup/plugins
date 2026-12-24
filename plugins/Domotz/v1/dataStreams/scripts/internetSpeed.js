result = (data || []).map((s) => ({
    timestamp: s.timestamp ?? null,
    download: s.values?.[0],
    upload: s.values?.[1],
}));
