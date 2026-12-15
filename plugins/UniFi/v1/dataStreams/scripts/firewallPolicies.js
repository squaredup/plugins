// Firewall policies for a site, or only those involving a firewall zone when the stream is scoped
// to one. The zone name columns are lookups on the imported Firewall Zone objects, so only the
// zone ids are emitted. Rows are built from an explicit allow-list of fields.
const prop = (v) => (Array.isArray(v) ? v[0] : v);
const scoped = context.objects[0] || {};
const isZone = [scoped.sourceType, scoped.type].map(prop).includes('Firewall Zone');
const zoneId = isZone ? prop(scoped.rawId) : null;
const hostId = prop(scoped.hostId);
const siteId = prop(scoped.networkSiteId);
const siteKey = isZone ? prop(scoped.siteKey) : prop(scoped.rawId);

result = (data.data || [])
    .filter((r) => !isZone || (r.source || {}).zoneId === zoneId || (r.destination || {}).zoneId === zoneId)
    .map((r) => {
        const sourceZoneId = (r.source || {}).zoneId;
        const destinationZoneId = (r.destination || {}).zoneId;
        const from = sourceZoneId === zoneId;
        const to = destinationZoneId === zoneId;
        return {
            id: r.id,
            name: r.name,
            enabled: r.enabled,
            index: r.index,
            'action.type': (r.action || {}).type ?? null,
            ...(sourceZoneId && { sourceZoneId }),
            ...(destinationZoneId && { destinationZoneId }),
            'ipProtocolScope.ipVersion': (r.ipProtocolScope || {}).ipVersion ?? null,
            loggingEnabled: r.loggingEnabled ?? null,
            'metadata.origin': (r.metadata || {}).origin ?? null,
            ...(isZone ? { direction: from && to ? 'Within zone' : from ? 'From zone' : 'To zone' } : {}),
            ...(isZone ? { zone: prop(scoped.name) } : { site: prop(scoped.name) }),
            siteKey,
            networkSiteId: siteId,
            hostId
        };
    });
