const selected = (name) =>
    new Set([].concat(context.config?.[name] || []).map((o) => String([].concat(o.rawId)[0])));
const organizations = selected("organization");
const collectors = selected("collector");

result = (data || [])
    .filter(
        (c) =>
            (!organizations.size || organizations.has(String(c.organization?.id))) &&
            (!collectors.size || collectors.has(String(c.id))),
    )
    .map((c) => ({
        id: String(c.id),
        name: c.display_name ?? null,
        status: c.status?.value ?? null,
        lastStatusChange: c.status?.last_change ?? null,
        organizationId: c.organization?.id == null ? null : String(c.organization.id),
        organizationName: c.organization?.name ?? null,
        team: c.team?.name ?? null,
        timezone: c.timezone ?? null,
        wanIp: c.wan_info?.ip ?? null,
        wanHostname: c.wan_info?.hostname ?? null,
        agentVersion: c.version?.agent ?? null,
        latitude: c.location?.latitude == null ? null : Number(c.location.latitude),
        longitude: c.location?.longitude == null ? null : Number(c.location.longitude),
        customerId: c.installation_info?.customer_id ?? null,
        contractId: c.installation_info?.contract_id ?? null,
        tags: (c.tags || []).map((t) => t.name),
        createdAt: c.creation_time ?? null,
    }));
