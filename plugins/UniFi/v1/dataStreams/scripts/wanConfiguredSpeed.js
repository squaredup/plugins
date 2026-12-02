result = data.data.flatMap((site) =>
    site.periods.flatMap((period) =>
        Object.entries(period.data).map(([label, metrics]) => ({
            timestamp: period.metricTime,
            label,
            ispName: metrics.ispName ?? null,
            configuredDownload_kbps: metrics.download_kbps ?? null,
            configuredUpload_kbps: metrics.upload_kbps ?? null,
            hostId: site.hostId ?? null,
            siteId: site.siteId ?? null
        }))
    )
);
