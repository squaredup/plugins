// Funding records cover one UTC calendar month per request, and a month with no usage returns
// 404 rather than an empty list. A 404 on a stream's own request fails the whole tile, so the
// stream's request is the always-available tenant balance, and each month in the timeframe is
// fetched here, with the token the pre-request script added, treating 404 as no usage.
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

// Graph throttles bursts with 429 and Retry-After. A month is retried after the wait Graph asks
// for; a wait longer than the script can afford isn't shortened (it would only be throttled
// again), so that month is given up and reported as missing.
const MAX_WAIT_MS = 10000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const graphGet = async (target) => {
    for (let attempt = 0; ; attempt++) {
        const resp = await fetch(target, { headers: { Authorization: headers.Authorization, Accept: "application/json" } });
        if (resp.status !== 429 || attempt >= 2) {
            return resp;
        }
        const retryAfter = resp.headers && resp.headers.get ? Number(resp.headers.get("Retry-After")) : 0;
        const waitMs = (retryAfter || 2) * 1000;
        if (waitMs > MAX_WAIT_MS) {
            return resp;
        }
        await sleep(waitMs);
    }
};

const fetchMonth = async (month) => {
    let resp;
    try {
        resp = await graphGet(`https://${url.host}/beta/copilot/costManagement/usageReports/fundingUsageRecords?month=${month}`);
    } catch (err) {
        api.report.warning(`Couldn't get funding for ${month}: ${err && err.message ? err.message : err}`);
        return [];
    }
    if (resp.status === 404) {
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
result = rows;
