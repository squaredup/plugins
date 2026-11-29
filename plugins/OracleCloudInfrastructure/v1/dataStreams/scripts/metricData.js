// SummarizeMetricsData returns one MetricData object per metric stream, each holding an
// array of aggregated datapoints. Flatten that into one row per datapoint and add the
// region, which the response does not carry. Object Storage names its resource id
// dimension "resourceID" and most other namespaces use "resourceId"; the display name
// dimension also varies by namespace, so take the first one present. Some namespaces
// send no display name at all, so a series for the scoped object falls back to that
// object's name before its OCID. OCI may upper-case OCIDs, so compare case-insensitively.

const first = (value) => [].concat(value ?? [])[0];

const scope = context.objects?.[0];
const region = first(scope?.region) ?? first(scope?.rawId);
const scopeId = String(first(scope?.rawId) ?? "").toLowerCase();
const scopeName = first(scope?.name);

const NAME_DIMENSIONS = [
    "resourceDisplayName",
    "resourceName",
    "displayName",
    "loadBalancerName",
    "resourceNameDisplay",
    "bucketName"
];

result = (Array.isArray(data) ? data : []).flatMap((series) => {
    const dimensions = series.dimensions || {};
    const resourceId = dimensions.resourceId || dimensions.resourceID || null;
    const nameKey = NAME_DIMENSIONS.find((key) => dimensions[key]);
    const isScoped = resourceId && scopeName && String(resourceId).toLowerCase() === scopeId;
    const resourceName = (nameKey && dimensions[nameKey]) || (isScoped ? scopeName : resourceId);

    return (series.aggregatedDatapoints || []).map((point) => ({
        timestamp: point.timestamp,
        value: point.value,
        metric: series.name,
        namespace: series.namespace,
        unit: series.metadata?.unit ?? null,
        resourceId,
        resourceName,
        region,
        dimensions
    }));
});
