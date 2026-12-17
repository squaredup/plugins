// Cluster stats come back as one { timestamp, value } array per metric. This pivots them into
// one row per timestamp. With a summary selected, the samples are reduced here to a single row.
const stats = (data && data.data) || {};
const object = context.objects[0] || {};
const summary = (context.config && context.config.summary) || 'timeline';

const ppmToPercent = (v) => v / 10000;
const usecsToMs = (v) => v / 1000;
const same = (v) => v;
const toGiB = (v) => v / 1073741824;
const toTiB = (v) => v / 1099511627776;

const metrics = {
    cpuUsagePercent: ['hypervisorCpuUsagePpm', ppmToPercent],
    memoryUsagePercent: ['aggregateHypervisorMemoryUsagePpm', ppmToPercent],
    iops: ['controllerNumIops', same],
    readIops: ['controllerNumReadIops', same],
    writeIops: ['controllerNumWriteIops', same],
    latencyMs: ['controllerAvgIoLatencyUsecs', usecsToMs],
    readLatencyMs: ['controllerAvgReadIoLatencyUsecs', usecsToMs],
    writeLatencyMs: ['controllerAvgWriteIoLatencyUsecs', usecsToMs],
    bandwidthKBps: ['ioBandwidthKbps', same],
    storageUsedTiB: ['storageUsageBytes', toTiB],
    storageCapacityTiB: ['storageCapacityBytes', toTiB],
    storageFreeTiB: ['freePhysicalStorageBytes', toTiB],
    memoryUsedGiB: ['overallMemoryUsageBytes', toGiB],
    memoryCapacityGiB: ['memoryCapacityBytes', toGiB],
    powerWatts: ['powerConsumptionInstantWatt', same],
    // Nutanix reports -1 when the NCC score is unknown.
    healthScore: ['healthCheckScore', (v) => (v < 0 ? null : v)]
};

// Metrics that rarely change, such as memoryCapacityBytes, come back as a single point stamped
// with when they last changed, which can be months before the timeframe. A single point older than
// the newest sample applies to every row instead of becoming a row of its own, even when every
// metric has only one point (a short timeframe).
const series = Object.entries(metrics).map(([column, [metric, convert]]) => [
    column,
    (stats[metric] || [])
        .filter((point) => point && typeof point.value === 'number')
        .map((point) => ({ timestamp: point.timestamp, value: convert(point.value) }))
]);
const timeOf = (point) => new Date(point.timestamp).getTime();
const newest = Math.max(0, ...series.flatMap(([, points]) => points.map(timeOf)));
const constants = {};
const rowsByTime = new Map();
for (const [column, points] of series) {
    if (points.length === 1 && timeOf(points[0]) < newest) {
        constants[column] = points[0].value;
        continue;
    }
    for (const point of points) {
        const row = rowsByTime.get(point.timestamp) || { timestamp: point.timestamp };
        row[column] = point.value;
        rowsByTime.set(point.timestamp, row);
    }
}

// Some clusters never return overallMemoryUsageBytes; usage percent times capacity stands in. It's
// worked out for each sample before any summary, so a capacity change in the timeframe can't pair a
// percentage from one sample with a capacity from another.
const memoryUsedOf = (row) =>
    typeof row.memoryUsedGiB === 'number'
        ? row.memoryUsedGiB
        : typeof row.memoryUsagePercent === 'number' && row.memoryCapacityGiB
          ? (row.memoryUsagePercent / 100) * row.memoryCapacityGiB
          : null;

let rows = [...rowsByTime.values()]
    .map((row) => ({ ...constants, ...row }))
    .map((row) => ({ ...row, memoryUsedGiB: memoryUsedOf(row) }))
    .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

if (summary !== 'timeline' && rows.length > 1) {
    const reduced = { timestamp: rows[rows.length - 1].timestamp };
    for (const column of Object.keys(metrics)) {
        const values = rows.map((row) => row[column]).filter((v) => typeof v === 'number');
        if (values.length === 0) {
            continue;
        }
        if (column === 'healthScore' && summary !== 'latest') {
            // Keep the worst score so a summary doesn't hide a dip.
            reduced[column] = Math.min(...values);
        } else if (summary === 'peak') {
            reduced[column] = Math.max(...values);
        } else if (summary === 'latest') {
            reduced[column] = values[values.length - 1];
        } else {
            reduced[column] = values.reduce((sum, v) => sum + v, 0) / values.length;
        }
    }
    // Storage used and capacity are divided into a percentage, so the latest values come from one sample,
    // or are left blank when no sample has both.
    if (summary === 'latest') {
        const lastStorage = [...rows].reverse().find((row) => typeof row.storageUsedTiB === 'number' && typeof row.storageCapacityTiB === 'number') || {};
        for (const column of ['storageUsedTiB', 'storageCapacityTiB', 'storageFreeTiB']) {
            reduced[column] = typeof lastStorage[column] === 'number' ? lastStorage[column] : null;
        }
    }
    rows = [reduced];
}

// Health score to state. Nutanix documents NCC bands of Good 100, Info 98, Warning 74, Critical
// 24 and Error 13, but real scores fall between them (71 to 84 were seen on a live Prism
// Central), so anything above the Critical band counts as Warning.
const healthOf = (score) => {
    if (typeof score !== 'number') {
        return 'Unknown';
    }
    if (score >= 98) {
        return 'Good';
    }
    return score > 24 ? 'Warning' : 'Critical';
};

// ESXi clusters return no memory byte counts. Every metric key is still written (as null) so the
// columns exist: a SQL tile only gets the columns its rows contain, and Capacity Runway's query
// failed with "column not found" on a Prism Central with only ESXi clusters.
const noMetrics = Object.fromEntries(Object.keys(metrics).map((column) => [column, null]));

result = rows.map((row) => ({
    ...noMetrics,
    ...row,
    clusterExtId: object.rawId,
    clusterName: object.name,
    storageUsagePercent:
        typeof row.storageUsedTiB === 'number' && row.storageCapacityTiB
            ? (row.storageUsedTiB / row.storageCapacityTiB) * 100
            : null,
    health: healthOf(row.healthScore)
}));
