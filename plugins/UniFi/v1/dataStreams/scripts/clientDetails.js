// The client list is filtered to the selected client. A client that has since disconnected is not
// returned (the detail endpoint would 404), so that case becomes a single "Disconnected" row built
// from the object. The uplink device is looked up with one extra request so its name can be shown.
const prop = (v) => (Array.isArray(v) ? v[0] : v);
const obj = context.objects[0] || {};
const clientId = String(prop(obj.clientId));
const client = (data.data || []).find((c) => c.id === clientId);

const plain = (mac) => (mac ? String(mac).replace(/[^0-9a-fA-F]/g, '').toUpperCase() : null);

if (!client) {
    result = [{
        name: prop(obj.name),
        clientId,
        state: 'Disconnected',
        status: 'Disconnected',
        connectionType: prop(obj.connectionType) || null,
        ipAddress: null,
        macAddress: null,
        connectedAt: null,
        connectedForSec: null,
        accessType: null,
        uplinkDeviceId: prop(obj.uplinkDeviceId) || null,
        uplinkDeviceName: null,
        uplinkDeviceSourceId: null
    }];
} else {
    let uplinkName = null;
    let uplinkSourceId = null;
    if (client.uplinkDeviceId) {
        const deviceUrl =
            `https://${url.host}/v1/connector/consoles/${prop(obj.hostId)}/proxy/network/integration/v1` +
            `/sites/${prop(obj.networkSiteId)}/devices/${client.uplinkDeviceId}`;
        try {
            const res = await fetch(deviceUrl, { headers: { 'X-API-KEY': headers['X-API-KEY'] } });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const device = await res.json();
            uplinkName = device.name || null;
            uplinkSourceId = plain(device.macAddress);
        } catch (e) {
            api.report.warning(`Could not load the uplink device (name left blank): ${e.message}`);
        }
    }

    const connectedMs = client.connectedAt ? Date.parse(client.connectedAt) : NaN;
    result = [{
        name: client.name || prop(obj.name),
        clientId: client.id,
        state: 'Connected',
        status: 'Connected',
        connectionType: client.type || null,
        ipAddress: client.ipAddress || null,
        macAddress: client.macAddress || null,
        connectedAt: client.connectedAt || null,
        connectedForSec: Number.isNaN(connectedMs) ? null : Math.max(0, Math.round((Date.now() - connectedMs) / 1000)),
        accessType: (client.access && client.access.type) || null,
        uplinkDeviceId: client.uplinkDeviceId || null,
        uplinkDeviceName: uplinkName,
        uplinkDeviceSourceId: uplinkSourceId
    }];
}
