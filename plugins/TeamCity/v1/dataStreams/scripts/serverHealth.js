// /app/metrics returns Prometheus text, which the handler leaves unparsed, so read
// `response.body`. Each sample line is `name{label="value",...} number`.
const samples = [];
for (const line of String(response.body || '').split('\n')) {
    const match = /^([A-Za-z_:][\w:]*)(?:\{(.*)\})?\s+(\S+)/.exec(line.trim());
    if (!match || line.startsWith('#')) {
        continue;
    }
    const labels = {};
    for (const [, key, value] of (match[2] || '').matchAll(/(\w+)="((?:[^"\\]|\\.)*)"/g)) {
        labels[key] = value;
    }
    // Older servers (TeamCity 2022.04, for one) add `_number` to some names, such as builds_running_number.
    samples.push({ name: match[1].replace(/_number$/, ''), labels, value: Number(match[3]) });
}

// A server with several nodes reports each node's samples under its `nodeId` label: one row each.
const nodeIds = [...new Set(samples.map((sample) => sample.labels.nodeId).filter(Boolean))];

result = nodeIds.map((nodeId) => {
    const ofNode = samples.filter((sample) => sample.labels.nodeId === nodeId && Number.isFinite(sample.value));
    // Sums a metric's samples that match `where`. Returns null when none are reported, because
    // experimental metrics can change between TeamCity versions.
    const sum = (name, where = () => true) => {
        const values = ofNode.filter((s) => s.name === name && where(s)).map((s) => s.value);
        return values.length ? values.reduce((total, value) => total + value, 0) : null;
    };
    const isHeap = (sample) => sample.labels.area === 'heap';
    const heapUsed = sum('jvm_memory_used_bytes', isHeap);
    // A heap pool with no limit of its own reports -1, so the heap's limit is the sum of the rest.
    const heapMax = sum('jvm_memory_max_bytes', (sample) => isHeap(sample) && sample.value >= 0);
    const percent = (value) => (value === null ? null : Math.round(value * 1000) / 10);
    const lastCleanup = sum('server_cleanup_lastFinished_finishTimestamp_milliseconds');
    return {
        nodeId,
        cpuSystem: percent(sum('cpu_usage_system')),
        cpuProcess: percent(sum('cpu_usage_process')),
        cpuCount: sum('cpu_count'),
        loadAverage: sum('system_load_average_1m'),
        heapUsed,
        heapMax,
        threads: sum('jvm_threads'),
        uptime: sum('server_uptime_milliseconds'),
        buildsQueued: sum('builds_queued'),
        buildsQueuedIncompatible: sum('build_queue_incompatible'),
        buildsRunning: sum('builds_running'),
        buildsHanging: sum('builds_hanging_count'),
        agentsConnected: sum('agents_connected_authorized'),
        agentsDisconnected: sum('agents_disconnected_authorized'),
        agentsRunningBuilds: sum('agents_running_builds'),
        agentLicensesLeft: sum('licenses_agents_left'),
        databaseConnections: sum('database_connections_active'),
        activeUsers: sum('users_active'),
        lastCleanup: lastCleanup ? new Date(lastCleanup).toISOString() : null
    };
});
