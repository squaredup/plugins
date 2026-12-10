// TeamCity returns the next page as `nextHref`, a path relative to the server root. Resolve it
// against this request's URL so `nextUrl` paging can follow it; no `nextHref` ends paging.
pagingContext = data && data.nextHref ? new URL(data.nextHref, response.url).href : undefined;

const isIpAddress = (name) => /^[\d.]+$/.test(name) || name.includes(':');

// An agent's `host` holds the names of its machine as a comma-separated list, e.g.
// "ip-10-0-0-5.eu-west-1.compute.internal, localhost". Keep each name and, for a fully qualified
// one, its first label too, because other plugins may know the machine by either.
const hostnamesOf = (host) => {
    const names = String(host || '')
        .split(',')
        .map((name) => name.trim())
        .filter((name) => name && name.toLowerCase() !== 'localhost' && !isIpAddress(name));
    return [...new Set(names.flatMap((name) => [name, name.split('.')[0]]))];
};

const agents = (data && data.agent) || [];
for (const agent of agents) {
    const hostnames = hostnamesOf(agent.host);
    delete agent.host;
    if (hostnames.length) {
        agent.hostnames = hostnames;
    }
}
result = agents;
