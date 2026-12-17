// SquaredUp asks for health from every stream whose "matches" fits an object, whichever plugin it came
// from, and other plugins also have objects called Node. "matches" therefore checks sourceName too. It
// can't use an imported property such as nodeNumber, because SquaredUp doesn't load those for health.
const statuses = Object.fromEntries((data || []).map((n) => [n.uuid, n.node_status]));

result = (context.objects || []).map((node) => ({
    id: node.id,
    name: node.name,
    status: statuses[node.rawId] || 'unknown'
}));
