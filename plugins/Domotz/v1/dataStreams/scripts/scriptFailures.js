const collector = context.objects?.[0];

// "script_log" is left out because it can hold command output from the device.
result = (data || []).map((r) => ({
    timestamp: r.timestamp ?? null,
    script: r.driver_name ?? null,
    deviceId: r.device_id == null ? null : String(r.device_id),
    errorType: r.error_type ?? null,
    errorMessage: r.error_message ?? null,
    elapsed: r.elapsed_ms ?? null,
    collectorId: collector?.rawId == null ? null : String([].concat(collector.rawId)[0]),
    collectorName: collector?.name ?? null,
}));
