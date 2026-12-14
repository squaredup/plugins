const controllerVersion = (s, name) =>
    (s.reportedState?.controllers || []).find((c) => c.name === name && c.state === 'active')?.version || null;

result = data.data.map((s) => ({
    name: s.reportedState.name,
    hostname: s.reportedState.hostname,
    id: s.id,
    sourceId: s.id,
    ipAddress: s.ipAddress || s.reportedState.ipAddrs?.[0] || '',
    timezone: s.reportedState.timezone ?? null,
    state: s.reportedState.state === 'connected' ? 'success' : 'unknown',
    releaseChannel: s.reportedState.releaseChannel ?? s.reportedState.release_channel ?? null,
    version: s.reportedState.version,
    hardware: s.reportedState.hardware?.name ?? null,
    lastStateChange: s.lastConnectionStateChange,
    latestBackup: s.latestBackupTime,
    // The console's own MAC, in the same form as the Site Manager device ID of its gateway device
    mac: s.reportedState.hardware?.mac ?? null,
    model: s.reportedState.hardware?.shortname ?? null,
    networkVersion: controllerVersion(s, 'network'),
    protectVersion: controllerVersion(s, 'protect')
}));
