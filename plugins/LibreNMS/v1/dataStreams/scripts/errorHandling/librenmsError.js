// Shared by every stream. LibreNMS answers API errors with { status: "error", message }, and
// Laravel's own auth and policy failures with { message }. Anything else (an HTML page, a proxy
// error) means the request never reached the API, which is almost always a wrong Server URL.
// A connection that fails outright (DNS, TLS, refused) has no response at all, so nothing here
// may assume `response` or `data` exists, or this script's own error hides the real one.
const status = response && response.status;
const message = data && typeof data === 'object' ? data.message || data.error || '' : '';
const raw = !message && typeof data === 'string' ? data.slice(0, 300) : '';

if (!status) {
    result =
        'Could not reach LibreNMS (no HTTP response). Check the Server URL resolves and is reachable from the relay agent machine. ' +
        "If the server's certificate is issued by an internal certificate authority, turn on Ignore certificate errors." +
        (raw ? ` ${raw}` : '');
} else if (status === 401) {
    result = `LibreNMS rejected the API token (HTTP 401). Check it was copied in full and hasn't expired. ${message}`.trim();
} else if (status === 403) {
    result = `The API token's user doesn't have permission for this request (HTTP 403). ${message}`.trim();
} else if (status === 404 && !message) {
    result = 'Not found (HTTP 404). Check the Server URL is the address LibreNMS is opened at in a browser.';
} else {
    result = message || raw || `LibreNMS request failed with HTTP ${status}.`;
}
