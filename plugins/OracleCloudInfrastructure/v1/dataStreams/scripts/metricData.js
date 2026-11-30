// SummarizeMetricsData returns one MetricData object per metric stream, each holding an
// array of aggregated datapoints. Flatten that into one row per datapoint and add the
// region, which the response does not carry. Object Storage names its resource id
// dimension "resourceID" and most other namespaces use "resourceId"; the display name
// dimension also varies by namespace, so take the first one present. Some namespaces
// send no display name at all, and a query that aggregates streams with grouping()
// returns no dimensions, so a series for the scoped object falls back to that object's
// id and name. OCI may upper-case OCIDs, so compare case-insensitively.
//
// One resource can still return several streams, e.g. a bucket with standard and archive
// tiers, or function responses grouped by responseType. "series" names each one by
// adding the dimension values that differ between that resource's streams, so charts
// can tell them apart. The dimensions already held in their own columns are dropped
// from each row to keep tenancy-wide responses small.

const first = (value) => [].concat(value ?? [])[0];

const scope = context.objects?.[0];
const region = first(scope?.region) ?? first(scope?.rawId);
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
    const resourceId = all.resourceId || all.resourceID || (scope?.region ? scopeId : null);
    const nameKey = NAME_DIMENSIONS.find((key) => all[key]);
    const isScoped =
        resourceId && scopeName && String(resourceId).toLowerCase() === String(scopeId).toLowerCase();
    const resourceName = (nameKey && all[nameKey]) || (isScoped ? scopeName : resourceId);
    const dimensions = Object.fromEntries(
        Object.entries(all).filter(([key]) => !COLUMN_DIMENSIONS.includes(key))
    );
    return { series, resourceId, resourceName, dimensions };
});

// Dimension keys whose values differ between streams of the same resource.
const varying = {};
for (const s of streams) {
    const key = String(s.resourceId);
    (varying[key] = varying[key] || []).push(s.dimensions);
}
for (const key of Object.keys(varying)) {
    const list = varying[key];
    const keys = [...new Set(list.flatMap((d) => Object.keys(d)))];
    varying[key] = list.length > 1 ? keys.filter((k) => new Set(list.map((d) => d[k])).size > 1) : [];
}

result = streams.flatMap(({ series, resourceId, resourceName, dimensions }) => {
    const parts = varying[String(resourceId)].map((k) => dimensions[k]).filter((v) => v != null && v !== "");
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
        dimensions
    }));
});
