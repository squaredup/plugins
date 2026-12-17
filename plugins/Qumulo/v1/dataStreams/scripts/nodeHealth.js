// SquaredUp asks for health from every stream whose "matches" fits an object, whichever plugin it came
// from. Other plugins also have objects called Node, so "matches" requires nodeNumber as well.
const statuses = Object.fromEntries((data || []).map((n) => [n.uuid, n.node_status]));

result = (context.objects || []).map((node) => ({
    id: node.id,
    name: node.name,
    status: statuses[node.rawId] || 'unknown'
}));
