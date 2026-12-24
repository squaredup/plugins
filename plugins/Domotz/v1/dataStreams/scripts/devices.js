const collector = context.objects?.[0];

// Domotz returns SNMP community strings in "details", so only named fields are copied.
result = [].concat(data || []).map((d) => ({
    id: String(d.id),
    name: d.display_name ?? null,
    status: d.status ?? null,
    lastStatusChange: d.last_status_change ?? null,
    collectorId: collector?.rawId == null ? null : String([].concat(collector.rawId)[0]),
    collectorName: collector?.name ?? null,
    type: d.type?.label ?? null,
    vendor: d.user_data?.vendor || d.vendor || null,
    model: d.user_data?.model || d.model || null,
    ipAddresses: d.ip_addresses || [],
    macAddress: d.hw_address ?? null,
    serial: d.details?.serial ?? null,
    firmware: d.details?.firmware_version ?? null,
    os: d.os?.version || d.os?.name || null,
    zone: d.details?.zone ?? null,
    room: d.details?.room ?? null,
    importance: d.importance ?? null,
    snmpStatus: d.snmp_status ?? null,
    authenticationStatus: d.authentication_status ?? null,
    openTcpPorts: d.open_ports?.tcp || [],
    openUdpPorts: d.open_ports?.udp || [],
    tags: (d.tags || []).map((t) => t.name),
    firstSeen: d.first_seen_on ?? null,
}));
