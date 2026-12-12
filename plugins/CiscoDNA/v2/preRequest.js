// Catalyst Center reads its session token from the X-Auth-Token header, not from
// "Authorization: Bearer". The OAuth2 client-credentials mode in base.config does the token
// exchange (Basic auth to /dna/system/api/v1/auth/token, token read from "Token") and then
// sets "Authorization: Bearer <token>"; this moves the token to the header Catalyst Center
// expects. No fetch here, so "Ignore certificate errors" still covers every request, and the
// platform's own retry renews the token when Catalyst Center answers 401.
//
// No top-level `return` in this file: the platform wraps it in a function whose own return
// value it needs.
const bearer = headers["Authorization"];
if (typeof bearer === "string" && bearer.startsWith("Bearer ")) {
    headers["X-Auth-Token"] = bearer.slice("Bearer ".length);
    delete headers["Authorization"];
}
