// Loki returns { data: { result: [ { stream: {labels}, values: [[ns, line], ...] } ] } }.
// Flatten every stream into one row per line, then merge the streams newest first.
// The sort is needed for correctness: each stream is already ordered, but the response is not.
const serviceLabel = (((context.dataSources && context.dataSources[0] || {}).serviceLabel) || 'service_name').trim();
const hostOverride = String(((context.dataSources && context.dataSources[0] || {}).hostLabel) || '').trim();
const HOST_CANDIDATES = ['host', 'hostname', 'host_name', 'nodename', 'node_name', 'node'];
const hostLabels = hostOverride ? [hostOverride] : HOST_CANDIDATES;

const entries = [];
for (const s of (data && data.data && data.data.result) || []) {
    const labels = s.stream || {};
    const labelText = '{' + Object.keys(labels).sort().map((k) => k + '="' + labels[k] + '"').join(', ') + '}';
    const level = labels.detected_level ?? labels.level ?? labels.severity ?? null;
    for (const [ns, line] of s.values || []) {
        entries.push({ ns, labels, labelText, level, line });
    }
}

// Nanosecond strings: compare length first, then text, so the order is right without BigInt.
entries.sort((a, b) => (a.ns.length !== b.ns.length ? b.ns.length - a.ns.length : a.ns < b.ns ? 1 : a.ns > b.ns ? -1 : 0));

result = entries.map((e) => {
    const row = {
        timestamp: new Date(Number(e.ns.slice(0, -6))).toISOString(),
        level: e.level,
        host: hostLabels.map((label) => e.labels[label]).find((v) => v) || null,
        line: e.line,
        labels: e.labelText
    };
    if (e.labels[serviceLabel] !== undefined) row.service = e.labels[serviceLabel];
    return row;
});
