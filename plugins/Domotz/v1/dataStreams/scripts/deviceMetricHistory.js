result = (data || []).map((s) => ({
    timestamp: s.timestamp ?? null,
    numericValue: /^-?\d+(\.\d+)?$/.test(s.value ?? "") ? Number(s.value) : null,
    value: s.value ?? null,
}));
