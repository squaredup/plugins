// Rows from a Dataverse Web API response, each tagged with the environment it came from: every
// environment is a separate host, so rows from several environments are otherwise indistinguishable.
// Streams ask for formatted values, which Dataverse returns as "<column>@OData.Community.Display.V1.FormattedValue"
// annotations holding the label of a choice or the name behind a lookup. Each becomes a "<column>_label"
// column, and every other annotation (such as @odata.etag) is dropped. The environment columns are written last,
// so a query column aliased "environment" or "environmentId" can't replace them.
const prop = (p) => (Array.isArray(p) ? p[0] : p);
const environment = context.objects[0] ?? {};
const labelSuffix = "@OData.Community.Display.V1.FormattedValue";

const records = Array.isArray(data?.value)
    ? data.value
    : data?.Detail
      ? [data.Detail]
      : [];

result = records.map((record) => {
    const row = {};
    for (const [key, value] of Object.entries(record)) {
        if (key.endsWith(labelSuffix)) {
            row[`${key.slice(0, -labelSuffix.length)}_label`] = value;
        } else if (!key.includes("@")) {
            row[key] = value;
        }
    }
    row.environment = prop(environment.name);
    row.environmentId = prop(environment.rawId);
    return row;
});
