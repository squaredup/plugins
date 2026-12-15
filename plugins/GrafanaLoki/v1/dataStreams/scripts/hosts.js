// Two requests, chained through pagingContext:
// 1. /labels (last 24 hours): pick the host label. The data source's Host label wins; otherwise the
//    first common host label that the logs carry. With none, no hosts are imported.
// 2. index/volume split by the host label and the service label: one row per host, listing the
//    services that logged from it, which the correlation rule uses to relate Hosts to Services.
const HOST_CANDIDATES = ['host', 'hostname', 'host_name', 'nodename', 'node_name', 'node'];
const ds = (context.dataSources && context.dataSources[0]) || {};
const serviceLabel = String(ds.serviceLabel ?? 'service_name').trim();
const override = String(ds.hostLabel ?? '').trim();

if (!context.pagingContext) {
    const labels = Array.isArray(data?.data) ? data.data : [];
    const hostLabel = override || HOST_CANDIDATES.find((label) => labels.includes(label));
    result = [];
    if (hostLabel) {
        const base = String(ds.baseUrl || '').replace(/\/+$/, '');
        const end = Math.floor(Date.now() / 1000);
        const params = new URLSearchParams({
            query: '{' + hostLabel + '=~".+"}',
            targetLabels: hostLabel + ',' + serviceLabel,
            aggregateBy: 'series',
            limit: '1000',
            start: String(end - 86400),
            end: String(end)
        });
        pagingContext = base + '/loki/api/v1/index/volume?' + params.toString();
    } else {
        pagingContext = undefined;
    }
} else {
    const hostLabel = (new URL(context.pagingContext).searchParams.get('targetLabels') || '').split(',')[0];
    const servicesByHost = new Map();
    for (const s of data?.data?.result || []) {
        const host = s.metric?.[hostLabel];
        if (!host) continue;
        if (!servicesByHost.has(host)) servicesByHost.set(host, new Set());
        const service = s.metric?.[serviceLabel];
        if (service) servicesByHost.get(host).add(service);
    }
    result = [...servicesByHost].map(([name, services]) => ({ name, hostLabel, services: [...services].sort() }));
    pagingContext = undefined;
}
