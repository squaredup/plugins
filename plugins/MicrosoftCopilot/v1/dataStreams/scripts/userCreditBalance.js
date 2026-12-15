// One row per service with a credit balance for the user, plus a row for each service that
// couldn't be evaluated, so a partial result is visible rather than silently missing
const limit = (q) => (q && typeof q.value === "number" ? q.value : null);
const label = (id) =>
    String(id ?? "")
        .replace(/([a-z])([A-Z])/g, "$1 $2")
        .replace(/^./, (c) => c.toUpperCase());

const REASONS = {
    allowed: "Allowed",
    notEntitled: "Not entitled",
    limitExhausted: "Limit reached",
    upstreamFailure: "Not evaluated",
    noApplicablePolicy: "No policy",
};

const balances = ((data && data.serviceBalances) || []).map((b) => ({
    serviceId: b.serviceId,
    service: label(b.serviceId),
    spendingPolicyId: b.spendingPolicyId || null,
    access: REASONS[b.accessDecisionReason] || b.accessDecisionReason || null,
    isConsumptionAllowed: b.isConsumptionAllowed === true,
    consumed: Number(b.consumedQuantity) || 0,
    remaining: limit(b.remainingQuantity),
    perUserLimit: limit(b.configuredPerUserLimit),
    periodLimit: limit(b.configuredPeriodLimit),
    effectiveCapacity: limit(b.effectiveCapacityQuantity),
    lastUpdated: (b.dataStatus && b.dataStatus.lastModifiedDateTime) || null,
}));

const unevaluated = ((data && data.unevaluatedServices) || []).map((s) => ({
    serviceId: s.serviceId,
    service: label(s.serviceId),
    access: REASONS[s.reason] || s.reason || null,
    isConsumptionAllowed: null,
}));

result = [...balances, ...unevaluated];
