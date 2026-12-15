// One Cost Management row per subscription (grouped with its name) or per subscription x resource
// group, depending on the import step's level. Cost Management takes at most two groupings, so the
// two levels are separate queries. armId is the lowercased Azure resource ID, the same value the
// Azure plugin uses as its sourceId, so a correlation rule can merge the two plugins' objects.
// Cost Management already returns resource group names in lowercase.
const props = (data && data.properties) || {};
const names = (props.columns || []).map((c) => c.name);
const iSub = names.indexOf("SubscriptionId");
const iSubName = names.indexOf("SubscriptionName");
const iRg = names.indexOf("ResourceGroupName");
const level = "{{level}}";

const objects = new Map();
for (const r of props.rows || []) {
    const subscriptionId = String(r[iSub] ?? "").trim().toLowerCase();
    if (!subscriptionId) {
        continue;
    }
    const subscriptionArmId = `/subscriptions/${subscriptionId}`;
    if (level === "Subscription") {
        objects.set(subscriptionId, {
            key: subscriptionId,
            name: String(r[iSubName] ?? "").trim() || subscriptionId,
            armId: subscriptionArmId,
            subscriptionId,
        });
        continue;
    }
    // Costs not tied to a resource group (reservations, Marketplace) only count for the subscription.
    // They come back blank, or as a placeholder such as "Not applicable". Resource group names can't
    // contain spaces, so a value with one is never a real group.
    const rg = String(r[iRg] ?? "").trim().toLowerCase();
    if (rg && !rg.includes(" ")) {
        objects.set(`${subscriptionId}/${rg}`, {
            key: `${subscriptionId}/${rg}`,
            name: rg,
            armId: `${subscriptionArmId}/resourcegroups/${rg}`,
            subscriptionId,
        });
    }
}

result = [...objects.values()];
