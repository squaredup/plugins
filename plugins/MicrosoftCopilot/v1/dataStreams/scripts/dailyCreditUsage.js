// Shared by the service, user and group credit usage streams. Each Graph usage report request
// covers exactly one completed UTC day, so the stream asks for the first day of the timeframe,
// follows that day's @odata.nextLink pages, then hands the next day's URL back as the paging
// context until it reaches the end of the timeframe or today, whichever is earlier.
const DAY = 86400000;
const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
const startOfDay = (ms) => Date.parse(dayOf(ms));
const unwrap = (v) => (Array.isArray(v) ? v[0] : v);
const label = (id) =>
    String(id ?? "")
        .replace(/([a-z])([A-Z])/g, "$1 $2")
        .replace(/^./, (c) => c.toUpperCase());

const tfStart = Date.parse(context.timeframe.start);
const tfEnd = Date.parse(context.timeframe.end);
const firstDay = startOfDay(tfStart);
// A day is only reported once it has ended, and never past the end of the timeframe
const endLimit = Math.min(tfEnd > startOfDay(tfEnd) ? startOfDay(tfEnd) + DAY : tfEnd, startOfDay(Date.now()));
const inRange = (dayMs) => dayMs >= firstDay && dayMs + DAY <= endLimit;

const current = new URL(url.href);
const day = current.searchParams.get("startDate");
const dayMs = Date.parse(day);

// When the timeframe has no completed day yet (this month, on the 1st), the first request
// asks for yesterday instead so it stays valid, and nothing from it is returned.
if (!inRange(dayMs)) {
    result = [];
    pagingContext = undefined;
} else {
    const nextLink = data && data["@odata.nextLink"];
    const nextDay = dayMs + DAY;
    if (nextLink) {
        pagingContext = nextLink;
    } else if (inRange(nextDay)) {
        current.searchParams.delete("$skiptoken");
        current.searchParams.set("startDate", dayOf(nextDay));
        current.searchParams.set("endDate", dayOf(nextDay + DAY));
        pagingContext = current.href;
    } else {
        pagingContext = undefined;
    }

    // Several selected users are filtered here; a single one is filtered by the API
    const selected = (context.config && context.config.users) || [];
    const userIds = new Set(selected.map((o) => String(unwrap(o.entraObjectId) ?? "").toLowerCase()).filter(Boolean));

    result = ((data && data.value) || [])
        .filter((r) => !r.userId || userIds.size < 2 || userIds.has(String(r.userId).toLowerCase()))
        .map((r) => ({
            date: `${day}T00:00:00Z`,
            ...(r.serviceId !== undefined && { serviceId: r.serviceId, service: label(r.serviceId) }),
            ...(r.userId !== undefined && { userId: r.userId }),
            ...(r.groupId !== undefined && { groupId: r.groupId }),
            credits: Number(r.consumedQuantity) || 0,
            ...(r.sessionCount !== undefined && { sessions: Number(r.sessionCount) || 0 }),
        }));
}
