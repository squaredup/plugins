const entries = data?.entries || [];
const TYPES = { GENERIC: 'Generic', S3: 'S3', WELL_KNOWN: 'Well known' };

// Values are base64. One that isn't text stays as base64.
const decode = (value) => {
    try {
        return decodeURIComponent([...atob(value)].map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`).join(''));
    } catch {
        return value;
    }
};

result = entries.map((e) => ({ key: e.key, value: decode(e.value || ''), type: TYPES[e.type] || e.type }));

// paging.next is a link to the next page rather than a bare key, so take the "after" key out of it.
// An empty page or a key that doesn't move on also ends paging, so a bad link can't loop.
const next = String(data?.paging?.next || '');
const match = next.match(/[?&]after=([^&]*)/);
const after = match ? decodeURIComponent(match[1]) : undefined;

pagingContext = entries.length && after && after !== context.pagingContext ? after : undefined;

if (next && !match) {
    api.report.warning('Only the first page of metadata was read, because the link to the next page was not recognized.');
}
