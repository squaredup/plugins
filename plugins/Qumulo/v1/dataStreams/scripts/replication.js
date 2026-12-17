// Shared by Replication Sources and Replication Targets. Qumulo returns large numbers as strings.
const toNumber = (v) => (v === undefined || v === null || v === '' ? null : Number(v));
const sentence = (v) => (v ? v[0] + v.slice(1).toLowerCase().replace(/_/g, ' ') : null);

const MODES = {
    REPLICATION_CONTINUOUS: 'Continuous',
    REPLICATION_SNAPSHOT_POLICY: 'Snapshot policy',
    REPLICATION_SNAPSHOT_POLICY_WITH_CONTINUOUS: 'Snapshot policy and continuous'
};

result = (data || []).map((r) => {
    const job = r.replication_job_status || {};

    return {
        id: r.id,
        // A relationship stays established when its jobs fail, so show the failure instead.
        status: r.state === 'ESTABLISHED' && r.error_from_last_job ? 'Last job failed' : sentence(r.state),
        sourceCluster: r.source_cluster_name || null,
        sourcePath: r.source_root_path || null,
        targetCluster: r.target_cluster_name || r.target_address || null,
        targetPath: r.target_root_path || null,
        enabled: r.replication_enabled,
        mode: MODES[r.replication_mode] || r.replication_mode,
        queuedSnapshots: r.queued_snapshot_count,
        running: r.job_state === 'REPLICATION_RUNNING',
        recoveryPoint: r.recovery_point || null,
        lastJobDuration: r.duration_of_last_job?.nanoseconds ? Number(r.duration_of_last_job.nanoseconds) / 1e9 : null,
        percentComplete: job.percent_complete ?? null,
        secondsRemaining: toNumber(job.estimated_seconds_remaining),
        bytesRemaining: toNumber(job.bytes_remaining),
        throughput: toNumber(job.throughput_current),
        lastError: r.error_from_last_job || r.end_reason || null
    };
});

// A SQL tile returns nothing at all if any table in it is empty, so a join can ask for one blank row.
if (context.config.blankRowWhenEmpty && !result.length) {
    result = [
        {
            sourcePath: null,
            status: null,
            sourceCluster: null,
            targetCluster: null,
            targetPath: null,
            enabled: null,
            mode: null,
            queuedSnapshots: null,
            running: null,
            recoveryPoint: null,
            lastJobDuration: null,
            percentComplete: null,
            secondsRemaining: null,
            bytesRemaining: null,
            throughput: null,
            lastError: null,
            id: null
        }
    ];
}
