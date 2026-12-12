// LibreNMS's list_devices has no paging and no column selection, so every device comes back in one
// response. Pick the fields explicitly: the raw device row can include SNMP credentials
// (community, authpass, cryptopass) on older LibreNMS versions, and those must never reach a tile.
const first = (v) => (Array.isArray(v) ? v[0] : v);
const selected = ((context.config && context.config.device) || []).map((o) => String(first(o.rawId)));

// `display` can hold an unrendered display-name template (a double-brace placeholder) rather than a name.
// The literal braces are built at runtime because script files are themselves templated on deploy.
const braces = '{'.repeat(2);
const usable = (v) => (typeof v === 'string' && v.trim() && v.indexOf(braces) < 0 ? v.trim() : null);
const isTrue = (v) => v === true || v === 1 || v === '1';
const toNumber = (v) => (v === null || v === undefined || v === '' || isNaN(Number(v)) ? null : Number(v));
const toDate = (v) => (v && v !== '0000-00-00 00:00:00' ? v : null);
const locationOf = (d) => {
    if (d.location && typeof d.location === 'object') {
        return usable(d.location.location);
    }
    return usable(d.location);
};

result = ((data && data.devices) || [])
    .filter((d) => !selected.length || selected.indexOf(String(d.device_id)) >= 0)
    .map((d) => {
        const disabled = isTrue(d.disabled);
        const up = isTrue(d.status);
        return {
            deviceId: String(d.device_id),
            name: usable(d.display) || usable(d.sysName) || d.hostname,
            status: disabled ? 'Disabled' : up ? 'Up' : 'Down',
            statusReason: disabled || up ? null : usable(d.status_reason),
            uptime: up ? toNumber(d.uptime) : null,
            hostname: d.hostname || null,
            sysName: usable(d.sysName),
            ipAddress: usable(d.ip) || usable(d.overwrite_ip),
            deviceType: usable(d.type),
            os: usable(d.os),
            osVersion: usable(d.version),
            hardware: usable(d.hardware),
            serial: usable(d.serial),
            location: locationOf(d),
            alertsIgnored: isTrue(d.ignore),
            lastPolled: toDate(d.last_polled),
            lastDiscovered: toDate(d.last_discovered)
        };
    });
