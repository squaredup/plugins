// One row per permission grant held by an AI app signed in to in the last 30 days: delegated
// grants (for all users or one user) and application permissions.

// Keep in step with appSignIns.js
const VENDORS = [
    ["GitHub Copilot", { text: ["github copilot"] }],
    ["Microsoft Copilot", { text: ["copilot", "power virtual agents"] }],
    ["Anthropic", { text: ["claude", "anthropic"] }],
    ["OpenAI", { text: ["openai", "chatgpt", "codex"], words: ["gpt"] }],
    ["Google", { text: ["gemini", "notebooklm"], words: ["bard"] }],
    ["Perplexity", { text: ["perplexity"] }],
    ["Mistral", { text: ["mistral"] }],
    ["xAI", { words: ["grok", "xai"] }],
    ["DeepSeek", { text: ["deepseek"] }],
    ["Cursor", { words: ["cursor"] }],
    ["Glean", { words: ["glean"] }],
    ["Other AI", { words: ["ai", "llm"], suffix: [".ai"] }],
];
const vendorOf = (name) => {
    const lower = name.toLowerCase();
    const words = lower.split(/[^a-z0-9]+/).filter(Boolean);
    const dotted = lower.split(/[^a-z0-9.]+/).filter(Boolean);
    const hit = VENDORS.find(
        ([, m]) =>
            (m.text || []).some((t) => lower.includes(t)) ||
            (m.words || []).some((w) => words.includes(w)) ||
            (m.suffix || []).some((x) => dotted.some((d) => d.endsWith(x))),
    );
    return hit ? hit[0] : null;
};

// Scopes that only identify the user; anything else is access beyond sign-in
const SIGN_IN_ONLY = ["openid", "profile", "email", "offline_access", "user.read"];
// A few at a time: one at a time is too slow, all at once invites throttling
const CONCURRENCY = 5;
const describe = (err) => (err && err.message ? err.message : String(err));
const inBatches = async (items, fn) => {
    const out = [];
    for (let i = 0; i < items.length; i += CONCURRENCY) {
        out.push(...(await Promise.all(items.slice(i, i + CONCURRENCY).map(fn))));
    }
    return out;
};

// On a 429, stop and fail with Graph's Retry-After so the platform retries the tile
let throttledFor;
const get = async (path) => {
    if (throttledFor !== undefined) {
        return { ok: false, status: 429, body: {} };
    }
    const link = path.startsWith("https://") ? path : `https://${url.host}${path}`;
    let resp;
    try {
        resp = await fetch(link, {
            headers: { Authorization: headers.Authorization, Accept: "application/json" },
        });
    } catch (err) {
        return { ok: false, status: 0, body: { error: { message: describe(err) } } };
    }
    if (resp.status === 429) {
        throttledFor = Math.max(throttledFor || 0, Number(resp.headers.get("Retry-After")) || 30);
    }
    return { ok: resp.ok, status: resp.status, body: await resp.json().catch(() => ({})) };
};
// Follows @odata.nextLink, keeping pages read before a failure
const getAll = async (path) => {
    const items = [];
    let next = path;
    while (next) {
        const r = await get(next);
        if (!r.ok) {
            return { items, failure: r };
        }
        items.push(...(r.body.value || []));
        next = r.body["@odata.nextLink"];
    }
    return { items, failure: null };
};
const problems = new Set();
const note = (what, r) =>
    problems.add(`${what}: ${(r.body.error && r.body.error.message) || "HTTP " + r.status}`);

// APIs that permissions are granted on, by ID, looked up once per page
const resources = new Map();
const resourceOf = (resourceId) => {
    if (!resources.has(resourceId)) {
        resources.set(
            resourceId,
            get(`/v1.0/servicePrincipals/${resourceId}?$select=displayName,appRoles`).then((r) => {
                if (!r.ok) {
                    // The grant is still listed; only its API name and role names are missing
                    note("Couldn't read some APIs that permissions are granted on", r);
                }
                return {
                    name: (r.ok && r.body.displayName) || null,
                    roles: new Map(((r.ok && r.body.appRoles) || []).map((x) => [x.id, x.value])),
                };
            }),
        );
    }
    return resources.get(resourceId);
};

let appNames = new Map();
const grantsFor = async (sp) => {
    const name = sp.displayName || appNames.get(sp.appId) || "";
    const base = {
        appDisplayName: name,
        aiVendor: vendorOf(name),
        publisher: (sp.verifiedPublisher && sp.verifiedPublisher.displayName) || sp.publisherName || null,
        verifiedPublisher: !!(sp.verifiedPublisher && sp.verifiedPublisher.displayName),
        appId: sp.appId,
    };

    const [grants, roles] = await Promise.all([
        getAll(`/v1.0/oauth2PermissionGrants?$filter=clientId eq '${sp.id}'`),
        getAll(`/v1.0/servicePrincipals/${sp.id}/appRoleAssignments`),
    ]);
    if (grants.failure) {
        note("Couldn't read all delegated permission grants", grants.failure);
    }
    if (roles.failure) {
        note("Couldn't read all application permissions", roles.failure);
    }

    const delegated = await Promise.all(
        grants.items.map(async (g) => {
            const scopes = String(g.scope || "").split(" ").filter(Boolean);
            return {
                ...base,
                resource: (await resourceOf(g.resourceId)).name,
                permissionType: "Delegated",
                grantedTo: g.consentType === "AllPrincipals" ? "All users" : "One user",
                principalId: g.principalId || null,
                permissions: scopes,
                beyondSignIn: scopes.some((s) => !SIGN_IN_ONLY.includes(s.toLowerCase())),
            };
        }),
    );

    // Application permissions, one row per API they're granted on
    const byResource = new Map();
    for (const a of roles.items) {
        const name = (await resourceOf(a.resourceId)).roles.get(a.appRoleId) || a.appRoleId;
        const entry = byResource.get(a.resourceId) || { resource: a.resourceDisplayName, roles: [] };
        entry.roles.push(name);
        byResource.set(a.resourceId, entry);
    }
    const application = [...byResource.values()].map(({ resource, roles: names }) => ({
        ...base,
        resource,
        permissionType: "Application",
        grantedTo: "The app itself",
        principalId: null,
        permissions: names,
        beyondSignIn: names.length > 0,
    }));

    return [...delegated, ...application];
};

// Pages are queued in the paging context's URL fragment (preRequest.js removes it before sending)
const enqueue = (queue) =>
    queue.length ? `${queue[0].u}#${encodeURIComponent(JSON.stringify(queue))}` : undefined;
const incoming = context.pagingContext ? new URL(context.pagingContext) : null;
const queue = incoming && incoming.hash ? JSON.parse(decodeURIComponent(incoming.hash.slice(1))) : [];
const item = queue.shift();
const nextLink = data && data["@odata.nextLink"];

if (!item || item.list) {
    // A page of the sign-in summary: queue the AI apps 15 at a time (the `in` filter limit), each
    // page's request reading their service principals
    const aiApps = ((data && data.value) || [])
        .map((a) => ({ appId: a.id, name: String(a.appDisplayName || "") }))
        .filter((a) => a.appId && vendorOf(a.name));
    const pages = [];
    for (let i = 0; i < aiApps.length; i += 15) {
        const apps = aiApps.slice(i, i + 15);
        const filter = `appId in (${apps.map((a) => `'${a.appId}'`).join(",")})`;
        pages.push({
            u: `https://${url.host}/v1.0/servicePrincipals?$filter=${encodeURIComponent(filter)}&$select=id,appId,displayName,publisherName,verifiedPublisher`,
            apps,
        });
    }
    pagingContext = enqueue([...pages, ...(nextLink ? [{ u: nextLink, list: true }] : []), ...queue]);
    result = [];
} else {
    pagingContext = enqueue([...(nextLink ? [{ ...item, u: nextLink }] : []), ...queue]);
    appNames = new Map(item.apps.map((a) => [a.appId, a.name]));
    const rows = (await inBatches((data && data.value) || [], grantsFor)).flat();

    // Name users who consented for themselves, 15 at a time (the `in` filter limit)
    const ids = [...new Set(rows.map((r) => r.principalId).filter(Boolean))];
    const chunks = [];
    for (let i = 0; i < ids.length; i += 15) {
        chunks.push(ids.slice(i, i + 15));
    }
    const users = new Map();
    await inBatches(chunks, async (chunk) => {
        const list = chunk.map((id) => `'${id}'`).join(",");
        const r = await get(
            `/v1.0/users?$filter=${encodeURIComponent(`id in (${list})`)}&$select=id,displayName,userPrincipalName&$top=15`,
        );
        if (!r.ok) {
            note("Couldn't look up users", r);
            return;
        }
        for (const u of r.body.value || []) {
            users.set(u.id, u);
        }
    });
    if (throttledFor !== undefined) {
        api.report.error(
            "Microsoft Graph is throttling requests for AI app permissions. The tile will try again shortly.",
            JSON.stringify({ retryAfter: throttledFor }),
        );
    }
    for (const msg of problems) {
        api.report.warning(msg);
    }

    result = rows.map((r) => {
        const u = r.principalId ? users.get(r.principalId) : null;
        return {
            ...r,
            userDisplayName: u ? u.displayName : null,
            userPrincipalName: u ? u.userPrincipalName : null,
        };
    });
}
