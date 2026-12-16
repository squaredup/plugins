// The endpoint returns OpenMetrics text, one sample per line: name{label="value",...} value timestamp
// These are running totals, so dividing total latency by the count gives an average and not the latest value.
const SERVICES = {
    qumulo_ad_netlogon_request: 'AD NETLOGON request',
    qumulo_ldap_lookup_request: 'LDAP request',
    qumulo_ldap_operation: 'LDAP operation'
};
const FIELDS = { latency_seconds_sum: 'seconds', latency_seconds_count: 'requests', errors_total: 'errors' };

const rows = {};

for (const line of String(response.body || '').split('\n')) {
    const sample = line.match(/^(qumulo_(?:ad_netlogon_request|ldap_lookup_request|ldap_operation))_(latency_seconds_sum|latency_seconds_count|errors_total)\{(.*)\} (\S+)(?: (\S+))?/);

    if (sample) {
        const [, metric, field, labelText, value, time] = sample;
        const labels = Object.fromEntries([...labelText.matchAll(/(\w+)="((?:[^"\\]|\\.)*)"/g)].map((m) => [m[1], m[2]]));
        const key = [metric, labels.domain_url, labels.server_url].join('|');

        rows[key] = rows[key] || {
            service: SERVICES[metric],
            domain: labels.domain_url,
            server: labels.server_url || null,
            timestamp: time ? new Date(Number(time) * 1000).toISOString() : null
        };
        rows[key][FIELDS[field]] = Number(value);
    }
}

result = Object.values(rows).map(({ seconds, ...row }) => ({
    ...row,
    totalLatency: seconds === undefined ? null : seconds * 1000,
    averageLatency: row.requests > 0 && seconds !== undefined ? (seconds * 1000) / row.requests : null
}));
