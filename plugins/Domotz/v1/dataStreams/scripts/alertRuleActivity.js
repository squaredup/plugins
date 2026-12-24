// The rule list says nothing about use, so it is matched to the alerts from the last 365 days.
const DAY = 24 * 60 * 60 * 1000;
const BATCH = 4;
const now = Date.now();

const read = async (path, args) => {
    const request = new URL(path, url);
    request.search = new URLSearchParams(args || {}).toString();
    const response = await fetch(request.href, { headers });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
};
const readAlerts = (args) =>
    read("alert", { from: new Date(now - 365 * DAY).toISOString(), to: new Date(now).toISOString(), ...args });
const inBatches = async (items, task) => {
    const results = [];
    for (let i = 0; i < items.length; i += BATCH) {
        results.push(...(await Promise.all(items.slice(i, i + BATCH).map(task))));
    }
    return results;
};

const rules = data || [];
const activity = {};
const total = (await readAlerts({ page_size: 1 })).total_count || 0;
const pages = Math.ceil(total / 100);
if (pages <= rules.length) {
    // Reading every alert takes fewer requests than asking about each rule.
    for (const body of await inBatches([...Array(pages).keys()], (page) => readAlerts({ page_size: 100, page_number: page }))) {
        for (const alert of body.alerts || []) {
            const rule = (activity[alert.alert_rule_id] ??= { count: 0, last: null });
            rule.count += 1;
            if (!rule.last || alert.triggered_at > rule.last) rule.last = alert.triggered_at;
        }
    }
} else {
    await inBatches(rules, async (rule) => {
        const body = await readAlerts({ page_size: 1, alert_rule_id: rule.id });
        activity[rule.id] = { count: body.total_count || 0, last: body.alerts?.[0]?.triggered_at };
    });
}

// Whether a silent rule is applied to anything separates a quiet rule from an unused one.
const details = {};
await inBatches(
    rules.filter((rule) => !activity[rule.id]?.count),
    async (rule) => {
        details[rule.id] = await read(`alert-rule/${rule.id}`);
    },
);

result = rules.map((r) => ({
    id: String(r.id),
    name: r.name ?? null,
    severity: r.severity ?? null,
    status: { ENABLED: "Enabled", DISABLED: "Disabled" }[r.status] || r.status,
    alerts: activity[r.id]?.count || 0,
    lastTriggered: activity[r.id]?.last,
    silentRuleAppliedTo: details[r.id]?.applied_count,
    createdAt: r.creation_time ?? null,
}));
