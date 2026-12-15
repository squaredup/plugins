// There's no call for allocations across environments, so each environment in scope is
// fetched here. Environments that can't hold allocations return 404 and are left out.
const prop = (v) => (Array.isArray(v) ? v[0] : v);
const LABELS = { MCSMessages: "Copilot Credits" };
const CONCURRENCY = 5;

const environments = (context.objects || [])
    .map((o) => ({ id: prop(o.rawId), name: prop(o.name) }))
    .filter((e) => e.id);

// On a 429, stop and fail with the API's Retry-After so the platform retries the tile
let throttledFor;

const fetchAllocations = async (env) => {
    if (throttledFor !== undefined) {
        return [];
    }
    let resp;
    try {
        resp = await fetch(
            `https://${url.host}/licensing/environments/${encodeURIComponent(env.id)}/allocations?api-version=2024-10-01`,
            { headers: { Authorization: headers.Authorization, Accept: "application/json" } },
        );
    } catch (err) {
        // A network failure for one environment shouldn't lose the others' rows
        api.report.warning(`Couldn't get allocations for ${env.name}: ${err && err.message ? err.message : err}`);
        return [];
    }
    if (resp.status === 404) {
        return [];
    }
    if (resp.status === 429) {
        throttledFor = Math.max(throttledFor || 0, Number(resp.headers.get("Retry-After")) || 30);
        return [];
    }
    const body = await resp.json().catch(() => ({}));
    if (!resp.ok) {
        api.report.warning(
            `Couldn't get allocations for ${env.name}: ${resp.status} ${(body.error && body.error.message) || resp.statusText}`,
        );
        return [];
    }
    return (body.currencyAllocations || []).map((a) => ({
        environmentName: env.name,
        environmentId: body.environmentId || env.id,
        currency: LABELS[a.currencyType] || a.currencyType,
        allocated: a.allocated,
        currencyType: a.currencyType,
    }));
};

const rows = [];
for (let i = 0; i < environments.length; i += CONCURRENCY) {
    const batch = await Promise.all(environments.slice(i, i + CONCURRENCY).map(fetchAllocations));
    batch.forEach((r) => rows.push(...r));
}
if (throttledFor !== undefined) {
    api.report.error(
        "The Power Platform API is throttling requests for credit allocations. The tile will try again shortly.",
        JSON.stringify({ retryAfter: throttledFor }),
    );
}
result = rows;
