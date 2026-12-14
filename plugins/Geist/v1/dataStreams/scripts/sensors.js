// One row per sensor device (the Watchdog's own sensor board and each remote sensor),
// with its main readings as columns.
// Version 3 firmware answers /data.xml; version 4 and later answers /api/dev (JSON).
// The parsing helpers are repeated in each script because scripts can't import each other:
// keep them in step with unit.js, readings.js and alarms.js.

// --- Legacy XML helpers -------------------------------------------------------------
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
// --- Normalised sensors and measurements (shared with readings.js) -------------------
const TYPE_LABELS = { temperature: 'Temperature', humidity: 'Humidity', dewpoint: 'Dew Point', airflow: 'Airflow', analog: 'Analog Input' };
const typeLabel = (t) =>
    TYPE_LABELS[t] ||
    String(t || '')
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/^./, (c) => c.toUpperCase());
const legacyType = (key) => {
    if (/^Temp[CF]$/.test(key)) {
        return 'temperature';
    }
    if (/^DewPt[CF]$/.test(key)) {
        return 'dewpoint';
    }
    if (/^IO\d+$/.test(key)) {
        return 'analog';
    }
    return key.toLowerCase();
};
// Returns [{ sensor, measurements: [...] }] for either firmware.
const collectSensors = (doc) => {
    const out = [];
    if (doc.server) {
        const tempUnit = String(doc.server.tempunit || 'F').toUpperCase();
        for (const dev of doc.devices) {
            const keys = new Set(dev.fields.map((f) => f.key));
            const devAlarms = doc.alarms.filter((a) => a['device-id'] === dev.id);
            const measurements = [];
            dev.fields.forEach((f, i) => {
                const key = f.key || `field${i}`;
                // Each temperature comes in both units (TempC/TempF): keep the one the Watchdog displays.
                const unitMatch = key.match(/^(Temp|DewPt)([CF])$/);
                if (unitMatch && unitMatch[2] !== tempUnit && keys.has(unitMatch[1] + tempUnit)) {
                    return;
                }
                const type = legacyType(key);
                const fieldAlarms = devAlarms.filter((a) => a.field === key).map((a) => legacyAlarmStatus(a.status));
                const label = String(f.niceName || '').replace(/\s*\([CF]\)\s*$/, '').trim();
                measurements.push({
                    readingId: `${dev.id}/${key}`,
                    entity: null,
                    measurement: label || (type === 'analog' ? key : typeLabel(type)),
                    measurementType: type,
                    value: num(f.value),
                    units: unitMatch ? unitMatch[2] : type === 'humidity' ? '%' : null,
                    available: dev.available !== '0',
                    status: fieldAlarms.find((s) => s !== 'OK') || (fieldAlarms.length ? 'OK' : null)
                });
            });
            const tripped = devAlarms.some((a) => legacyAlarmStatus(a.status) !== 'OK');
            out.push({
                sensor: {
                    sensorId: dev.id,
                    name: dev.name || dev.id,
                    sensorType: dev.type || null,
                    status: dev.available === '0' ? 'Unavailable' : tripped ? 'Tripped' : 'OK'
                },
                measurements
            });
        }
    } else {
        const devices = (data && data.data) || {};
        for (const id of Object.keys(devices)) {
            const dev = devices[id] || {};
            const measurements = [];
            const entities = dev.entity || {};
            for (const ek of Object.keys(entities)) {
                const ent = entities[ek] || {};
                const ms = ent.measurement || {};
                for (const mk of Object.keys(ms)) {
                    const m = ms[mk] || {};
                    const type = String(m.type || 'value');
                    measurements.push({
                        readingId: `${id}/entity/${ek}/measurement/${mk}`,
                        entity: ent.label || ent.name || null,
                        measurement: typeLabel(type),
                        measurementType: type,
                        value: num(m.value),
                        units: m.units || (type === 'humidity' ? '%' : null),
                        available: m.state !== 'unavailable',
                        status: alarmStatus(m.alarm)
                    });
                }
            }
            const analogs = dev.analog || {};
            for (const ak of Object.keys(analogs)) {
                const an = analogs[ak] || {};
                measurements.push({
                    readingId: `${id}/analog/${ak}`,
                    entity: null,
                    measurement: an.label || an.name || `Analog ${ak}`,
                    measurementType: 'analog',
                    value: num(an.value),
                    units: an.units || null,
                    available: an.state !== 'unavailable',
                    status: alarmStatus(an.alarm)
                });
            }
            const devStatus = alarmStatus(dev.alarm);
            let status = devStatus;
            if (dev.state === 'unavailable') {
                status = 'Unavailable';
            } else if (devStatus === 'OK' && dev.state === 'degraded') {
                status = 'Degraded';
            }
            out.push({
                sensor: {
                    sensorId: id,
                    name: dev.label || dev.name || id,
                    sensorType: dev.type || null,
                    status
                },
                measurements
            });
        }
    }
    return out;
};
// -------------------------------------------------------------------------------------

const doc = parseLegacy();
const problem = doc.server ? null : jsonError();

if (problem) {
    api.report.error(problem);
}

result = problem
    ? []
    : collectSensors(doc).map(({ sensor, measurements }) => {
          const first = (type) => measurements.find((m) => m.measurementType === type && m.value !== null);
          const temp = first('temperature');
          const humidity = first('humidity');
          const dewPoint = first('dewpoint');
          const airflow = first('airflow');
          return {
              ...sensor,
              temperature: temp ? temp.value : null,
              temperatureUnit: temp ? temp.units : null,
              humidity: humidity ? humidity.value : null,
              dewPoint: dewPoint ? dewPoint.value : null,
              airflow: airflow ? airflow.value : null,
              measurementCount: measurements.length
          };
      });
