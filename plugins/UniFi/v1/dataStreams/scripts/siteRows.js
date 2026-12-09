// Adds the site each row belongs to, so rows from several sites can be told apart and imported
// objects can be related to their site and console.
const prop = (v) => (Array.isArray(v) ? v[0] : v);
const site = context.objects[0] || {};
const hostId = prop(site.hostId);
const consoleName = prop(site.consoleName);

result = (data.data || []).map((r) => ({
    ...r,
    objectName: `${consoleName} / ${r.name}`,
    site: prop(site.name),
    siteKey: prop(site.rawId),
    networkSiteId: prop(site.networkSiteId),
    hostId
}));
