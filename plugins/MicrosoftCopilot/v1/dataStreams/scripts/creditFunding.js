// Funding is one month per request, and a month with no usage returns 404, which would fail
// the tile, so the months are fetched here and 404 means no usage.
const CONCURRENCY = 4;
const LABELS = {
    prepaid: "Prepaid",
    payAsYouGo: "Pay-as-you-go",
    overage: "Overage",
    nonBillable: "Non-billable",
};

const start = new Date(context.timeframe.start);
const lastMs = Math.min(Date.parse(context.timeframe.end), Date.now());
const months = [];
for (let m = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1); m < lastMs; ) {
    const d = new Date(m);
    months.push(d.toISOString().slice(0, 7));
    m = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
}

// On a 429, stop and fail with Graph's Retry-After so the platform retries the tile
let throttledFor;

const fetchMonth = async (month) => {
    if (throttledFor !== undefined) {
        return [];
    }
    let resp;
    try {
        resp = await fetch(`https://${url.host}/beta/copilot/costManagement/usageReports/fundingUsageRecords?month=${month}`, {
            headers: { Authorization: headers.Authorization, Accept: "application/json" },
        });
    } catch (err) {
        api.report.warning(`Couldn't get funding for ${month}: ${err && err.message ? err.message : err}`);
        return [];
    }
    if (resp.status === 404) {
        return [];
    }
    if (resp.status === 429) {
        const retryAfter = Number(resp.headers.get("Retry-After")) || 30;
        throttledFor = Math.max(throttledFor || 0, retryAfter);
        return [];
    }
    const body = await resp.json().catch(() => ({}));
    if (!resp.ok) {
        api.report.warning(
            `Couldn't get funding for ${month}: ${resp.status} ${(body.error && body.error.message) || resp.statusText}`,
        );
        return [];
    }
    return (body.value || []).map((r) => ({
        month: `${month}-01T00:00:00Z`,
        fundingClass: r.fundingClass,
        funding: LABELS[r.fundingClass] || r.fundingClass,
        credits: Number(r.consumedQuantity) || 0,
        lastUpdated: (r.dataStatus && r.dataStatus.latestSourceDateTime) || null,
    }));
};

const rows = [];
for (let i = 0; i < months.length; i += CONCURRENCY) {
    const batch = await Promise.all(months.slice(i, i + CONCURRENCY).map(fetchMonth));
    batch.forEach((r) => rows.push(...r));
}
if (throttledFor !== undefined) {
    api.report.error(
        "Microsoft Graph is throttling Copilot Credit requests. The tile will try again shortly.",
        JSON.stringify({ retryAfter: throttledFor }),
    );
}
result = rows;
