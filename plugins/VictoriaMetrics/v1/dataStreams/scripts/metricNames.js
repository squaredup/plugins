// Response body: { status, data: [metricName, ...] }
// A histogram is a family of `<name>_bucket`, `<name>_sum` and `<name>_count` series: list it once,
// by its `_bucket` series (which the Metric stream turns into percentiles, rates and averages).
const names = new Set(Array.isArray(data?.data) ? data.data : []);
const histograms = new Set([...names].filter((n) => n.endsWith('_bucket')).map((n) => n.slice(0, -'_bucket'.length)));
const typeOf = (n) => (/_(total|count|sum)$/.test(n) ? 'counter' : 'gauge');
result = [...names]
    .filter((n) => !(/_(sum|count)$/.test(n) && histograms.has(n.replace(/_(sum|count)$/, ''))))
    .map((n) => {
        if (n.endsWith('_bucket') && histograms.has(n.slice(0, -'_bucket'.length))) {
            return { label: `${n.slice(0, -'_bucket'.length)} (histogram)`, value: n, type: 'histogram' };
        }
        return { label: n, value: n, type: typeOf(n) };
    })
    .sort((a, b) => a.label.localeCompare(b.label));
