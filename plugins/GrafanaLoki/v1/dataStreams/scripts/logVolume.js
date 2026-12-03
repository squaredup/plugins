// index/volume returns { data: { result: [ { metric: { <label>: value }, value: [unixSeconds, "bytes"] } ] } }.
// The metric key is dynamic (the split label), so a script is needed to lift it into a fixed column.
const serviceLabel = (((context.dataSources && context.dataSources[0] || {}).serviceLabel) || 'service_name').trim();
const cfg = context.config || {};
const rawBy = Array.isArray(cfg.groupBy) ? cfg.groupBy[0] : cfg.groupBy;
const by0 = String((rawBy && typeof rawBy === 'object' ? rawBy.value : rawBy) || '').trim();
const by = by0 === '$service' ? serviceLabel : by0;
const splitLabel = by !== '' ? by : serviceLabel;
const rows = (data && data.data && data.data.result) || [];

if (String(cfg.total) === 'true') {
    // The total toggle requests aggregateBy=labels, which returns a single row, { <label>: "" }, covering every
    // stream that carries the split label. Unlike the per-value split, it isn't capped at Loki's series limit.
    result = [{ group: 'Total', bytes: rows.reduce((sum, r) => sum + Number((r.value && r.value[1]) || 0), 0) }];
} else {
    result = rows.map((r) => {
        const metric = r.metric || {};
        const value = metric[splitLabel];
        const group = value === undefined || value === '' ? '(none)' : value;
        const row = { group, bytes: Number(r.value && r.value[1]) };
        if (splitLabel === serviceLabel && value !== undefined && value !== '') row.service = value;
        return row;
    });
}
