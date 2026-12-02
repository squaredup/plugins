// Site Manager's download_kbps / upload_kbps are the speed configured for the WAN, not what it achieves.
// The measured speed is the latest passed speed test (that direction above zero) at or before each period,
// read from the console's speed test results (undocumented Network endpoint, all WANs of a site, keyed
// WAN, WAN2, ... like the lower-case keys here). Download and upload are looked up separately because a
// test can pass in one direction only, so each has its own test time. Failures to read tests leave the
// speeds null and report a warning; they never fail the stream.
const getJson = async (u) => {
    try {
        const res = await fetch(u, { headers: { 'X-API-KEY': headers['X-API-KEY'] } });
        return res.ok ? await res.json() : null;
    } catch (e) {
        return null;
    }
};

// "hostId|siteId" -> the site's internal reference (its name in Site Manager)
const smSites = await getJson(`https://${url.host}/v1/sites`);
const siteRefs = {};
for (const s of smSites?.data ?? []) {
    siteRefs[`${s.hostId}|${s.siteId}`] = s.meta?.name ?? null;
}

// Speed tests per host + site, as ascending lists of passed tests per direction and WAN key
const tests = {};
const targets = new Set(data.data.map((s) => `${s.hostId}|${s.siteId}`));
let failed = false;
await Promise.all(
    [...targets].map(async (target) => {
        const ref = siteRefs[target];
        const hostId = target.split('|')[0];
        const body = ref
            ? await getJson(
                  `https://${url.host}/v1/connector/consoles/${encodeURIComponent(hostId)}/proxy/network/v2/api/site/${encodeURIComponent(ref)}/speedtest`
              )
            : null;
        if (!body) {
            failed = true;
            return;
        }
        const byKey = {};
        for (const r of [...(body.data ?? [])].sort((a, b) => a.time - b.time)) {
            const k = String(r.wan_networkgroup ?? '').toLowerCase();
            byKey[k] ??= { download: [], upload: [] };
            if (r.download_mbps > 0) byKey[k].download.push({ time: r.time, mbps: r.download_mbps });
            if (r.upload_mbps > 0) byKey[k].upload.push({ time: r.time, mbps: r.upload_mbps });
        }
        tests[target] = byKey;
    })
);
if (failed) {
    api.report.warning('The speed test results could not be read for every site; measured speeds are not reported for those');
}

const latest = (list, at) => {
    let found = null;
    for (const t of list ?? []) {
        if (t.time > at) break;
        found = t;
    }
    return found;
};

result = data.data.flatMap((site) =>
    site.periods.flatMap((period) =>
        Object.entries(period.data).map(([label, metrics]) => {
            const lists = tests[`${site.hostId}|${site.siteId}`]?.[label.toLowerCase()];
            const at = Date.parse(period.metricTime);
            const down = latest(lists?.download, at);
            const up = latest(lists?.upload, at);
            return {
                label,
                timestamp: period.metricTime,
                hostId: site.hostId ?? null,
                siteId: site.siteId ?? null,
                ...metrics,
                download_kbps: down ? down.mbps * 1000 : null,
                upload_kbps: up ? up.mbps * 1000 : null,
                speedTestAt: down ? new Date(down.time).toISOString() : null,
                uploadSpeedTestAt: up ? new Date(up.time).toISOString() : null
            };
        })
    )
);
