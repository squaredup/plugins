// Builds one row from an explicit allow-list so nested configuration becomes flat, friendly columns.
// Missing blocks (for example a network without DHCP) give null columns rather than errors.
const n = data || {};
const v4 = n.ipv4Configuration || {};
const dhcp = v4.dhcpConfiguration || {};
const range = dhcp.ipAddressRange || {};
const v6 = n.ipv6Configuration || {};

// Gateway address plus prefix length, e.g. 192.0.2.1/24
const gateway = v4.hostIpAddress
    ? v4.prefixLength !== undefined && v4.prefixLength !== null
        ? `${v4.hostIpAddress}/${v4.prefixLength}`
        : v4.hostIpAddress
    : null;

const orNull = (x) => (x === undefined ? null : x);

result = [
    {
        name: orNull(n.name),
        id: orNull(n.id),
        vlanId: orNull(n.vlanId),
        enabled: orNull(n.enabled),
        management: orNull(n.management),
        subnet: gateway,
        dhcpMode: orNull(dhcp.mode),
        dhcpRange: range.start && range.stop ? `${range.start} – ${range.stop}` : null,
        dnsServers: Array.isArray(dhcp.dnsServerIpAddressesOverride) ? dhcp.dnsServerIpAddressesOverride : null,
        leaseTimeSeconds: orNull(dhcp.leaseTimeSeconds),
        domainName: orNull(dhcp.domainName),
        isolationEnabled: orNull(n.isolationEnabled),
        internetAccessEnabled: orNull(n.internetAccessEnabled),
        mdnsForwardingEnabled: orNull(n.mdnsForwardingEnabled),
        cellularBackupEnabled: orNull(n.cellularBackupEnabled),
        ipv6InterfaceType: orNull(v6.interfaceType),
        // zoneName is a lookup on the imported Firewall Zone, so only the id is emitted
        ...(n.zoneId ? { zoneId: n.zoneId } : {})
    }
];
