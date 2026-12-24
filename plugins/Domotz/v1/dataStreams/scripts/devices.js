const collector = context.objects?.[0];

// Network links are not part of the device list. "from" is the switch or router, "to" the device behind it.
const connectedTo = {};
const connectedDevices = {};
try {
    const response = await fetch(new URL("network-topology", url).href, { headers });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    for (const { from, to } of (await response.json()).edges || []) {
        (connectedTo[to] ??= new Set()).add(String(from));
        (connectedDevices[from] ??= new Set()).add(to);
    }
} catch (e) {
    api.report.warning(`Could not read the network topology: ${e.message}`);
}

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
    connectedToIds: [...(connectedTo[d.id] || [])],
    connectedDevices: connectedDevices[d.id]?.size || 0,
}));
