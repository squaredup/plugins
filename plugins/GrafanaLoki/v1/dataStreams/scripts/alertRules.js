// Loki nests rules under groups; flatten to one row per alerting rule.
const stateRank = { firing: 2, pending: 1, inactive: 0 };
const toSeconds = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
};

const rows = [];
for (const group of data?.data?.groups || []) {
    for (const rule of group.rules || []) {
        if (rule.type && rule.type !== 'alerting') continue;
        const alerts = Array.isArray(rule.alerts) ? rule.alerts : [];
        const activeAts = alerts.map((a) => a.activeAt).filter(Boolean).sort();
        const labels = rule.labels || {};
        const annotations = rule.annotations || {};
        rows.push({
            rule: rule.name,
            group: group.name,
            namespace: group.file ?? null,
            state: rule.state ?? 'unknown',
            stateRank: stateRank[rule.state] ?? -1,
            health: rule.health ?? 'unknown',
            severity: labels.severity ?? null,
            summary: annotations.summary ?? annotations.description ?? null,
            activeAlerts: alerts.length,
            firingAlerts: alerts.filter((a) => a.state === 'firing').length,
            activeSince: activeAts.length ? activeAts[0] : null,
            forDuration: toSeconds(rule.duration),
            lastEvaluation: rule.lastEvaluation ?? null,
            lastError: rule.lastError || null,
            query: rule.query ?? null
        });
    }
}
result = rows;
