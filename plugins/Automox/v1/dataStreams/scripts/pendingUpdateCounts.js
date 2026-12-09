// dataStreams/scripts/pendingUpdateCounts.js
//
// Counts one page of the organization's updates awaiting install (one row
// per device x package) by severity, for the Patch Posture severity tiles to
// sum. This list returns 500 rows in well under a second, where the pre-patch
// report takes over 30 seconds on a large estate at any page size.
//
// Each page writes one row with a column per severity, so even 100,000
// pending updates is 200 rows, inside the 500 objects a tile can read.
const updates = Array.isArray(data) ? data : [];
const page = context.pagingContext ?? 0;

const COLUMNS = { critical: "critical", high: "high", medium: "medium", low: "low", no_known_cves: "noKnownCves" };
const row = { critical: 0, high: 0, medium: 0, low: 0, noKnownCves: 0, otherSeverity: 0 };

for (const u of updates) {
    row[COLUMNS[String(u.severity).toLowerCase()] || "otherSeverity"] += 1;
}

result =
    updates.length === 0 ? [] : [{ countId: `updates:${page}`, countName: `Pending updates page ${page + 1}`, ...row }];
