// Imports people who used Copilot Credits without a Microsoft 365 Copilot licence, so their
// usage can be named and linked like licensed users'. Usage records are read one completed UTC
// day per request, as in dailyCreditUsage.js, and only carry Microsoft Entra object IDs, so the
// IDs on each page are looked up here, 15 at a time (the most an `in` filter on users takes).
// Licensed users are left to the users import step, which owns them.
const DAY = 86400000;
const CONCURRENCY = 5;
const COPILOT_PLANS = ["a62f8878-de10-42f3-b68f-6149a25ceb97", "3f30311c-6b1e-48a4-ab79-725b469da960"];
const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
const startOfDay = (ms) => Date.parse(dayOf(ms));

const tfStart = Date.parse(context.timeframe.start);
const tfEnd = Date.parse(context.timeframe.end);
const firstDay = startOfDay(tfStart);
const endLimit = Math.min(tfEnd > startOfDay(tfEnd) ? startOfDay(tfEnd) + DAY : tfEnd, startOfDay(Date.now()));
const inRange = (dayMs) => dayMs >= firstDay && dayMs + DAY <= endLimit;

const current = new URL(url.href);
const day = current.searchParams.get("startDate");
const dayMs = Date.parse(day);

const nextLink = data && data["@odata.nextLink"];
if (!inRange(dayMs)) {
    pagingContext = undefined;
} else if (nextLink) {
    pagingContext = nextLink;
} else if (inRange(dayMs + DAY)) {
    current.searchParams.delete("$skiptoken");
    current.searchParams.set("startDate", dayOf(dayMs + DAY));
    current.searchParams.set("endDate", dayOf(dayMs + 2 * DAY));
    pagingContext = current.href;
} else {
    pagingContext = undefined;
}

// A throttled lookup (429) is retried once after a short wait; a failed one is reported, and those
// people are picked up by the next import
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const lookup = async (chunk) => {
    const list = chunk.map((id) => `'${id}'`).join(",");
    const target =
        `https://${url.host}/v1.0/users?$filter=${encodeURIComponent(`id in (${list})`)}` +
        "&$select=id,displayName,userPrincipalName,mail,department,jobTitle,officeLocation,country,accountEnabled,assignedPlans&$top=15";
    for (let attempt = 0; ; attempt++) {
        let resp;
        try {
            resp = await fetch(target, { headers: { Authorization: headers.Authorization, Accept: "application/json" } });
        } catch (err) {
            api.report.warning(`Couldn't look up credit users: ${err && err.message ? err.message : err}`);
            return [];
        }
        if (resp.status === 429 && attempt === 0) {
            await sleep(3000);
            continue;
        }
        const body = await resp.json().catch(() => ({}));
        if (!resp.ok) {
            api.report.warning(
                `Couldn't look up credit users: ${resp.status} ${(body.error && body.error.message) || resp.statusText}`,
            );
            return [];
        }
        return body.value || [];
    }
};

const ids = inRange(dayMs) ? [...new Set(((data && data.value) || []).map((r) => r.userId).filter(Boolean))] : [];
const chunks = [];
for (let i = 0; i < ids.length; i += 15) {
    chunks.push(ids.slice(i, i + 15));
}
const people = [];
for (let i = 0; i < chunks.length; i += CONCURRENCY) {
    (await Promise.all(chunks.slice(i, i + CONCURRENCY).map(lookup))).forEach((r) => people.push(...r));
}

const isLicensed = (u) =>
    (u.assignedPlans || []).some(
        (p) => COPILOT_PLANS.includes(p.servicePlanId) && (p.capabilityStatus === "Enabled" || p.capabilityStatus === "Warning"),
    );

result = people
    .filter((u) => u.userPrincipalName && !isLicensed(u))
    .map((u) => ({
        id: u.id,
        displayName: u.displayName || u.userPrincipalName,
        userPrincipalName: u.userPrincipalName,
        mail: u.mail || null,
        department: u.department || null,
        jobTitle: u.jobTitle || null,
        officeLocation: u.officeLocation || null,
        country: u.country || null,
        accountEnabled: u.accountEnabled,
        copilotLicensed: false,
    }));
