result = [].concat(data || []).map((u) => ({
    uptime: Number(u.uptime),
    downtimeSeconds: u.total_seconds - u.online_seconds,
    onlineSeconds: u.online_seconds ?? null,
    outages: (u.downtime_intervals || []).length,
    collectorUptime: Number(u.agent_uptime),
}));
