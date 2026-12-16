// Shared by every stream. Qumulo API errors carry a readable "description". Anything else, such
// as an HTML page, means the request didn't reach the REST API.
const status = response?.status;
const detail = data && typeof data === 'object' && typeof data.description === 'string' ? data.description : '';

if (status === 401) {
    result = `Qumulo rejected the access token (HTTP 401). Check it was copied in full, belongs to this cluster, and hasn't expired or been disabled. ${detail}`.trim();
} else if (status === 403) {
    // The description names the missing privilege, which Observers doesn't always include.
    result = `The access token's account doesn't have permission for this request (HTTP 403). ${detail || 'Assign it the Observers role.'}`;
} else if (status === 404 && !detail) {
    result = 'Not found (HTTP 404). Check the Cluster address points at the Qumulo REST API, which uses port 8000 by default.';
} else {
    result = detail || `The Qumulo request failed with HTTP ${status}.`;
}
