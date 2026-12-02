// One row per WAN on each site. Each WAN also gets its latest speed test from the console
// (undocumented Network endpoint, read through the Site Manager Cloud Connector), so a WAN whose
// tests keep failing is visible even though its last measured speed still looks normal.
const apiKey = headers['X-API-KEY'] ?? headers['x-api-key'];

const speedTestsForSite = async (site) => {
    const reference = site.meta?.name;
    if (!site.hostId || !reference) {
        return [];
    }
    try {
        const resp = await fetch(
            `https://${url.host}/v1/connector/consoles/${encodeURIComponent(site.hostId)}/proxy/network/v2/api/site/${encodeURIComponent(reference)}/speedtest`,
            { headers: { 'X-API-KEY': apiKey, Accept: 'application/json' } }
        );
        if (!resp.ok) {
            throw new Error(`${resp.status} ${resp.statusText}`);
        }
        return (await resp.json()).data || [];
    } catch (err) {
        api.report.warning(`Couldn't read speed tests for ${site.meta?.desc ?? reference}: ${err.message}`);
        return [];
    }
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = (ms) => {
    const d = new Date(ms);
    return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};
const mbps = (v) => String(Math.round(v)).replace(/[0-9](?=([0-9]{3})+$)/g, '$&,');

const speedTestColumns = (runs, wanKey) => {
    const mine = runs.filter((r) => r.wan_networkgroup === wanKey).sort((a, b) => a.time - b.time);
    const latest = mine[mine.length - 1];
    if (!latest) {
        return {
            speedTestResult: null,
            speedTestState: 'unknown',
            speedTestAt: null,
            speedTestDownload: null,
            speedTestUpload: null,
            speedTestSummary: 'No speed tests'
        };
    }
    const down = latest.download_mbps > 0 ? latest.download_mbps : null;
    const up = latest.upload_mbps > 0 ? latest.upload_mbps : null;
    const result = down && up ? 'Passed' : !down && !up ? 'Failed' : 'Partial';
    const lastPassed = [...mine].reverse().find((r) => r.download_mbps > 0 && r.upload_mbps > 0);
    // Short enough for a status block; the block's colour already says whether it passed
    const summary =
        result === 'Passed'
            ? `${mbps(down)} / ${mbps(up)} Mbit/s`
            : `${result} · last passed ${lastPassed ? day(lastPassed.time) : 'never'}`;
    return {
        speedTestResult: result,
        speedTestState: result === 'Passed' ? 'success' : result === 'Failed' ? 'error' : 'warning',
        speedTestAt: new Date(latest.time).toISOString(),
        speedTestDownload: down,
        speedTestUpload: up,
        speedTestSummary: summary
    };
};

const sites = await Promise.all(
    data.data.map(async (s) => ({ site: s, runs: await speedTestsForSite(s) }))
);

result = sites.flatMap(({ site: s, runs }) =>
    Object.entries(s.statistics?.wans ?? {}).map(([name, wan = {}]) => {
        const ispName = wan.ispInfo?.name;
        const uptime = wan.wanUptime ?? 0;
        const issues = wan.wanIssues?.length ?? 0;
        return {
            name,
            isp: ispName ?? 'Unknown',
            ip: wan.externalIp ?? null,
            uptime,
            issues,
            state: !ispName ? 'unknown' : uptime < 90 ? 'error' : uptime < 98 ? 'warn' : 'success',
            ...speedTestColumns(runs, name)
        };
    })
);
