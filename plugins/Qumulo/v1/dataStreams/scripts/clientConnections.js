// The cluster also lists its nodes' REST connections to themselves, which aren't clients.
const isLoopback = (address) => /^(127\.|::1$|::ffff:127\.)/i.test(address);

result = (data || []).flatMap((node) =>
    (node.connections || [])
        .filter((c) => !isLoopback(String(c.network_address || '')))
        .map((c) => ({
            nodeId: node.id,
            protocol: String(c.type || '').replace(/^CONNECTION_TYPE_/, '') || 'Unknown',
            clientAddress: c.network_address,
            tenantId: c.tenant_id
        }))
);
