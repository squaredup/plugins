// Active Directory wraps the list of nodes in its own settings, while LDAP returns just the list.
const states = Array.isArray(data) ? data : data?.ldap_connection_states || [];

result = states.map((s) => ({
    nodeId: s.node_id,
    health: s.health,
    server: (s.servers || []).map((server) => server.bind_uri).join(', '),
    domain: s.bind_domain || null
}));
