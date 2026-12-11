// TeamCity returns the next page as `nextHref`, a path relative to the server root. Resolve it
// against this request's URL so `nextUrl` paging can follow it; no `nextHref` ends paging.
pagingContext = data && data.nextHref ? new URL(data.nextHref, response.url).href : undefined;

// TeamCity dates look like 20240131T235959+0000.
const toTime = (s) => {
    const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})([+-]\d{2})(\d{2})$/.exec(s || '');
    return m ? Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${m[7]}:${m[8]}`) : NaN;
};
const secondsBetween = (from, to) => {
    const seconds = (toTime(to) - toTime(from)) / 1000;
    return Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
};

// One row per build configuration, or per agent when the tile groups by agent. Crossing the two
// would give a row for every pair, which on a server with short-lived cloud agents is far too many.
// Each page is totalled on its own, so a configuration or agent can have a row per page: tiles must
// sum rows, and work out averages as a sum divided by the sum of `builds`.
const byAgent = context.config && context.config.groupBy === 'agent';
// No prototype, so a configuration ID such as `constructor` gets a row of its own.
const totals = Object.create(null);
for (const build of (data && data.build) || []) {
    const buildType = build.buildType || {};
    const agentName = (build.agent || {}).name;
    if (byAgent && !agentName) {
        continue; // composite builds run on no agent
    }
    const key = byAgent ? agentName : build.buildTypeId;
    const row = (totals[key] = totals[key] || {
        buildTypeId: byAgent ? null : build.buildTypeId,
        buildConfiguration: byAgent
            ? null
            : buildType.projectName
              ? `${buildType.projectName} / ${buildType.name}`
              : buildType.name,
        projectName: byAgent ? null : buildType.projectName,
        agentName: byAgent ? agentName : null,
        builds: 0,
        failedBuilds: 0,
        buildSeconds: 0,
        queueSeconds: 0
    });
    row.builds++;
    if (build.status === 'FAILURE') {
        row.failedBuilds++;
    }
    row.buildSeconds += secondsBetween(build.startDate, build.finishDate);
    row.queueSeconds += secondsBetween(build.queuedDate, build.startDate);
}
result = Object.values(totals);
