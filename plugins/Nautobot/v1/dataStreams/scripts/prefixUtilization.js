// GraphQL reports filter errors as HTTP 200 with an `errors` array, which errorHandling never sees, so throw to surface them.
if (data && Array.isArray(data.errors) && data.errors.length) {
    throw new Error(data.errors.map((e) => e.message).join("; "));
}

const ds = (context.dataSources && context.dataSources[0]) || {};
const base = typeof ds.baseUrl === "string" ? ds.baseUrl.replace(/[/]+$/, "") : "";
const titleCase = (s) => (typeof s === "string" ? s.charAt(0) + s.slice(1).toLowerCase() : null);

result = ((data && data.data && data.data.prefixes) || []).map((p) => {
    const bits = p.ip_version === 6 ? 128 : 32;
    const size = Math.pow(2, bits - p.prefix_length);
    let used;
    let capacity = size;
    // Matches Nautobot's Prefix.get_utilization(): a container counts the space of its child prefixes, anything else
    // counts its IP addresses, and an IPv4 network (not a pool) larger than /31 loses its network and broadcast addresses.
    if (p.type === "CONTAINER") {
        used = (p.children || []).reduce((sum, c) => sum + Math.pow(2, bits - c.prefix_length), 0);
    } else {
        used = (p.ip_addresses || []).length;
        if (p.ip_version === 4 && p.prefix_length < 31 && p.type !== "POOL") {
            capacity = size - 2;
        }
    }
    return {
        id: p.id,
        name: p.name,
        prefix: p.prefix,
        typeLabel: titleCase(p.type),
        namespace: p.namespace,
        status: p.status,
        role: p.role,
        locations: (p.locations || []).map((l) => l.name),
        size,
        used,
        available: Math.max(capacity - used, 0),
        utilization: capacity > 0 ? Math.min((used / capacity) * 100, 100) : null,
        nautobotUrl: typeof p.url === "string" ? base + p.url.replace(/^[/]api[/]/, "/") : null,
        tagNames: (p.tags || []).map((t) => t.name),
    };
});
