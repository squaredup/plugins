// The v4 API only has storage container stats per container, one request each, which runs past the
// connector timeout on a Prism Central with dozens of containers (87 took over 26 s through a relay
// agent). The v3 groups API returns the latest value of each metric for every container in one
// request (about 1.3 s for 92). Each attribute comes back as { name, values: [{ time, values: [string] }] }.
const toGiB = (v) => v / 1073741824;
const toTiB = (v) => v / 1099511627776;
const ratio = (v) => v / 1e6;

const groups = (data && data.group_results) || [];
const entities = groups.flatMap((group) => group.entity_results || []);

result = entities.map((entity) => {
    // Values come newest first. With a days-ago window, the newest value in it is the snapshot.
    const attributes = {};
    const times = {};
    for (const attribute of entity.data || []) {
        const latest = (attribute.values || [])[0];
        attributes[attribute.name] = latest && latest.values && latest.values.length ? latest.values[0] : null;
        times[attribute.name] = latest ? latest.time : null;
    }
    const number = (name, convert) => {
        const v = attributes[name];
        return v === null || v === undefined || v === '' || isNaN(Number(v)) ? null : convert(Number(v));
    };
    const name = attributes.container_name;
    const cluster = attributes.cluster_name;
    const usedTiB = number('storage.usage_bytes', toTiB);
    const capacityTiB = number('storage.capacity_bytes', toTiB);
    const sampled = times['storage.usage_bytes'];
    return {
        // When the usage value was recorded (microseconds since the epoch).
        timestamp: typeof sampled === 'number' ? new Date(sampled / 1000).toISOString() : null,
        containerExtId: entity.entity_id,
        // Matches the imported object's label, which carries the cluster because names such as
        // "default" repeat across clusters.
        containerName: cluster ? cluster + ' / ' + name : name,
        clusterExtId: attributes.cluster || null,
        clusterName: cluster || null,
        usagePercent: usedTiB !== null && capacityTiB ? (usedTiB / capacityTiB) * 100 : null,
        usedTiB,
        freeTiB: number('storage.free_bytes', toTiB),
        capacityTiB,
        // A saving ratio in parts per million: 1,500,000 means 1.5:1. Zero means no data yet.
        dataReductionRatio: number('data_reduction.saving_ratio_ppm', (v) => (v > 0 ? ratio(v) : null)),
        dataReductionSavedTiB: number('data_reduction.saved_bytes', toTiB),
        snapshotReclaimableGiB: number('storage.snapshot_reclaimable_bytes', toGiB)
    };
});
