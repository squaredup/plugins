// Shared by the GraphQL list streams. Each query returns a single list, e.g. { data: { devices: [ ... ] } }.
// GraphQL reports filter errors as HTTP 200 with an `errors` array, which errorHandling never sees, so throw to surface them.
if (data && Array.isArray(data.errors) && data.errors.length) {
    throw new Error(data.errors.map((e) => e.message).join("; "));
}

// GraphQL `url` is relative to the API (/api/dcim/devices/<id>/). Stream templates can't read the data source's
// address, but scripts can, so the browser link is built here.
const ds = (context.dataSources && context.dataSources[0]) || {};
const base = typeof ds.baseUrl === "string" ? ds.baseUrl.replace(/[/]+$/, "") : "";

// A list of single-field objects (tags { name }, ip_addresses { address }) becomes a plain list, so it can be a
// list column. Without this, expandInnerObjects splits it into numbered columns (tags.0.name, tags.1.name, ...).
const isSingleField = (v) => v !== null && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length === 1;
const collapse = (list) =>
    list.every(isSingleField) ? list.map((v) => v[Object.keys(v)[0]]).filter((v) => v !== null && v !== "") : list;

// Date-only fields (install_date, date_allocated, end_of_support_date) arrive as YYYY-MM-DD, which parses as UTC
// midnight. Table date renderers format in the viewer's local time, so west of UTC they showed the previous day.
// Anchoring at 12:00 UTC keeps the calendar day for every offset from UTC-11 to UTC+11.
const isDateKey = (key) => /(^|_)date(_|$)/.test(key);
const anchorDates = (obj) => {
    if (obj === null || typeof obj !== "object" || Array.isArray(obj)) {
        return obj;
    }
    Object.keys(obj).forEach((key) => {
        const value = obj[key];
        if (isDateKey(key) && typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
            obj[key] = value + "T12:00:00Z";
        } else if (value !== null && typeof value === "object" && !Array.isArray(value)) {
            anchorDates(value);
        }
    });
    return obj;
};

const root = (data && data.data) || {};
const list = root[Object.keys(root)[0]] || [];

result = list.map((row) => {
    anchorDates(row);
    const out = {};
    Object.keys(row).forEach((key) => {
        const value = row[key];
        if (key === "url") {
            out.nautobotUrl = typeof value === "string" ? base + value.replace(/^[/]api[/]/, "/") : null;
        } else if (key === "tags") {
            // `tags` is reserved on imported objects, so the list is published as tagNames
            out.tagNames = Array.isArray(value) ? collapse(value) : [];
        } else {
            out[key] = Array.isArray(value) ? collapse(value) : value;
        }
    });
    return out;
});
