// GraphQL errors in a 200 response are raised by the post-request script; this covers failed HTTP requests. Nautobot
// answers a malformed query with HTTP 400 and an `errors` array, so show those messages rather than the bare status.
const body = typeof response.body === "string" ? response.body.slice(0, 300) : "";
const gqlMsg = data && Array.isArray(data.errors) ? data.errors.map((e) => e.message).join("; ") : "";
const apiMsg = gqlMsg || (data && (data.detail || data.message)) || body;

result = apiMsg ? `HTTP ${response.status}: ${apiMsg}` : `Request failed with HTTP ${response.status}`;
