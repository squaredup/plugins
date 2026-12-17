// Shared by Hub Portals and Spoke Portals. Returns a row for each shared directory, or one row for
// a portal that has none yet.
const base = context.dataSources[0].baseUrl;
const portals = data?.entries || [];

const call = async (path, body) => {
    const response = await fetch(`${base}${path}`, {
        method: body ? 'post' : 'get',
        headers: { Authorization: headers.Authorization, Accept: 'application/json', 'Content-Type': 'application/json' },
        ...(body && { body: JSON.stringify(body) })
    });

    if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
    }

    return response.json();
};

const ACCESS = { PORTAL_READ_ONLY: 'Read-only', PORTAL_READ_WRITE: 'Read-write', PORTAL_PAUSED: 'Paused', PORTAL_SUSPENDED: 'Suspended' };
const STATES = {
    PENDING: 'Awaiting authorization',
    QUIESCING: 'Becoming read-only',
    PAUSING: 'Pausing',
    SUSPENDING: 'Suspending',
    DELETING: 'Deleting'
};
const sentence = (v) => (v ? v[0] + v.slice(1).toLowerCase().replace(/_/g, ' ') : null);

// A paused or suspended portal refuses clients by design, so show that rather than its connection.
const statusOf = (p) =>
    STATES[p.state] || (['PORTAL_PAUSED', 'PORTAL_SUSPENDED'].includes(p.type) ? ACCESS[p.type] : sentence(p.status));
const addresses = (hosts) => (hosts || []).map((h) => h.address).join(', ') || null;

// Qumulo gives directories on this cluster as file IDs.
const localIds = [
    ...new Set(portals.flatMap((p) => [...(p.authorized_roots || []), ...(p.pending_roots || []), ...(p.roots || []).map((r) => r.local_root)]))
].filter(Boolean);
const paths = {};

if (localIds.length) {
    try {
        const resolved = await call('/v1/files/try-resolve', { ids: localIds });
        (resolved.available || []).forEach((f) => (paths[f.id] = f.path));
    } catch (e) {
        api.report.warning(`Directories are shown as file IDs, because their paths could not be read: ${e.message}`);
    }
}

const cached = {};

if (portals.some((p) => p.roots)) {
    try {
        (await call('/v1/portal/file-systems/')).forEach((f) => (cached[f.uuid] = Number(f.usage_bytes)));
    } catch (e) {
        api.report.warning(`Cached data is blank, because it could not be read: ${e.message}`);
    }
}

const rootsOf = (p) => {
    const roots = p.roots
        ? p.roots.map((r) => ({
              path: paths[r.local_root] || r.local_root,
              remotePath: r.remote_root_path || r.remote_root,
              authorized: r.authorized
          }))
        : [
              ...(p.authorized_roots || []).map((id) => ({ path: paths[id] || id, authorized: true })),
              ...(p.pending_roots || []).map((id) => ({ path: paths[id] || id, authorized: false }))
          ];

    return roots.length ? roots : [{}];
};

result = portals.flatMap((p) =>
    rootsOf(p).map((root) => ({
        path: root.path || null,
        status: statusOf(p),
        access: ACCESS[p.type] || p.type,
        authorized: root.authorized ?? null,
        // A spoke portal doesn't always report the hub cluster's name.
        remoteCluster: p.spoke_cluster_name || p.hub_cluster_name || addresses(p.spoke_hosts || p.hub_hosts),
        remoteAddresses: addresses(p.spoke_hosts || p.hub_hosts),
        remotePath: root.remotePath || null,
        // Some versions leave out filesystem_uuid, and use the hub cluster's UUID for the file system.
        cachedData: cached[p.filesystem_uuid] ?? cached[p.hub_cluster_uuid] ?? null,
        portalId: p.id,
        remotePortalId: p.hub_id ?? null
    }))
);

// A SQL tile returns nothing at all if any table in it is empty, so a join can ask for one blank row.
if (context.config.blankRowWhenEmpty && !result.length) {
    result = [
        {
            path: null,
            status: null,
            access: null,
            authorized: null,
            remoteCluster: null,
            remoteAddresses: null,
            portalId: null,
            remotePath: null,
            cachedData: null,
            remotePortalId: null
        }
    ];
}
