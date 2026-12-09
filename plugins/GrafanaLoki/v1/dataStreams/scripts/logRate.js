// Flatten Loki's result into long-format rows: a matrix (query_range) has `values` per series,
// a vector (the instant query used for "Total for the timeframe") has a single `value`.
// Loki leaves out intervals with no log lines, so a matrix is zero-filled to keep charts honest.
const HOST_CANDIDATES = ['host', 'hostname', 'host_name', 'nodename', 'node_name', 'node'];
const cfg = context.config || {};
const rawBy = Array.isArray(cfg.groupBy) ? cfg.groupBy[0] : cfg.groupBy;
const serviceLabel = String((context.dataSources?.[0] || {}).serviceLabel ?? 'service_name').trim();
const hostOverride = String((context.dataSources?.[0] || {}).hostLabel ?? '').trim();
const by0 = String((rawBy && typeof rawBy === 'object' ? rawBy.value : rawBy) || '').trim();

// "Host" splits by every candidate host label at once; each series takes the first one it carries.
const splitLabels = by0 === '$host' ? (hostOverride ? [hostOverride] : HOST_CANDIDATES) : by0 === '$service' ? [serviceLabel] : by0 ? [by0] : [];
const isService = by0 === '$service' || (by0 !== '' && by0 === serviceLabel);
const isHost = by0 === '$host';

const series = data?.data?.result || [];
const isMatrix = data?.data?.resultType === 'matrix';

// Every timestamp Loki returned for any series; each series gets a row at each of them.
const allTimes = isMatrix
    ? [...new Set(series.flatMap((s) => (s.values || []).map(([ts]) => Number(ts))))].sort((a, b) => a - b)
    : [];

result = series.flatMap((s) => {
    const value = splitLabels.map((label) => s.metric?.[label]).find((v) => v);
    const group = splitLabels.length === 0 ? 'All' : (value || '(none)');
    let points;
    if (isMatrix) {
        const counts = new Map((s.values || []).map(([ts, count]) => [Number(ts), Number(count)]));
        points = allTimes.map((ts) => [ts, counts.get(ts) ?? 0]);
    } else {
        points = s.value ? [[Number(s.value[0]), Number(s.value[1])]] : [];
    }
    return points.map(([ts, count]) => {
        const row = { timestamp: new Date(ts * 1000).toISOString(), group, count };
        if (isService && value) row.service = value;
        if (isHost && value) row.host = value;
        return row;
    });
});
