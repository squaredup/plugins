const apiMsg = data && (data.message || (data.error && (data.error.message || data.error)));

if (response.status === 410) {
    result = 'CodeRabbit no longer accepts Legacy API keys for AI Deep Scan findings. Create a new User API key in CodeRabbit and update this data source';
} else if (response.status === 403) {
    result = 'AI Deep Scan findings need an API key whose owner has Security read access' + (apiMsg ? ' (' + apiMsg + ')' : '');
} else {
    result = apiMsg || ('Request failed with HTTP ' + response.status);
}
