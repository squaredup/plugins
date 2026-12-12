// GraphQL reports filter errors as HTTP 200 with an `errors` array, which errorHandling never sees, so throw to surface them.
if (data && Array.isArray(data.errors) && data.errors.length) {
    throw new Error(data.errors.map((e) => e.message).join("; "));
}

const ds = (context.dataSources && context.dataSources[0]) || {};
const base = typeof ds.baseUrl === "string" ? ds.baseUrl.replace(/[/]+$/, "") : "";

result = ((data && data.data && data.data.racks) || []).map((rack) => {
    // A unit counts as used once, whichever face it's on. Devices without a position (in a rack but not mounted,
    // or child devices in a bay) take no space.
    const used = new Set();
    (rack.devices || []).forEach((d) => {
        if (typeof d.position !== "number") return;
        const h = (d.device_type && d.device_type.u_height) || 0;
        for (let u = d.position; u < d.position + h; u++) used.add(u);
    });
    const height = rack.u_height || 0;
    const out = Object.assign({}, rack, {
        deviceCount: (rack.devices || []).length,
        usedU: used.size,
        freeU: Math.max(height - used.size, 0),
        utilization: height ? (used.size / height) * 100 : null,
        nautobotUrl: typeof rack.url === "string" ? base + rack.url.replace(/^[/]api[/]/, "/") : null,
        tagNames: (rack.tags || []).map((t) => t && t.name).filter(Boolean),
    });
    delete out.devices;
    delete out.tags;
    delete out.url;
    return out;
});
