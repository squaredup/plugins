const getState = (count) => {
    if (count >= 10) return 'error';
    if (count >= 5) return 'warn';
    return 'success';
};
result = data.data.map((s) => {
    const counts = s.statistics.counts || {};
    const stateCount = counts.criticalNotification ?? 0;
    const percentages = s.statistics.percentages || {};
    const gateway = s.statistics.gateway || {};
    return {
        name: s.meta.desc,
        timezone: s.meta.timezone,
        state: getState(stateCount),
        ...counts,
        id: s.siteId,
        sourceId: s.siteId,
        // Wi-Fi transmit retries and WAN uptime across the site, both 0–100
        txRetryPct: percentages.txRetry ?? null,
        wanUptimePct: percentages.wanUptime ?? null,
        // The gateway's intrusion prevention (IPS/IDS) mode, e.g. disabled, ids, ips
        ipsMode: gateway.ipsMode ?? null,
        inspectionState: gateway.inspectionState ?? null
    };
});
