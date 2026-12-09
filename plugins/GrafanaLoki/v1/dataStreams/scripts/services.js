// Loki returns label values as a plain string array; map each to an importable row.
result = (data?.data || [])
    .filter((value) => typeof value === 'string' && value.trim() !== '')
    .map((name) => ({ name }));
