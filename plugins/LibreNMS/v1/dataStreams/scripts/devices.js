// list_devices has no paging or column selection, so with nothing chosen every device arrives in
// one response. The stream pushes what it can to the API (one status, one device, one group) and
// filters the rest here. Fields are picked explicitly: raw device rows include SNMP credentials
// (community, authpass, cryptopass), which must never reach a tile.
const first = (v) => (Array.isArray(v) ? v[0] : v);
const config = context.config || {};
const selected = (config.device || []).map((o) => String(first(o.rawId)));
const wanted = { up: 'Up', down: 'Down', disabled: 'Disabled' }[config.status] || null;

const usable = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const isTrue = (v) => v === true || v === 1 || v === '1';
const toNumber = (v) => (v === null || v === undefined || v === '' || isNaN(Number(v)) ? null : Number(v));

result = ((data && data.devices) || [])
    .filter((d) => !selected.length || selected.indexOf(String(d.device_id)) >= 0)
    .map((d) => {
        const disabled = isTrue(d.disabled);
        const up = isTrue(d.status);
        const status = disabled ? 'Disabled' : up ? 'Up' : 'Down';
        return {
            deviceId: String(d.device_id),
            name: usable(d.display) || usable(d.sysName) || d.hostname,
            status: status,
            statusText: status,
            statusReason: status === 'Down' ? usable(d.status_reason) : null,
            uptime: status === 'Up' ? toNumber(d.uptime) : null,
            hostname: usable(d.hostname),
            ipAddress: usable(d.ip) || usable(d.overwrite_ip),
            deviceType: usable(d.type),
            os: usable(d.os),
            osVersion: usable(d.version),
            hardware: usable(d.hardware),
            serial: usable(d.serial),
            location: usable(d.location),
            alertsIgnored: isTrue(d.ignore),
            lastPolled: usable(d.last_polled)
        };
    })
    .filter((r) => !wanted || r.status === wanted);
