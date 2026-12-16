// Qumulo returns byte counts as strings, so convert them before doing any arithmetic.
const toNumber = (v) => (v === undefined || v === null || v === '' ? null : Number(v));

const quotas = data?.quotas || [];

result = quotas.map((q) => {
    const limit = toNumber(q.limit);
    const used = toNumber(q.capacity_usage);
    const known = limit !== null && used !== null;

    return {
        directoryId: q.id,
        path: q.path,
        // Qumulo ends directory paths with a slash here but not in share paths, so drop it to let the two be joined.
        folder: String(q.path || '').replace(/\/+$/, '') || '/',
        limit,
        used,
        remaining: known ? Math.max(limit - used, 0) : null,
        usedPercent: known && limit > 0 ? (used / limit) * 100 : null
    };
});

// A SQL tile returns nothing at all if any table in it is empty, so a join can ask for one blank row.
if (context.config.blankRowWhenEmpty && !quotas.length && !context.pagingContext) {
    result = [{ directoryId: null, path: null, folder: null, limit: null, used: null, remaining: null, usedPercent: null }];
}

// paging.next is a link to the next page rather than a bare key, so take the "after" key out of it.
// An empty page or a key that doesn't move on also ends paging, so a bad link can't loop.
const next = String(data?.paging?.next || '');
const match = next.match(/[?&]after=([^&]*)/);
const after = match ? decodeURIComponent(match[1]) : undefined;

pagingContext = quotas.length && after && after !== context.pagingContext ? after : undefined;

if (next && !match) {
    api.report.warning('Only the first page of quotas was read, because the link to the next page was not recognized.');
}
