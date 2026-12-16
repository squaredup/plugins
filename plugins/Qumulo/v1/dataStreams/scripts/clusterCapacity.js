// Qumulo returns byte counts as strings, so convert them before doing any arithmetic.
const toNumber = (v) => (v === undefined || v === null || v === '' ? null : Number(v));

const total = toNumber(data?.total_size_bytes);
const available = toNumber(data?.free_size_bytes);
const used = total === null || available === null ? null : total - available;

result = [
    {
        total,
        used,
        available,
        snapshots: toNumber(data?.snapshot_size_bytes),
        usedPercent: used === null || !total ? null : (used / total) * 100
    }
];
