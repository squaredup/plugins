// Counts job runs in the timeframe, grouped by the fields chosen in the tile. Busy instances run thousands of jobs a day,
// more than a paged list can read in a tile's time limit, so the query selects only the grouped fields and this script
// returns one row per distinct combination.
if (data && Array.isArray(data.errors) && data.errors.length) {
    throw new Error(data.errors.map((e) => e.message).join("; "));
}

const config = (context && context.config) || {};
const dims = [].concat(config.groupBy || [])
    .map((v) => (v && typeof v === "object" ? v.value : v))
    .filter(Boolean);

// GraphQL dates carry microseconds and an offset (2026-12-16T19:58:41.220045+00:00); buckets are built in UTC
const toDate = (t) => (typeof t === "string" ? new Date(t) : null);
const hourOf = (t) => {
    const d = toDate(t);
    return d && !isNaN(d) ? d.toISOString().slice(0, 13) + ":00:00Z" : null;
};
const dayOf = (t) => {
    const d = toDate(t);
    return d && !isNaN(d) ? d.toISOString().slice(0, 10) + "T12:00:00Z" : null;
};

const extractors = {
    status: (j) => ({ status: j.status || null }),
    job: (j) => ({ name: j.name || null }),
    hour: (j) => ({ date_created: hourOf(j.date_created) }),
    day: (j) => ({ date_created: dayOf(j.date_created) }),
};

const used = dims.filter((d) => extractors[d]);
const list = (data && data.data && data.data.job_results) || [];
const groups = new Map();
list.forEach((job) => {
    const row = {};
    used.forEach((d) => Object.assign(row, extractors[d](job)));
    const key = JSON.stringify(row);
    const existing = groups.get(key);
    if (existing) {
        existing.count += 1;
    } else {
        groups.set(key, Object.assign(row, { count: 1 }));
    }
});

result = groups.size || used.length ? Array.from(groups.values()) : [{ count: 0 }];
