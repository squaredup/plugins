result = (data || []).map((e) => ({
    timestamp: e.timestamp ?? null,
    type: e.type ?? null,
    oldIp: e.details?.old_ip || [],
    newIp: e.details?.new_ip || [],
}));
