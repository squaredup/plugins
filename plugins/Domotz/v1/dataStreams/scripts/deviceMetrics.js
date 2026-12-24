// Values arrive as text; "numericValue" is only set when the whole value is a number.
result = (data || []).map((v) => ({
    id: String(v.id),
    label: v.label ?? null,
    value: v.value ?? null,
    numericValue: /^-?\d+(\.\d+)?$/.test(v.value ?? "") ? Number(v.value) : null,
    unit: v.unit ?? null,
    source: v.path.split("/")[0],
    path: v.path ?? null,
    metric: v.metric ?? null,
    hasHistory: v.has_history ?? null,
    updatedAt: v.value_update_time ?? null,
}));
