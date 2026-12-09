// SummarizeMetricsData returns one MetricData object per metric stream, each holding an
// array of aggregated datapoints. Flatten that into one row per datapoint and add the
// region, which the response does not carry: the scoped object's region, or else the
// region in the request path, where "home" means the data source's home region. Object Storage names its resource id
// dimension "resourceID" and most other namespaces use "resourceId"; the display name
// dimension also varies by namespace, so take the first one present. Some namespaces
// send no display name at all, and a query that aggregates streams with grouping()
// returns no dimensions, so a series for the scoped object falls back to that object's
// id and name. OCI may upper-case OCIDs, so compare case-insensitively, and report the
// scoped object's own id so the Resource column links to it. A series that belongs to
// no resource, e.g. from groupBy(availabilityDomain) on a region, is named by its
// dimension values, or by the metric when grouping() left none.
//
// One resource can still return several streams, e.g. a bucket with standard and archive
// tiers, or function responses grouped by responseType. "series" names each one by
// adding the dimension values that differ between that resource's streams, so charts
// can tell them apart. Per-object rows keep the remaining dimensions; tenancy-wide rows
// (scoped to a Region) leave them out, because one series per resource for hundreds of
// resources would otherwise exceed SquaredUp's response size. Monitoring Query rows keep
// them too: a written query picks its own grouping, and grouped series are few.

const first = (value) => [].concat(value ?? [])[0];

const scope = context.objects?.[0];
const pathRegion = String(context.config?.endpointPath ?? "").split("/")[1] || null;
const homeRegion = ((r) => (r && r.value) || r)(first(context.dataSources?.[0]?.homeRegion)) ?? null;
const region =
    first(scope?.region) ?? first(scope?.rawId) ?? (pathRegion === "home" ? homeRegion : pathRegion);
const scopeId = first(scope?.rawId) ?? null;
const scopeName = first(scope?.name);

const NAME_DIMENSIONS = [
    "resourceDisplayName",
    "resourceName",
    "displayName",
    "loadBalancerName",
    "resourceNameDisplay",
    "bucketName"
];
const COLUMN_DIMENSIONS = ["resourceId", "resourceID", "region", ...NAME_DIMENSIONS];

const streams = (Array.isArray(data) ? data : []).map((series) => {
    const all = series.dimensions || {};
    // A grouped query has no resourceId; a per-object stream then belongs to the scoped object.
    const seriesId = all.resourceId || all.resourceID || (scope?.region ? scopeId : null);
    const isScoped =
        Boolean(seriesId && scopeId) && String(seriesId).toLowerCase() === String(scopeId).toLowerCase();
    const resourceId = isScoped ? scopeId : seriesId;
    const nameKey = NAME_DIMENSIONS.find((key) => all[key]);
    const dimensions = Object.fromEntries(
        Object.entries(all).filter(([key]) => !COLUMN_DIMENSIONS.includes(key))
    );
    const dimensionLabel = Object.values(dimensions)
        .filter((v) => v != null && v !== "")
        .join(" / ");
    const resourceName =
        (nameKey && all[nameKey]) ||
        (isScoped && scopeName) ||
        resourceId ||
        dimensionLabel ||
        series.name;
    // Named by its dimensions already, so the series label adds nothing more.
    const namedByDimensions = !nameKey && !isScoped && !resourceId;
    return { series, resourceId, resourceName, dimensions, namedByDimensions };
});

// Dimension keys whose values differ between streams of the same resource. A Map, so a
// custom metric's resourceId such as "constructor" can't collide with inherited keys.
const byResource = new Map();
for (const s of streams) {
    const key = String(s.resourceId);
    byResource.set(key, [...(byResource.get(key) || []), s.dimensions]);
}
const varying = new Map();
for (const [key, list] of byResource) {
    const keys = [...new Set(list.flatMap((d) => Object.keys(d)))];
    varying.set(key, list.length > 1 ? keys.filter((k) => new Set(list.map((d) => d[k])).size > 1) : []);
}
const keepDimensions = Boolean(scope?.region) || context.config?.query != null;

result = streams.flatMap(({ series, resourceId, resourceName, dimensions, namedByDimensions }) => {
    const parts = namedByDimensions
        ? []
        : varying.get(String(resourceId)).map((k) => dimensions[k]).filter((v) => v != null && v !== "");
    const label = parts.length ? `${resourceName} (${parts.join(" / ")})` : resourceName;

    return (series.aggregatedDatapoints || []).map((point) => ({
        timestamp: point.timestamp,
        value: point.value,
        metric: series.name,
        namespace: series.namespace,
        unit: series.metadata?.unit ?? null,
        resourceId,
        resourceName,
        series: label,
        region,
        ...(keepDimensions ? { dimensions } : {})
    }));
});
