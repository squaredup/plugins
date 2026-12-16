// list_devices can't page or select columns, so a large estate's whole device list arrives in one
// response (2,500 devices is about 4 MB). Keep the import rows to the mapped fields only, so the
// formatted result stays under SquaredUp's 6 MB limit. Picking fields explicitly also keeps the raw
// row's SNMP credentials (community, authpass, cryptopass) out of the graph.
const usable = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

result = ((data && data.devices) || []).map((d) => ({
    deviceId: String(d.device_id),
    name: usable(d.display) || usable(d.sysName) || d.hostname,
    hostname: usable(d.hostname),
    ipAddress: usable(d.ip) || usable(d.overwrite_ip),
    deviceType: usable(d.type),
    os: usable(d.os),
    osVersion: usable(d.version),
    hardware: usable(d.hardware),
    serial: usable(d.serial),
    location: usable(d.location)
}));
