// The Protect cameras endpoint returns every camera on the console, so keep only the selected objects.
// Objects can sit on different consoles: the request covers the first console, any other consoles
// are fetched here with the same API key.
const prop = (v) => (Array.isArray(v) ? v[0] : v);
const objects = context.objects || [];
const wanted = new Set(objects.map((o) => String(prop(o.rawId))));
const firstHost = prop(objects[0] && objects[0].hostId);

let cameras = Array.isArray(data) ? data : [];
const otherHosts = [...new Set(objects.map((o) => prop(o.hostId)).filter((h) => h && h !== firstHost))];
for (const host of otherHosts) {
    try {
        const res = await fetch(
            `https://${url.host}/v1/connector/consoles/${host}/proxy/protect/integration/v1/cameras`,
            { headers: { 'X-API-KEY': headers['X-API-KEY'] } }
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = await res.json();
        if (Array.isArray(body)) cameras = cameras.concat(body);
    } catch (err) {
        api.report.warning(`Could not read cameras for console ${host}: ${err.message}`);
    }
}

result = cameras
    .filter((c) => wanted.has(String(c.id)))
    .map((c) => ({
        id: c.id,
        name: c.name,
        state: c.state,
        model: c.type,
        videoMode: c.videoMode,
        hdrType: c.hdrType,
        isMicEnabled: c.isMicEnabled,
        micVolume: c.micVolume,
        smartDetectTypes: (c.smartDetectSettings && c.smartDetectSettings.objectTypes) || [],
        hasPackageCamera: c.hasPackageCamera,
        ledEnabled: c.ledSettings ? c.ledSettings.isEnabled : null
    }));
