const start = Number(context.timeframe.unixStart);
const end = Number(context.timeframe.unixEnd);

// When the period is before the cluster's first record, Qumulo returns that first record instead of nothing.
const inPeriod = (data || []).filter((p) => p.period_start_time <= end && p.period_start_time > start - 86400);

result = inPeriod.map((p) => ({
    timestamp: new Date(p.period_start_time * 1000).toISOString(),
    used: Number(p.capacity_used),
    data: Number(p.data_used),
    metadata: Number(p.metadata_used),
    snapshots: Number(p.snapshot_used),
    total: Number(p.total_usable)
}));
