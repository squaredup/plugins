// Loki returns { data: [ { pattern, level?, samples: [[unixSeconds, count], ...] } ] }.
// Flatten to one row per pattern per sample bucket, skipping empty buckets (Loki zero-fills every step).
result = (data?.data || []).flatMap((p) =>
    (p.samples || [])
        .filter(([, count]) => Number(count) > 0)
        .map(([ts, count]) => ({
            timestamp: new Date(ts * 1000).toISOString(),
            pattern: p.pattern,
            level: p.level ?? null,
            count: Number(count)
        }))
);
