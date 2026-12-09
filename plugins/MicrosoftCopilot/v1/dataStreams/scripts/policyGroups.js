// The first request lists the spending policies. Each group-scoped policy's groups are a
// separate request, so the policies still to read are queued in the paging context's URL
// fragment (never sent; preRequest.js removes it) and requested one page at a time.
// Policies that apply to all users have no groups and are skipped.
const unwrap = (v) => (Array.isArray(v) ? v[0] : v);
const enqueue = (queue) =>
    queue.length ? `${queue[0].u}#${encodeURIComponent(JSON.stringify(queue))}` : undefined;

const incoming = context.pagingContext ? new URL(context.pagingContext) : null;
const queue = incoming && incoming.hash ? JSON.parse(decodeURIComponent(incoming.hash.slice(1))) : [];
const item = queue.shift();
const nextLink = data && data["@odata.nextLink"];

if (!item || item.list) {
    // A page of spending policies
    const selected = ((context.config && context.config.policies) || []).map((o) => unwrap(o.rawId));
    const wanted = new Set(selected.filter(Boolean));
    const base = `https://${url.host}/beta/copilot/costManagement/spendingPolicies`;
    const children = ((data && data.value) || [])
        .filter((p) => String(p["@odata.type"] ?? "").endsWith("selectedGroupsSpendingPolicy"))
        .filter((p) => !wanted.size || wanted.has(p.id))
        .map((p) => ({
            u: `${base}/${encodeURIComponent(p.id)}/microsoft.graph.selectedGroupsSpendingPolicy/assignedGroups`,
            id: p.id,
            name: p.displayName,
        }));
    pagingContext = enqueue([...children, ...(nextLink ? [{ u: nextLink, list: true }] : []), ...queue]);
    result = [];
} else {
    pagingContext = enqueue([...(nextLink ? [{ ...item, u: nextLink }] : []), ...queue]);
    result = ((data && data.value) || []).map((g) => ({
        policyId: item.id,
        policyName: item.name,
        groupId: g.id,
        groupName: g.displayName || g.id,
        mail: g.mail || null,
    }));
}
