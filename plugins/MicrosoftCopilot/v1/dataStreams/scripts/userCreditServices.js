const label = (id) =>
    String(id ?? "")
        .replace(/([a-z])([A-Z])/g, "$1 $2")
        .replace(/^./, (c) => c.toUpperCase());

result = ((data && data.value) || []).map((s) => ({
    serviceId: s.id,
    service: label(s.id),
    credits: Number(s.consumedQuantity) || 0,
}));
