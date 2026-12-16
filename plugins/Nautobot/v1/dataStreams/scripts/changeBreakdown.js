// Counts object changes in the timeframe, grouped by the fields chosen in the tile. A busy Nautobot logs tens of thousands
// of changes a day, more than a paged list can read in a tile's time limit, so the query selects only the grouped fields
// and this script returns one row per distinct combination.
if (data && Array.isArray(data.errors) && data.errors.length) {
    throw new Error(data.errors.map((e) => e.message).join("; "));
}

const config = (context && context.config) || {};
const dims = [].concat(config.groupBy || [])
    .map((v) => (v && typeof v === "object" ? v.value : v))
    .filter(Boolean);

const hourOf = (t) => (typeof t === "string" && t.length >= 13 ? t.slice(0, 13) + ":00:00Z" : null);
const dayOf = (t) => (typeof t === "string" && t.length >= 10 ? t.slice(0, 10) + "T12:00:00Z" : null);
// The same labels Nautobot shows, and the change list returns
const ACTIONS = { create: "Created", update: "Updated", delete: "Deleted" };

const extractors = {
    action: (c) => ({ action: ACTIONS[String(c.action).toLowerCase()] || c.action || null }),
    user: (c) => ({ user_name: c.user_name || null }),
    objectType: (c) => ({
        changed_object_type: c.changed_object_type ? `${c.changed_object_type.app_label}.${c.changed_object_type.model}` : null,
    }),
    hour: (c) => ({ time: hourOf(c.time) }),
    day: (c) => ({ time: dayOf(c.time) }),
};

const used = dims.filter((d) => extractors[d]);
const list = (data && data.data && data.data.object_changes) || [];
const groups = new Map();
list.forEach((change) => {
    const row = {};
    used.forEach((d) => Object.assign(row, extractors[d](change)));
    const key = JSON.stringify(row);
    const existing = groups.get(key);
    if (existing) {
        existing.count += 1;
    } else {
        groups.set(key, Object.assign(row, { count: 1 }));
    }
});

result = groups.size || used.length ? Array.from(groups.values()) : [{ count: 0 }];
