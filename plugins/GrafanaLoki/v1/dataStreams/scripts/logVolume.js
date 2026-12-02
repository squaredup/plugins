// index/volume returns { data: { result: [ { metric: { <label>: value }, value: [unixSeconds, "bytes"] } ] } }.
// The metric key is dynamic (the split label), so a script is needed to lift it into a fixed column.
const serviceLabel = (((context.dataSources && context.dataSources[0] || {}).serviceLabel) || 'service_name').trim();
const cfg = context.config || {};
const rawBy = Array.isArray(cfg.groupBy) ? cfg.groupBy[0] : cfg.groupBy;
const by0 = String((rawBy && typeof rawBy === 'object' ? rawBy.value : rawBy) || '').trim();
const by = by0 === '$service' ? serviceLabel : by0;
const splitLabel = by !== '' ? by : serviceLabel;

result = ((data && data.data && data.data.result) || []).map((r) => {
    const metric = r.metric || {};
    const value = metric[splitLabel];
    const group = value === undefined || value === '' ? '(none)' : value;
    const row = { group, bytes: Number(r.value && r.value[1]) };
    if (splitLabel === serviceLabel && value !== undefined && value !== '') row.service = value;
    return row;
});
