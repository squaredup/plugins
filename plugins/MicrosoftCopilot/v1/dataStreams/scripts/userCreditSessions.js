result = ((data && data.value) || []).map((s) => ({
    id: s.id,
    sessionId: s.sourceSessionId || null,
    credits: Number(s.consumedQuantity) || 0,
    firstActivity: s.firstActivityDateTime || null,
    lastActivity: s.lastActivityDateTime || null,
}));
