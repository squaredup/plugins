// Adds a link to the device's page in Catalyst Center. The server address comes from the request URL,
// so it matches whatever the user entered. Per-row, so safe on every page.
const server = urlIn.split("/dna/")[0];
result = (data?.response ?? []).map((device) => ({
    ...device,
    catalystCenterLink: `${server}/dna/provision/devices/inventory/device-details?deviceId=${encodeURIComponent(device.id)}`
}));
