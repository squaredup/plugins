// dataStreams/scripts/pendingUpdateCounts.js
//
// Counts one page of the organization's updates awaiting install (one row
// per device x package) by severity and age, for the Patch Posture tiles to
// sum. This list returns 500 rows in well under a second, where the pre-patch
// report takes over 30 seconds on a large estate at any page size.
//
// Age is whole days since Automox recorded the update (create_time), bucketed
// as Automox's Outstanding Patch Count does: 15 days or less, 16-30, 31-60,
// 61-89 and 90+. Each page writes one row per severity it contains, so 30,000
// pending updates is about 250 rows, inside the 500 objects a tile can read.
const updates = Array.isArray(data) ? data : [];
const page = context.pagingContext ?? 0;
const now = Date.now();

const SEVERITIES = { critical: "Critical", high: "High", medium: "Medium", low: "Low", no_known_cves: "No Known CVEs" };
const rows = {};

for (const u of updates) {
    const severity = SEVERITIES[String(u.severity).toLowerCase()] || "Unknown";
    const days = Math.floor((now - Date.parse(u.create_time)) / 86400000);
    const age =
        days >= 90 ? "days90Plus" : days >= 61 ? "days61To89" : days >= 31 ? "days31To60" : days >= 16 ? "days16To30" : "days0To15";
    rows[severity] ??= { days0To15: 0, days16To30: 0, days31To60: 0, days61To89: 0, days90Plus: 0, updates: 0 };
    rows[severity][age] += 1;
    rows[severity].updates += 1;
}

result = Object.entries(rows).map(([severity, counts]) => ({
    countId: `updates:${severity}:${page}`,
    countName: `${severity} updates (page ${page + 1})`,
    severity,
    ...counts
}));
