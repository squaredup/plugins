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
        ...againstTarget(u.total_seconds - u.online_seconds, u.total_seconds),
    }))
    .filter((u) => !ids.size || ids.has(u.collectorId));
