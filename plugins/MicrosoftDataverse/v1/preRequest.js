// Environments come from the Power Platform admin API, and each environment's Dataverse data from its own
// host. Entra issues a separate client-credentials token for each audience, and every Dataverse host is an
// audience of its own, so the request's host picks the audience. Tokens are cached in state until a minute
// before they expire, keyed by tenant, app and host so a change of tenant or app registration never reuses
// another one's token.
const host = url.host.toLowerCase();
const scope =
    host === "api.bap.microsoft.com"
        ? "https://service.powerapps.com/.default"
        : host.endsWith(".dynamics.com")
          ? `https://${host}/.default`
          : undefined;

if (!scope) {
    api.report.error(`No token audience is configured for ${host}`);
}

const tenantId = String(secrets.tenantId ?? "").trim();
const clientId = String(secrets.clientId ?? "").trim();
const cacheKey = `${tenantId}|${clientId}|${host}`;

const now = Date.now();
const tokens = { ...(state?.tokens ?? {}) };
const cached = tokens[cacheKey];

if (typeof cached?.token !== "string" || (cached.expiryTime ?? 0) <= now) {
    const form = {
        grant_type: "client_credentials",
        client_id: clientId,
        client_secret: String(secrets.clientSecret ?? "").trim(),
        scope,
    };
    const resp = await fetch(
        `https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/oauth2/v2.0/token`,
        {
            method: "post",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: Object.entries(form)
                .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
                .join("&"),
        },
    );
    const payload = await resp.json().catch(() => ({}));
    if (!resp.ok || typeof payload.access_token !== "string") {
        api.report.error(
            `Failed to get a token for ${scope}: ${resp.status} ${payload.error_description ?? resp.statusText}`,
        );
    }
    tokens[cacheKey] = {
        token: payload.access_token,
        // Refresh a minute early so a token never expires mid-request
        expiryTime: now + (payload.expires_in ?? 3600) * 1000 - 60000,
    };
    state = { ...(state ?? {}), tokens };
}

headers["Authorization"] = `Bearer ${tokens[cacheKey].token}`;
