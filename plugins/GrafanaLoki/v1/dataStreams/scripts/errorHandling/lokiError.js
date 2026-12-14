// Loki answers errors (for example a LogQL parse error) with a plain-text body, or JSON with a message.
// `data` is empty for a non-JSON body, so the message is read from `response.body`.
const status = response && response.status;
let text = response && response.body != null ? response.body : data;
if (text && typeof text === 'object') {
    text = text.message || text.error || JSON.stringify(text);
}
text = text ? String(text).trim() : '';
if (text.startsWith('{')) {
    try {
        const parsed = JSON.parse(text);
        text = String(parsed.message || parsed.error || text);
    } catch (e) {
        // Not JSON after all; keep the text.
    }
}

if (!status) {
    result = 'Could not reach Loki. Check the Instance URL, and that the relay agent can reach it if you use one.';
} else {
    result = text.slice(0, 500) || 'Loki request failed with HTTP ' + status + '.';
}
