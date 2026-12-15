// Network site UUIDs are derived from the site name, so the same UUID appears on every console.
// The site's object ID adds the console's host ID to keep it unique.
const prop = (v) => (Array.isArray(v) ? v[0] : v);
const host = context.objects[0] || {};
const hostId = prop(host.rawId);
const consoleName = prop(host.name);

result = (data.data || []).map((s) => ({
    id: `${hostId}-${s.id}`,
    name: `${consoleName} / ${s.name}`,
    siteName: s.name,
    internalReference: s.internalReference,
    networkSiteId: s.id,
    hostId,
    consoleName
}));
