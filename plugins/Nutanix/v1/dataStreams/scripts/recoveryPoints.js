const PAGE_SIZE = 100;
const HOUR = 3600000;

// Backup software that snapshots through the Nutanix API (Veeam, HYCU, Rubrik and others) gets
// recovery points named third_party_backup_snapshot_<id>. Protection policy snapshots are named by
// their creation time, e.g. 20261210-14:08:07-GMT-0500. Anything else is Other: a snapshot taken by hand, by a
// script or by another tool. The source is inferred from the name only.
const sourceOf = (name) => {
    if (/^third_party_backup_snapshot_/i.test(name || '')) {
        return 'Backup software';
    }
    if (/^\d{8}-\d{2}:\d{2}:\d{2}-GMT[+-]\d{4}$/.test(name || '')) {
        return 'Protection policy';
    }
    return 'Other';
};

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

const now = Date.now();
const recoveryPoints = (data && data.data) || [];

// A recovery point can hold several VMs (a consistency group); each gets its own row.
const toRows = (rp) => {
    const created = Date.parse(rp.creationTime);
    const expires = Date.parse(rp.expirationTime);
    // Prism Central 7.6.1 can leave out sourceLocation; locationReferences then holds the cluster.
    const clusterIds = (rp.sourceLocation && rp.sourceLocation.clusterExtIds) || (rp.locationReferences || []).map((location) => location.locationExtId);
    return (rp.vmRecoveryPoints || []).map((vmRp) => ({
        extId: rp.extId,
        name: rp.name || null,
        vmExtId: vmRp.vmExtId || null,
        clusterExtId: clusterIds[0] || null,
        creationTime: rp.creationTime || null,
        // The UTC date and hour, so tiles can count recovery points per day or show when backups run.
        day: rp.creationTime ? String(rp.creationTime).slice(0, 10) : null,
        hour: Number.isNaN(created) ? null : new Date(created).getUTCHours(),
        ageHours: Number.isNaN(created) ? null : (now - created) / HOUR,
        expirationTime: rp.expirationTime || null,
        retentionDays: Number.isNaN(created) || Number.isNaN(expires) ? null : (expires - created) / (24 * HOUR),
        source: sourceOf(rp.name),
        type: typeOf(rp.recoveryPointType),
        status: rp.status || null,
        vmCategories: vmRp.vmCategories || []
    }));
};

// The VM filter selects recovery points that hold a selected VM; other VMs in the same recovery point are dropped here.
const selectedVms = new Set([].concat((context.config || {}).vm || []).map((o) => [].concat(o && o.rawId)[0]).filter(Boolean));
result = recoveryPoints.flatMap(toRows).filter((row) => selectedVms.size === 0 || selectedVms.has(row.vmExtId));

// With "even" or "odd" pages the stream reads every other page, so a SQL tile can read both halves at
// once and union them.
const pages = (context.config || {}).pages;
const step = pages === 'even' || pages === 'odd' ? 2 : 1;

// A SQL tile returns nothing at all, without an error, when one of its tables has no rows. A Prism Central
// with 100 or fewer items leaves the odd half empty, which would blank every tile that reads it, so an
// empty page of an even or odd read returns one row instead, with every column (the SQL engine takes a
// table's columns from its rows, and a union needs the same columns) and no ID. The dashboards' SQL drops it.
if (step === 2 && result.length === 0) {
    result = [Object.fromEntries(Object.keys(toRows({ vmRecoveryPoints: [{}] })[0]).map((key) => [key, null]))];
}

const page = Number(url.searchParams.get('$page') || 0);
const total = data && data.metadata && data.metadata.totalAvailableResults;
const morePages = typeof total === 'number' ? (page + step) * PAGE_SIZE < total : recoveryPoints.length === PAGE_SIZE;
if (morePages) {
    const next = new URL(url.toString());
    next.searchParams.set('$page', String(page + step));
    pagingContext = next.toString();
} else {
    pagingContext = undefined;
}
