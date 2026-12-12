// VM stats come back as one tuple per timestamp, with every metric as a sibling key, which is
// already row-shaped; the script converts units and reduces to one row when a summary is selected.
const vmStats = (data && data.data) || {};
const object = context.objects[0] || {};
const summary = (context.config && context.config.summary) || 'timeline';

const ppmToPercent = (v) => v / 10000;
const same = (v) => v;
const toGiB = (v) => v / 1073741824;

const metrics = {
    cpuUsagePercent: ['hypervisorCpuUsagePpm', ppmToPercent],
    cpuReadyPercent: ['hypervisorCpuReadyTimePpm', ppmToPercent],
    memoryUsagePercent: ['memoryUsagePpm', ppmToPercent],
    guestMemoryUsagePercent: ['guestMemoryUsagePpm', ppmToPercent],
    diskUsagePercent: ['diskUsagePpm', ppmToPercent],
    diskCapacityGiB: ['diskCapacityBytes', toGiB],
    iops: ['controllerNumIops', same],
    readIops: ['controllerNumReadIops', same],
    writeIops: ['controllerNumWriteIops', same],
    latencyMs: ['controllerAvgIoLatencyMicros', (v) => v / 1000],
    bandwidthKBps: ['controllerIoBandwidthKbps', same],
    networkReceivedMbps: ['hypervisorNumReceivedBytes', null],
    networkTransmittedMbps: ['hypervisorNumTransmittedBytes', null]
};

// Network bytes are totals for each sample's timespan (about 30 s), not rates, and not for the
// sampling interval: a live Prism Central showed counter / rate = hypervisorTimespanMicros. They
// become megabits per second using the tuple's own timespan, or 30 s when it is missing.
const toMbps = (bytes, tuple) => {
    const seconds = typeof tuple.hypervisorTimespanMicros === 'number' && tuple.hypervisorTimespanMicros > 0 ? tuple.hypervisorTimespanMicros / 1e6 : 30;
    return (bytes * 8) / seconds / 1e6;
};

// Tuples carry a timestamp only when $select names stats/timestamp. Should one ever arrive
// without it, the tuples are spread evenly over the timeframe, oldest first, the order VM stats
// arrive in (cluster and host stats arrive newest first).
const tuples = (vmStats.stats || []).filter(Boolean);
const end = context.timeframe && context.timeframe.end ? new Date(context.timeframe.end).getTime() : Date.now();
const start = context.timeframe && context.timeframe.start ? new Date(context.timeframe.start).getTime() : end;
const step = tuples.length ? (end - start) / tuples.length : 0;
const timestampOf = (tuple, index) => tuple.timestamp || new Date(end - (tuples.length - 1 - index) * step).toISOString();

let rows = tuples
    .map((tuple, index) => {
        const row = { timestamp: timestampOf(tuple, index) };
        for (const [column, [metric, convert]] of Object.entries(metrics)) {
            if (typeof tuple[metric] === 'number') {
                row[column] = convert ? convert(tuple[metric]) : toMbps(tuple[metric], tuple);
            }
        }
        return row;
    })
    .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

if (summary !== 'timeline' && rows.length > 1) {
    const reduced = { timestamp: rows[rows.length - 1].timestamp };
    for (const column of Object.keys(metrics)) {
        const values = rows.map((row) => row[column]).filter((v) => typeof v === 'number');
        if (values.length === 0) {
            continue;
        }
        if (summary === 'peak') {
            reduced[column] = Math.max(...values);
        } else if (summary === 'latest') {
            reduced[column] = values[values.length - 1];
        } else {
            reduced[column] = values.reduce((sum, v) => sum + v, 0) / values.length;
        }
    }
    rows = [reduced];
}

result = rows.map((row) => ({ ...row, vmExtId: object.rawId, vmName: object.name }));
