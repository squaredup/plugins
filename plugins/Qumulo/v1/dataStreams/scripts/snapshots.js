result = (data?.entries || []).map((s) => ({
    id: s.id,
    name: s.name,
    path: s.source_file_path || null,
    policyId: s.policy_id ?? null,
    policyName: s.policy_name || null,
    created: s.timestamp || null,
    expires: s.expiration || null,
    locked: Boolean(s.lock_key)
}));

// A SQL tile returns nothing at all if any table in it is empty, so a join can ask for one blank row.
if (context.config.blankRowWhenEmpty && !result.length) {
    result = [{ id: null, name: null, path: null, policyId: null, policyName: null, created: null, expires: null, locked: null }];
}
