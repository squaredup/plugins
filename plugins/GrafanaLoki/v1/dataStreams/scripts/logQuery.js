// query_range with a metric query returns a matrix: one entry per series, each with [unixSeconds, "value"] pairs.
const body = data?.data;

if (!body || body.resultType !== 'matrix') {
    throw new Error('This is a log query, not a metric query. Wrap it in a metric function such as count_over_time or rate, or use the Log Lines stream.');
}

const rows = [];
for (const series of body.result || []) {
    const metric = series.metric || {};
    const keys = Object.keys(metric).sort();
    const label = keys.length === 0
        ? 'value'
        : keys.length === 1
            ? String(metric[keys[0]])
            : keys.map((k) => k + '=' + metric[k]).join(', ');
    const labels = '{' + keys.map((k) => k + '=' + JSON.stringify(metric[k])).join(', ') + '}';

    for (const [ts, raw] of series.values || []) {
        const n = Number(raw);
        rows.push({
            timestamp: new Date(ts * 1000).toISOString(),
            series: label,
            value: Number.isFinite(n) ? n : null,
            labels
        });
    }
}

result = rows;
