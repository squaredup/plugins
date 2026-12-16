// Supplies the health of Device Group objects ("provides": "health"), for example to colour buildings
// on a live diagram. One request lists the devices that are down (disabled devices are never in it),
// and each group's member ids come from the deviceGroupMembers import step. Down devices whose alerts
// are ignored give Warning rather than Error. Only counts are output, never device rows.
const isTrue = (v) => v === true || v === 1 || v === '1';
const down = {};
((data && data.devices) || []).forEach((d) => {
    down[String(d.device_id)] = isTrue(d.ignore) ? 'ignored' : 'alerting';
});

result = (context.objects || []).map((group) => {
    const members = [].concat(group.deviceIds === undefined || group.deviceIds === null ? [] : group.deviceIds).map(String);
    const downMembers = members.filter((id) => down[id]);
    const alerting = downMembers.filter((id) => down[id] === 'alerting');
    let state = 'success';
    if (!members.length) {
        state = 'unknown';
    } else if (alerting.length) {
        state = 'error';
    } else if (downMembers.length) {
        state = 'warning';
    }
    return {
        id: group.id,
        name: group.name,
        state: state,
        summary: members.length ? downMembers.length + ' of ' + members.length + ' devices down' : 'No member devices imported',
        devices: members.length,
        down: downMembers.length
    };
});
