// NetBox returns install_date and termination_date as date-only strings (YYYY-MM-DD), which parse as UTC midnight.
// Table date renderers format in the viewer's local time, so west of UTC they showed the previous day.
// Anchoring at 12:00 UTC keeps the calendar day for every offset from UTC-11 to UTC+11.
// This can't be a valueExpression on those columns: a column's own expression reads its own value as undefined.
const anchorDate = (value) =>
    typeof value === "string" && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value) ? value + "T12:00:00Z" : value;

result = ((data && data.results) || []).map((row) =>
    Object.assign({}, row, {
        install_date: anchorDate(row.install_date),
        termination_date: anchorDate(row.termination_date),
    }),
);
