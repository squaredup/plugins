// Counts are built here rather than in the tile: a large estate's device list is several MB, too
// big to send to a tile row by row, but a few hundred grouped rows are small.
const config = context.config || {};
const groupBy = config.groupBy || 'status';
const usable = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const isTrue = (v) => v === true || v === 1 || v === '1';

const keyOf = (d, status) => {
    switch (groupBy) {
        case 'os':
            return usable(d.os);
        case 'deviceType':
            return usable(d.type);
        case 'location':
            return usable(d.location);
        case 'hardware':
            return usable(d.hardware);
        case 'osVersion':
            return usable(d.version);
        default:
            return status;
    }
};

const groups = {};
((data && data.devices) || []).forEach((d) => {
    const status = isTrue(d.disabled) ? 'Disabled' : isTrue(d.status) ? 'Up' : 'Down';
    const key = keyOf(d, status) || '(none)';
    const g = groups[key] || (groups[key] = { group: key, devices: 0, up: 0, down: 0, disabled: 0 });
    g.devices += 1;
    g[status.toLowerCase()] += 1;
});

result = Object.keys(groups).map((k) => {
    const g = groups[k];
    const monitored = g.up + g.down;
    g.availability = monitored ? (g.up / monitored) * 100 : null;
    return g;
});
