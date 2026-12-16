// Qumulo doesn't document the unit. Latency is in microseconds and throughput in bytes per second.
const MICROSECONDS_TO_MS = 1 / 1000;

const series = _.keyBy(data || [], 'id');
const times = series['iops.read.rate']?.times || [];
const start = Number(context.timeframe.unixStart);
const end = Number(context.timeframe.unixEnd);

// Qumulo returns a sample every 5 seconds (17,280 a day for each series), so average them into at most 360 points.
const bucketSeconds = Math.max(5, Math.ceil((end - start) / 360 / 5) * 5);

const average = (id, buckets, { skipIdle = false, scale = 1 } = {}) => {
    const values = series[id]?.values || [];
    // Latency is 0 whenever there were no operations to time, which would drag the average down. If
    // there were none in the whole period, keep the zeros so an idle cluster isn't an empty chart.
    const skipZeros = skipIdle && values.some((v) => v > 0);

    return buckets.map(({ indexes }) => {
        const samples = indexes.map((i) => values[i]).filter((v) => _.isFinite(v) && !(skipZeros && v === 0));
        return samples.length ? _.mean(samples) * scale : null;
    });
};

// "times" holds one more entry than "values": the end of the last interval.
const sampleIndexes = _.range(Math.max(times.length - 1, 0)).filter((i) => times[i] >= start && times[i] <= end);
const buckets = _.map(
    _.groupBy(sampleIndexes, (i) => Math.floor(times[i] / bucketSeconds) * bucketSeconds),
    (indexes, time) => ({ time: Number(time), indexes })
);

const columns = {
    readLatency: average('latency.read.rate', buckets, { skipIdle: true, scale: MICROSECONDS_TO_MS }),
    writeLatency: average('latency.write.rate', buckets, { skipIdle: true, scale: MICROSECONDS_TO_MS }),
    metadataLatency: average('latency.metadata.rate', buckets, { skipIdle: true, scale: MICROSECONDS_TO_MS }),
    readIops: average('iops.read.rate', buckets),
    writeIops: average('iops.write.rate', buckets),
    readThroughput: average('throughput.read.rate', buckets),
    writeThroughput: average('throughput.write.rate', buckets)
};

result = _.sortBy(
    buckets.map(({ time }, i) => ({
        timestamp: new Date(time * 1000).toISOString(),
        ..._.mapValues(columns, (values) => values[i])
    })),
    'timestamp'
);
