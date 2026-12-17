const handles = data?.file_handles || [];
const users = {};

// Qumulo only gives the user's internal ID here, so take names and addresses from the sessions.
if (handles.length) {
    try {
        const response = await fetch(`${context.dataSources[0].baseUrl}/v1/smb/sessions/?limit=1000`, {
            headers: { Authorization: headers.Authorization, Accept: 'application/json' }
        });

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        ((await response.json()).session_infos || []).forEach((s) => {
            const entry = (users[s.user?.auth_id] ??= { name: s.user?.name || s.user?.sid, clients: new Set() });
            entry.clients.add(String(s.originator || '').replace(/^(\d+\.\d+\.\d+\.\d+):\d+$/, '$1').replace(/^\[(.*)\]:\d+$/, '$1'));
        });
    } catch (e) {
        api.report.warning(`Users are blank, because the SMB sessions could not be read: ${e.message}`);
    }
}

const ACCESS = [
    ['Read', ['FILE_READ_DATA', 'GENERIC_READ', 'GENERIC_ALL']],
    ['Write', ['FILE_WRITE_DATA', 'FILE_APPEND_DATA', 'GENERIC_WRITE', 'GENERIC_ALL']],
    ['Delete', ['DELETE', 'GENERIC_ALL']]
];

result = handles.map(({ file_number: fileId, handle_info: h }) => {
    const mask = (h.access_mask || []).map((m) => m.replace('MS_ACCESS_', ''));
    const user = users[h.owner];

    return {
        path: h.path || fileId,
        type: h.path ? (h.path.endsWith('/') ? 'Folder' : 'File') : null,
        user: user?.name || null,
        userClients: user ? [...user.clients].filter(Boolean).join(', ') : null,
        access: ACCESS.filter(([, flags]) => flags.some((f) => mask.includes(f))).map(([label]) => label).join(', ') || 'Attributes only',
        locks: h.num_byte_range_locks,
        fileId,
        handle: h.location
    };
});

// paging.next is a link to the next page rather than a bare key, so take the "after" key out of it.
// An empty page or a key that doesn't move on also ends paging, so a bad link can't loop.
const next = String(data?.paging?.next || '');
const match = next.match(/[?&]after=([^&]*)/);
const after = match ? decodeURIComponent(match[1]) : undefined;

pagingContext = handles.length && after && after !== context.pagingContext ? after : undefined;

if (next && !match) {
    api.report.warning('Only the first page of open files was read, because the link to the next page was not recognized.');
}
