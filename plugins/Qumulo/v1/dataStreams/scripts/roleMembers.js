const KINDS = {
    LOCAL: 'Local',
    ACTIVE_DIRECTORY: 'Active Directory',
    POSIX_USER: 'POSIX user',
    POSIX_GROUP: 'POSIX group',
    WORLD: 'Everyone'
};

// Each request is for one role. Its properties may arrive as one-item arrays.
const one = (v) => (Array.isArray(v) ? v[0] : v);
const role = one(context.objects?.[0]?.name);
const members = Object.values(data?.members || {});

const idOf = (m) => {
    if (m.sid) return m.sid;
    if (m.uid != null) return `UID ${m.uid}`;
    if (m.gid != null) return `GID ${m.gid}`;
    return m.auth_id || '';
};

result = members.map((m) => ({
    role,
    member: m.name || m.sid || m.auth_id || '',
    kind: KINDS[m.domain] || m.domain || '',
    id: idOf(m)
}));

// paging.next is a link to the next page, so take the "after" key out of it. An empty page or a key
// that doesn't move on ends paging, so a bad link can't loop.
const next = String(data?.paging?.next || '');
const match = next.match(/[?&]after=([^&]*)/);
const after = match ? decodeURIComponent(match[1]) : undefined;

pagingContext = members.length && after && after !== context.pagingContext ? after : undefined;
