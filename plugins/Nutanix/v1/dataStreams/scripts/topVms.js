// The bulk VM stats endpoint returns each VM with its stats tuples. The request asks for one
// sample covering the whole timeframe, so each VM normally has a single tuple; any extra tuples
// are averaged so a VM is always one row. VM and cluster names come from the imported objects.
const ppmToPercent = (v) => v / 10000;
const same = (v) => v;

const metrics = {
    cpuUsagePercent: ['hypervisorCpuUsagePpm', ppmToPercent],
    cpuReadyPercent: ['hypervisorCpuReadyTimePpm', ppmToPercent],
    memoryUsagePercent: ['memoryUsagePpm', ppmToPercent],
    iops: ['controllerNumIops', same],
    latencyMs: ['controllerAvgIoLatencyMicros', (v) => v / 1000],
    bandwidthKBps: ['controllerIoBandwidthKbps', same]
};

const rows = ((data && data.data) || []).map((vm) => {
    const tuples = (vm.stats || []).filter(Boolean);
    // vmName and clusterName are filled in by the platform from the imported objects. A key emitted
    // here, even as null, would take the place of that lookup.
    const row = {
        vmExtId: vm.extId,
        clusterExtId: (tuples.find((tuple) => tuple.cluster) || {}).cluster || null
    };
    for (const [column, [metric, convert]] of Object.entries(metrics)) {
        const values = tuples.map((tuple) => tuple[metric]).filter((v) => typeof v === 'number');
        row[column] = values.length ? convert(values.reduce((sum, v) => sum + v, 0) / values.length) : null;
    }
    return row;
});

// AHV and ESXi VM stats are separate lists. The AHV request returns no rows; it passes its rows on
// in the URL fragment of the ESXi request (nextUrl paging), whose page merges both lists and keeps
// the top ones, so a tile gets the busiest VMs of either kind.
const AHV_PATH = '/vmm/v4.0/ahv/stats/vms';
const ESXI_PATH = '/vmm/v4.0/esxi/stats/vms';

if (url.pathname.endsWith(AHV_PATH)) {
    const next = new URL(url.toString());
    next.pathname = next.pathname.slice(0, -AHV_PATH.length) + ESXI_PATH;
    next.hash = 'ahvRows=' + encodeURIComponent(JSON.stringify(rows));
    result = [];
    pagingContext = next.toString();
} else {
    const hash = /ahvRows=(.*)$/.exec(url.hash);
    const ahvRows = hash ? JSON.parse(decodeURIComponent(hash[1])) : [];
    // The request is ordered by one metric ($orderby=stats/<metric> desc); rank the merged rows by it.
    const orderBy = (/stats\/(\w+)/.exec(url.searchParams.get('$orderby') || '') || [])[1];
    const rankColumn = (Object.entries(metrics).find(([, [metric]]) => metric === orderBy) || ['cpuUsagePercent'])[0];
    const limit = Number(url.searchParams.get('$limit')) || 10;
    result = ahvRows
        .concat(rows)
        .sort((a, b) => (typeof b[rankColumn] === 'number' ? b[rankColumn] : -Infinity) - (typeof a[rankColumn] === 'number' ? a[rankColumn] : -Infinity))
        .slice(0, limit);
    pagingContext = undefined;
}
