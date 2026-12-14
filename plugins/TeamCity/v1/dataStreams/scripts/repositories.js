// TeamCity returns the next page as `nextHref`, a path relative to the server root. Resolve it
// against this request's URL so `nextUrl` paging can follow it; no `nextHref` ends paging.
pagingContext = data && data.nextHref ? new URL(data.nextHref, response.url).href : undefined;

// Reduces a VCS root URL to the web address of its repository, https://host/path. The URL can be
// https://host/path.git, ssh://user@host/path.git or scp-style user@host:path.git. Rebuilding it
// from host and path also drops any user name or token written into the URL.
const toRepositoryUrl = (raw) => {
    const value = String(raw || '').trim();
    // A URL built from parameters, such as https://github.com/%repo.owner%/%repo.name%.git, names no
    // repository until a build resolves it, so leave it out. A URL's own percent escapes, as in
    // %E2%80%99 or %20, are two hex digits each and decode to text. A parameter reference breaks
    // one of those rules: %repo.owner% has no hex after its %, and %base% or %ab% starts an escape
    // that does not decode, so both count as parameters.
    if (/%(?![0-9a-f]{2})/i.test(value)) {
        return null;
    }
    try {
        decodeURIComponent(value);
    } catch {
        return null;
    }
    const scp = /^[^@/\s]+@([^:/\s]+):(?!\/)(\S+)$/.exec(value);
    let host;
    let path;
    if (scp) {
        [, host, path] = scp;
    } else {
        try {
            const url = new URL(value);
            if (!['http:', 'https:', 'ssh:', 'git:'].includes(url.protocol)) {
                return null;
            }
            host = url.hostname;
            path = url.pathname;
        } catch {
            return null;
        }
    }
    path = path.replace(/^\/+|\/+$/g, '').replace(/\.git$/i, '');
    return host && path ? `https://${host.toLowerCase()}/${path}` : null;
};

// Each VCS root comes back with only its `url` property, selected by the request's `fields`.
const urlsOf = (buildType) =>
    ((buildType['vcs-root-entries'] || {})['vcs-root-entry'] || []).flatMap((entry) =>
        (((entry['vcs-root'] || {}).properties || {}).property || []).map((property) => property.value)
    );

// The items are build configurations, which list their own VCS roots, or projects, which list
// their build configurations. A project's repositories are those of its own build configurations.
const items = (data && Object.values(data).find(Array.isArray)) || [];
for (const item of items) {
    const buildTypes = item.buildTypes ? item.buildTypes.buildType || [] : [item];
    const repositoryUrls = [...new Set(buildTypes.flatMap(urlsOf).map(toRepositoryUrl).filter(Boolean))];
    delete item['vcs-root-entries'];
    delete item.buildTypes;
    if (repositoryUrls.length) {
        item.repositoryUrls = repositoryUrls;
        item.repositories = repositoryUrls.map((url) => url.replace(/^https:\/\/[^/]+\//, ''));
    }
}
result = items;
