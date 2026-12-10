// One row per plugin, rolled up over the timeframe. Cowork sessions are reported both in
// cowork_metrics and, for members on Chat and Cowork unified, in their own block.
const sum = (...values) => {
    const present = values.filter((v) => v != null && !isNaN(Number(v)));
    return present.length ? present.reduce((total, v) => total + Number(v), 0) : null;
};

// Friendly labels are set here rather than with a column formatExpression: a formatExpression
// reads the raw column, which a tile's group renames, so grouped tiles lost every label.
// Product codes are turned into labels by formatting rather than a lookup table, so new
// products need no change: claude_code → Claude Code, claude_in_chrome → Claude in Chrome,
// messages_api → Messages API.
const productLabel = (p) =>
    p == null
        ? null
        : String(p)
              .split('_')
              .map((w) => (w === 'api' ? 'API' : w === 'in' ? w : w.charAt(0).toUpperCase() + w.slice(1)))
              .join(' ');

// With a breakdown, rows also carry user_id, rbac_group_id or product. The ID columns are only
// added when present: an empty ID would make the linked name lookups show "No value" text.
const withDimensions = (row, r) => {
    if (r.user_id) row.memberId = r.user_id;
    if (r.rbac_group_id) row.rbacGroupId = r.rbac_group_id;
    if (r.product) row.product = productLabel(r.product);
    return row;
};

result = (data?.data || []).map((p) => withDimensions({
    pluginName: p.plugin_name,
    pluginId: p.plugin_id ?? null,
    distinctUsers: p.distinct_user_count ?? null,
    invocations: p.invocation_count ?? null,
    installs: p.install_count ?? null,
    claudeCodeSessions: p.claude_code_metrics?.distinct_session_plugin_used_count ?? null,
    coworkSessions: sum(
        p.cowork_metrics?.distinct_session_plugin_used_count,
        p.chat_cowork_unified_metrics?.distinct_session_plugin_used_count
    )
}, p));
