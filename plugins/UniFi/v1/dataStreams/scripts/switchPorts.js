// One row per port, tagged with the device it belongs to so rows from several devices can be told apart.
// Devices without ports (access points) return no rows.
const prop = (v) => (Array.isArray(v) ? v[0] : v);
const device = context.objects[0] || {};
const deviceId = prop(device.rawId);
const deviceName = prop(device.name);

// The state columns drive status colours; link and poeStatus carry the readable labels for tables.
const linkText = { UP: 'Up', DOWN: 'Down' };
const poeText = (poe) => {
    if (!poe) return null;
    if (poe.enabled === false) return 'Off';
    return poe.state === 'UP' ? 'Powering' : poe.state === 'DOWN' ? 'Idle' : (poe.state ?? null);
};

result = ((data.interfaces && data.interfaces.ports) || []).map((p) => ({
    portName: `Port ${p.idx}`,
    deviceId,
    deviceName,
    ...p,
    link: linkText[p.state] ?? p.state ?? null,
    poeStatus: poeText(p.poe)
}));
