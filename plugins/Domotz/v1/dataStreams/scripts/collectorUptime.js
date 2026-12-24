const ids = new Set(
    [].concat(context.config?.collector || []).map((o) => String([].concat(o.rawId)[0])),
);

result = (data || [])
    .map((u) => ({
        collectorId: String(u.agent_id),
        uptime: Number(u.uptime),
        onlineSeconds: u.online_seconds ?? null,
        downtimeSeconds: u.total_seconds - u.online_seconds,
        outages: (u.downtime_intervals || []).length,
    }))
    .filter((u) => !ids.size || ids.has(u.collectorId));
