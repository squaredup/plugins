const grants = data?.grants || [];
const paths = {};

// Locks only carry a file ID.
if (grants.length) {
    try {
        const response = await fetch(`${context.dataSources[0].baseUrl}/v1/files/try-resolve`, {
            method: 'post',
            headers: { Authorization: headers.Authorization, Accept: 'application/json', 'Content-Type': 'application/json' },
            body: JSON.stringify({ ids: [...new Set(grants.map((g) => g.file_id))] })
        });

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        ((await response.json()).available || []).forEach((f) => (paths[f.id] = f.path));
    } catch (e) {
        api.report.warning(`Files are shown as file IDs, because their paths could not be read: ${e.message}`);
    }
}

// API_SHARE_MODE_EXCLUDE_WRITE becomes "Exclude write".
const modeLabel = (m) => {
    const words = m.replace(/^API_(SHARE_MODE|BYTE_RANGE)_/, '').replace(/_OP$/, '').toLowerCase().replace(/_/g, ' ');
    return words[0].toUpperCase() + words.slice(1);
};

result = grants.map((g) => ({
    path: paths[g.file_id] || g.file_id,
    client: g.owner_address || null,
    clientName: g.owner_name || null,
    mode: (g.mode || []).map(modeLabel).join(', '),
    nodeAddress: g.node_address || null,
    offset: g.offset ?? null,
    size: g.size ?? null,
    snapshotId: g.snapshot_id || null,
    fileId: g.file_id,
    ownerId: g.owner_id
}));

// A SQL tile returns nothing at all if any table in it is empty, so a query that combines lock types
// can ask for one blank row. Only the first page adds it.
if (context.config.blankRowWhenEmpty && !result.length && !context.pagingContext) {
    result = [{ path: null, client: null, clientName: null, mode: null, nodeAddress: null, offset: null, size: null, snapshotId: null, fileId: null, ownerId: null }];
}

// Byte-range locks return a "next" link even with no locks, and its key never changes. An empty page
// or a repeated key therefore ends paging.
const next = String(data?.paging?.next || '');
const match = next.match(/[?&]after=([^&]*)/);
const after = match ? decodeURIComponent(match[1]) : undefined;

pagingContext = grants.length && after && after !== context.pagingContext ? after : undefined;

if (next && !match) {
    api.report.warning('Only the first page of locks was read, because the link to the next page was not recognized.');
}
