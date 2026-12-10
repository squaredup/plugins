// TeamCity returns the next page as `nextHref`, a path relative to the server root. Resolve it
// against this request's URL so `nextUrl` paging can follow it; no `nextHref` ends paging.
pagingContext = data && data.nextHref ? new URL(data.nextHref, response.url).href : undefined;

// Count this page's builds per hour (UTC) and status. Scripts run once per page, so the same hour
// and status can appear on two pages; tiles sum the `builds` column, which keeps the totals right.
// TeamCity dates look like 20261209T101530+0300, in the server's time zone.
const toDate = (s) => {
    const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})([+-]\d{2})(\d{2})$/.exec(s || '');
    return m ? new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${m[7]}:${m[8]}`) : null;
};
const counts = {};
for (const build of (data && data.build) || []) {
    const finished = toDate(build.finishDate);
    if (!finished || isNaN(finished)) {
        continue;
    }
    finished.setUTCMinutes(0, 0, 0);
    const finishHour = finished.toISOString();
    const key = `${finishHour}|${build.status}`;
    counts[key] = counts[key] || { finishHour, status: build.status, builds: 0 };
    counts[key].builds++;
}
result = Object.values(counts);
