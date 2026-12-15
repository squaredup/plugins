// TeamCity returns the next page as `nextHref`, a path relative to the server root. Resolve it
// against this request's URL so `nextUrl` paging can follow it; no `nextHref` ends paging.
pagingContext = data && data.nextHref ? new URL(data.nextHref, response.url).href : undefined;

const isIpAddress = (name) => /^[\d.]+$/.test(name) || name.includes(':');

// An agent's machine name is its `teamcity.agent.hostname` parameter, the only parameter the
// request selects. Its `host` is the name of the address it connects from, a comma-separated list
// such as "ip-10-0-0-5.eu-west-1.compute.internal, localhost". Keep both and, for a fully qualified
// name, its first label too, because other data sources may know the machine by any of them.
const hostnamesOf = (agent) => {
    const machineNames = ((agent.properties || {}).property || []).map((property) => property.value);
    const names = [...machineNames, ...String(agent.host || '').split(',')]
        .map((name) => String(name || '').trim())
        .filter((name) => name && name.toLowerCase() !== 'localhost' && !isIpAddress(name));
    return [...new Set(names.flatMap((name) => [name, name.split('.')[0]]))];
};

const agents = (data && data.agent) || [];
for (const agent of agents) {
    const hostnames = hostnamesOf(agent);
    delete agent.host;
    delete agent.properties;
    if (hostnames.length) {
        agent.hostnames = hostnames;
    }
}
result = agents;
