const seconds = (duration) => (duration?.nanoseconds ? Number(duration.nanoseconds) / 1e9 : null);
const sessions = data?.session_infos || [];

result = sessions.map((s) => ({
    // Drop any port number, so that all of a client's sessions group together.
    client: String(s.originator || '').replace(/^(\d+\.\d+\.\d+\.\d+):\d+$/, '$1').replace(/^\[(.*)\]:\d+$/, '$1') || null,
    user: s.user?.name || s.user?.sid || null,
    openFiles: s.num_opens,
    serverAddress: s.server_address,
    openFor: seconds(s.time_open),
    idleFor: seconds(s.time_idle),
    encrypted: s.is_encrypted,
    guest: s.is_guest,
    tenantId: s.tenant_id
}));

// paging.next is a link to the next page rather than a bare key, so take the "after" key out of it.
// An empty page or a key that doesn't move on also ends paging, so a bad link can't loop.
const next = String(data?.paging?.next || '');
const match = next.match(/[?&]after=([^&]*)/);
const after = match ? decodeURIComponent(match[1]) : undefined;

pagingContext = sessions.length && after && after !== context.pagingContext ? after : undefined;

if (next && !match) {
    api.report.warning('Only the first page of SMB sessions was read, because the link to the next page was not recognized.');
}
