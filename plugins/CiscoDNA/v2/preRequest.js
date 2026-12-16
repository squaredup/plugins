// Catalyst Center sign-in, in two halves.
//
// 1. The token request comes from base.config's OAuth2 settings, shaped to match what Cisco
//    documents (and what the earlier high-code plugin sent): POST /dna/system/api/v1/auth/token
//    with "Authorization: Basic" and "Content-Type: application/json", and no body.
//    oauth2ClientSecretLocationDuringAuth resolves to 'none' through an expression, so WebAPI
//    adds no client_id/client_secret and no form-encoded body; the Basic header comes from
//    oauth2TokenExtraHeaders instead. The token is read from the "Token" field.
//
// 2. This script. Catalyst Center reads the token from X-Auth-Token, not from
//    "Authorization: Bearer", so move it there. No fetch here, so "Ignore certificate errors"
//    covers every request, and WebAPI's own retry renews the token when Catalyst Center
//    answers 401 (tokens last an hour).
//
// No top-level `return` in this file: the platform wraps it in a function whose own return
// value it needs.
const bearer = headers["Authorization"];
if (typeof bearer === "string" && bearer.startsWith("Bearer ")) {
    headers["X-Auth-Token"] = bearer.slice("Bearer ".length);
    delete headers["Authorization"];
}
