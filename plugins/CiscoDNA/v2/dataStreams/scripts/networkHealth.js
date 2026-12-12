// One row for the whole network (from the top-level summary fields) followed by one row per
// device category. The category list sits under the API's own misspelt key
// "healthDistirubution"; the correct spelling is read too in case a later release fixes it.
const categories = data?.healthDistirubution ?? data?.healthDistribution ?? [];
const latest = Array.isArray(data?.response) && data.response.length ? data.response[data.response.length - 1] : {};

result = [
    {
        category: "Overall",
        healthScore: data?.latestHealthScore ?? latest.healthScore ?? null,
        totalCount: data?.totalDevices ?? latest.totalCount ?? null,
        goodCount: data?.monitoredHealthyDevices ?? latest.goodCount ?? null,
        fairCount: data?.monitoredFairHealthDevices ?? latest.fairCount ?? null,
        badCount: data?.monitoredPoorHealthDevices ?? latest.badCount ?? null,
        noHealthCount: data?.noHealthDevices ?? latest.noHealthCount ?? null,
        unmonitoredCount: data?.unMonitoredDevices ?? latest.unmonCount ?? null
    },
    ...categories.map((c) => ({
        category: c.category,
        healthScore: c.healthScore ?? null,
        totalCount: c.totalCount ?? null,
        goodCount: c.goodCount ?? null,
        fairCount: c.fairCount ?? null,
        badCount: c.badCount ?? null,
        noHealthCount: c.noHealthCount ?? null,
        unmonitoredCount: c.unmonCount ?? null
    }))
];
