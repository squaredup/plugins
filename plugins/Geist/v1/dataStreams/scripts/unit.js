// One row describing the Watchdog itself.
// Version 3 firmware answers /data.xml; version 4 and later answers /api/sys (JSON).
// The Firmware setting picks the endpoint; the response itself says which format came back.
// The parsing helpers are repeated in each script because scripts can't import each other:
// keep them in step with sensors.js, readings.js and alarms.js.

// --- Legacy XML helpers -------------------------------------------------------------
// The body is parsed by hand: the platform's XML parser output for attributes isn't documented,
// and data.xml is flat, machine-generated and attribute-only.
const decodeXml = (v) =>
    v
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&');
const attrsOf = (s) => {
    const out = {};
    const re = /([\w:-]+)\s*=\s*"([^"]*)"/g;
    let m;
    while ((m = re.exec(s || ''))) {
        out[m[1]] = decodeXml(m[2]);
    }
    return out;
};
const parseLegacy = () => {
    const body = (typeof response.body === 'string' ? response.body : '').replace(/<!--[\s\S]*?-->/g, '');
    const doc = { server: null, devices: [], alarms: [] };
    if (body.includes('<server')) {
        const server = body.match(/<server\b([^>]*)>/);
        doc.server = server ? attrsOf(server[1]) : null;
        const deviceRe = /<device\b([^>]*?)(?:\/>|>([\s\S]*?)<\/device>)/g;
        let d;
        while ((d = deviceRe.exec(body))) {
            const fields = [];
            const fieldRe = /<field\b([^>]*?)\/?>/g;
            let f;
            while ((f = fieldRe.exec(d[2] || ''))) {
                fields.push(attrsOf(f[1]));
            }
            doc.devices.push({ ...attrsOf(d[1]), fields });
        }
        const alarmRe = /<alarm\b([^>]*?)\/?>/g;
        let a;
        while ((a = alarmRe.exec(body))) {
            doc.alarms.push(attrsOf(a[1]));
        }
    } else if (data && data.server) {
        // Fallback for an xml2js-style parse: attributes under "$", children wrapped in arrays.
        const one = (v) => (Array.isArray(v) ? v[0] : v);
        const srv = one(data.server);
        doc.server = (srv && srv.$) || null;
        const devs = one(srv && srv.devices);
        doc.devices = ((devs && devs.device) || []).map((dv) => ({
            ...(dv.$ || {}),
            fields: (dv.field || []).map((fl) => fl.$ || {})
        }));
        const alms = one(srv && srv.alarms);
        doc.alarms = ((alms && alms.alarm) || []).map((al) => al.$ || {});
    }
    return doc;
};
const num = (v) => {
    if (v === undefined || v === null || v === '') {
        return null;
    }
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
};
const legacyAlarmStatus = (s) => {
    const v = String(s || '').trim().toLowerCase();
    if (v === 'tripped') {
        return 'Tripped';
    }
    if (v === 'unplugged') {
        return 'Unplugged';
    }
    return 'OK';
};
// --- JSON API helpers ---------------------------------------------------------------
const jsonError = () => {
    if (!data || typeof data !== 'object' || !('data' in data)) {
        return 'The Watchdog response was neither data.xml nor Geist JSON. Check the address, and that the Firmware setting matches the Watchdog.';
    }
    if (data.retCode !== undefined && data.retCode !== 0) {
        return `The Watchdog refused the request (code ${data.retCode}${data.retMsg ? ': ' + data.retMsg : ''}). Check the username and password, or allow guest read access on the Watchdog.`;
    }
    return null;
};
const alarmStatus = (alarm) => {
    const state = String((alarm && alarm.state) || '').toLowerCase();
    if (state === 'tripped' || state === 'latched') {
        return alarm.severity === 'warning' ? 'Warning' : 'Tripped';
    }
    if (state === 'acked') {
        return 'Acknowledged';
    }
    return 'OK';
};
// -------------------------------------------------------------------------------------

const rows = [];
const doc = parseLegacy();
const problem = doc.server ? null : jsonError();

if (doc.server) {
    const s = doc.server;
    const active = doc.alarms.filter((a) => legacyAlarmStatus(a.status) !== 'OK').length;
    rows.push({
        unitId: String(s['mac-address'] || s.address || s.host || '').toUpperCase(),
        name: s.host || s.address || 'Watchdog',
        model: s.name || null,
        firmware: s['product-version'] || null,
        address: s.address || null,
        macAddress: s['mac-address'] ? String(s['mac-address']).toUpperCase() : null,
        serialNumber: null,
        uptime: num(s.uptime),
        localTime: s.datetime || null,
        temperatureUnit: s.tempunit || null,
        sensorCount: doc.devices.length,
        alarmCount: doc.alarms.length,
        activeAlarms: active,
        status: active > 0 ? 'Tripped' : 'OK',
        firmwareFamily: 'Version 3 (data.xml)'
    });
} else if (problem) {
    api.report.error(problem);
} else {
    const s = data.data || {};
    const st = s.state || {};
    rows.push({
        unitId: String(s.macAddr || s.serialNumber || s.hostname || '').toUpperCase(),
        name: s.label || s.name || s.hostname || 'Watchdog',
        model: [s.name, s.model].filter(Boolean).join(' ') || null,
        firmware: s.version || null,
        address: s.hostname || null,
        macAddress: s.macAddr ? String(s.macAddr).toUpperCase() : null,
        serialNumber: s.serialNumber || null,
        uptime: num(st.uptime),
        localTime: st.localTime || null,
        temperatureUnit: s.locale && s.locale.units === 'metric' ? 'C' : s.locale ? 'F' : null,
        sensorCount: null,
        alarmCount: num(st.alarmCount),
        activeAlarms: num(st.alarmCount),
        status: alarmStatus(st.alarm),
        firmwareFamily: 'Version 4+ (JSON API)'
    });
}

result = rows;
