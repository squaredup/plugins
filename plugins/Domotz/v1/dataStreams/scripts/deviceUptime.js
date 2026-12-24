// Share of the downtime the target allows that has been used, e.g. 99.9% allows 43 minutes in 30 days.
const configured = parseFloat(context.config?.target);
const target = Number.isFinite(configured) ? configured : 99.9;
const againstTarget = (downtime, total) => {
    const allowed = total * (1 - target / 100);
    const used = allowed > 0 ? (downtime / allowed) * 100 : null;
    // The margin allows for floating-point error when the allowance is used exactly.
    const missed = used == null ? downtime > 0 : used > 100 + 1e-6;
    return {
        targetStatus: missed ? "Missed" : used > 80 ? "At risk" : "Met",
        allowedDowntimeSeconds: Math.max(allowed, 0),
        allowanceUsed: used,
    };
};

result = [].concat(data || []).map((u) => ({
    uptime: Number(u.uptime),
    downtimeSeconds: u.total_seconds - u.online_seconds,
    onlineSeconds: u.online_seconds ?? null,
    outages: (u.downtime_intervals || []).length,
    collectorUptime: Number(u.agent_uptime),
    ...againstTarget(u.total_seconds - u.online_seconds, u.total_seconds),
}));
