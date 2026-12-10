const PAGE_SIZE = 100;

const typeOf = (type) => {
    switch (type) {
        case 'CRASH_CONSISTENT':
            return 'Crash-consistent';
        case 'APPLICATION_CONSISTENT':
            return 'Application-consistent';
        default:
            return type || null;
    }
};

// Linear retention keeps a number of recovery points; auto-rollup keeps one per interval for a
// number of intervals.
const INTERVALS = { HOURLY: 'hour', DAILY: 'day', WEEKLY: 'week', MONTHLY: 'month', YEARLY: 'year' };
const retentionText = (value) => {
    if (typeof value === 'number') {
        return value === 1 ? '1 recovery point' : value + ' recovery points';
    }
    if (value && typeof value.frequency === 'number') {
        const unit = INTERVALS[value.snapshotIntervalType] || String(value.snapshotIntervalType || '').toLowerCase();
        return value.frequency + ' ' + unit + (value.frequency === 1 ? '' : 's');
    }
    return null;
};

const policies = (data && data.data) || [];

// One row per replication schedule: a policy that replicates has a local and a remote schedule,
// which can have different RPOs and retention.
result = policies.flatMap((policy) => {
    const configs = policy.replicationConfigurations || [];
    const base = {
        extId: policy.extId,
        name: policy.name,
        description: policy.description || null,
        categoryExtIds: policy.categoryIds || [],
        categoryCount: (policy.categoryIds || []).length
    };
    if (configs.length === 0) {
        return [{ ...base, rpoSeconds: null, type: null, localRetention: null, remoteRetention: null, replication: null }];
    }
    return configs.map((config) => {
        const schedule = config.schedule || {};
        const retention = schedule.retention || {};
        let replication = config.remoteLocationLabel ? 'To another location' : 'Local only';
        if (typeof schedule.syncReplicationAutoSuspendTimeoutSeconds === 'number') {
            replication = 'Synchronous';
        }
        return {
            ...base,
            rpoSeconds: typeof schedule.recoveryPointObjectiveTimeSeconds === 'number' ? schedule.recoveryPointObjectiveTimeSeconds : null,
            type: typeOf(schedule.recoveryPointType),
            localRetention: retentionText(retention.local),
            remoteRetention: retentionText(retention.remote),
            replication
        };
    });
});

const page = Number(url.searchParams.get('$page') || 0);
const total = data && data.metadata && data.metadata.totalAvailableResults;
const morePages = typeof total === 'number' ? (page + 1) * PAGE_SIZE < total : policies.length === PAGE_SIZE;
if (morePages) {
    const next = new URL(url.toString());
    next.searchParams.set('$page', String(page + 1));
    pagingContext = next.toString();
} else {
    pagingContext = undefined;
}
