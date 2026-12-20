// /client-health nests twice: each scoreDetail entry is one client type (ALL, WIRED, WIRELESS)
// and its scoreList splits that type's clients by health (POOR, FAIR, GOOD, IDLE, NODATA).
// A scoreValue of -1 means "not applicable", so it becomes null rather than a 0% score.
const typeLabels = { ALL: "All", WIRED: "Wired", WIRELESS: "Wireless" };
const details = (data?.response ?? []).flatMap((r) => r?.scoreDetail ?? []);

const rows = details.map((d) => {
    const counts = {};
    for (const s of d?.scoreList ?? []) {
        counts[String(s?.scoreCategory?.value ?? "").toUpperCase()] = s?.clientCount ?? null;
    }
    const type = String(d?.scoreCategory?.value ?? "");
    return {
        clientType: typeLabels[type.toUpperCase()] ?? type,
        healthScore: typeof d?.scoreValue === "number" && d.scoreValue >= 0 ? d.scoreValue : null,
        clientCount: d?.clientCount ?? null,
        goodCount: counts.GOOD ?? null,
        fairCount: counts.FAIR ?? null,
        poorCount: counts.POOR ?? null,
        idleCount: counts.IDLE ?? null,
        noDataCount: counts.NODATA ?? null
    };
});

// The ALL row comes without its own split by health, so fill it from the wired and wireless rows.
const all = rows.find((r) => r.clientType === "All");
const parts = rows.filter((r) => r !== all);
if (all && parts.length) {
    for (const key of ["goodCount", "fairCount", "poorCount", "idleCount", "noDataCount"]) {
        if (all[key] === null && parts.every((p) => typeof p[key] === "number")) {
            all[key] = parts.reduce((sum, p) => sum + p[key], 0);
        }
    }
}
result = rows;
