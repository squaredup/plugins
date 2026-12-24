// The device list has no alert history, so each device is matched to its collector's alerts from the last 365 days.
const DAY = 24 * 60 * 60 * 1000;
const PAGE = 100;
const MAX_PAGES = 10;
const now = Date.now();
const collector = context.objects?.[0];
const collectorId = String([].concat(collector?.rawId ?? "")[0]);

const readPage = async (status, page) => {
    const request = new URL("../../alert", url);
    request.search = new URLSearchParams({
        from: new Date(now - 365 * DAY).toISOString(),
        to: new Date(now).toISOString(),
        collector_id: collectorId,
        status,
        page_size: PAGE,
        page_number: page,
    }).toString();
    const response = await fetch(request.href, { headers });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
};

const readAlerts = async (status) => {
    const first = await readPage(status, 0);
    const alerts = [...(first.alerts || [])];
    const pages = Math.ceil((first.total_count || 0) / PAGE);
    if (pages > MAX_PAGES) {
        api.report.warning(
            `${collector?.name} has ${first.total_count} ${status.toLowerCase()} alerts. Only the latest ${MAX_PAGES * PAGE} are counted.`,
        );
    }
    for (let page = 1; page < Math.min(pages, MAX_PAGES); page += 2) {
        const batch = [page, page + 1].filter((p) => p < Math.min(pages, MAX_PAGES));
        for (const body of await Promise.all(batch.map((p) => readPage(status, p)))) {
            alerts.push(...(body.alerts || []));
        }
    }
    return alerts;
};

const loginProblem = (d) => {
    if (d.authentication_status === "WRONG_CREDENTIALS") return "Wrong credentials";
    if (d.snmp_status === "NOT_AUTHENTICATED") return "SNMP not authenticated";
    return null;
};

// An alert can clear between the two reads. Resolved is read last, so it wins and the alert counts once.
const alerts = new Map();
for (const status of ["Open", "Resolved"]) {
    for (const alert of await readAlerts(status)) alerts.set(alert.id, { ...alert, open: status === "Open" });
}

// Some alerts have no device, such as the collector going offline.
let collectorOpenAlerts = 0;
const byDevice = {};
for (const alert of alerts.values()) {
    const stats = (byDevice[alert.device_id] ??= { open: 0, month: 0, year: 0, last: null });
    stats.year += 1;
    if (alert.open) {
        stats.open += 1;
        collectorOpenAlerts += 1;
    }
    if (Date.parse(alert.triggered_at) >= now - 30 * DAY) stats.month += 1;
    if (!stats.last || alert.triggered_at > stats.last) stats.last = alert.triggered_at;
}

result = [].concat(data || []).map((d) => ({
    id: String(d.id),
    name: d.display_name ?? null,
    status: d.status ?? null,
    lastStatusChange: d.last_status_change ?? null,
    type: d.type?.label ?? null,
    importance: d.importance ? _.capitalize(d.importance) : null,
    loginProblem: loginProblem(d),
    openAlerts: byDevice[d.id]?.open || 0,
    alertsLast30Days: byDevice[d.id]?.month || 0,
    alertsLast365Days: byDevice[d.id]?.year || 0,
    lastAlert: byDevice[d.id]?.last,
    collectorOpenAlerts,
    collectorId,
    collectorName: collector?.name ?? null,
}));
