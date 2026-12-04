const unwrap = (v) => (Array.isArray(v) ? v[0] : v);
const selected = ((context.config && context.config.policies) || []).map((o) => unwrap(o.rawId));
const wanted = new Set(selected.filter(Boolean));

// Limits are either a number or an "unlimited" quantity with no value, which becomes null
const limit = (q) => (q && typeof q.value === "number" ? q.value : null);
const isUnlimited = (q) => !q || String(q["@odata.type"] ?? "").includes("unlimited");

const AUDIENCES = {
    allUsersSpendingPolicy: "All users",
    selectedGroupsSpendingPolicy: "Selected groups",
};
const METHODS = {
    prepaidCredits: "Prepaid credits",
    payAsYouGo: "Pay-as-you-go",
};

result = ((data && data.value) || [])
    .filter((p) => !wanted.size || wanted.has(p.id))
    .map((p) => {
        const type = String(p["@odata.type"] ?? "").split(".").pop();
        const instrument = p.billingInstrument || {};
        const methods = String(p.billingMethods ?? "")
            .split(",")
            .map((m) => m.trim())
            .filter((m) => m && m !== "notSpecified");
        return {
            id: p.id,
            displayName: p.displayName,
            audience: AUDIENCES[type] || type || null,
            status: p.status,
            periodLimit: limit(p.periodLimit),
            periodLimitUnlimited: isUnlimited(p.periodLimit),
            perUserLimit: limit(p.perUserLimit),
            perUserLimitUnlimited: isUnlimited(p.perUserLimit),
            billingMethods: methods.map((m) => METHODS[m] || m),
            billingSubscriptionId: instrument.billingSubscriptionId || null,
            billingResourceGroup: instrument.billingResourceGroup || null,
            billingRegion: instrument.billingRegion || null,
            billingResourceId: instrument.billingResourceId || null,
            billingProvisioningStatus: instrument.provisioningStatus || null,
            createdDateTime: p.createdDateTime || null,
            createdBy: (p.createdBy && p.createdBy.user && p.createdBy.user.displayName) || null,
            lastModifiedDateTime: p.lastModifiedDateTime || null,
            lastModifiedBy: (p.lastModifiedBy && p.lastModifiedBy.user && p.lastModifiedBy.user.displayName) || null,
        };
    });
