// One row per connector, rolled up over the timeframe. Sessions and conversations are reported per
// product, with Chat and Cowork unified usage in its own block, so each product column adds both.
const sum = (...values) => {
    const present = values.filter((v) => v != null && !isNaN(Number(v)));
    return present.length ? present.reduce((total, v) => total + Number(v), 0) : null;
};

// Friendly labels are set here rather than with a column formatExpression: a formatExpression
// reads the raw column, which a tile's group renames, so grouped tiles lost every label.
const PRODUCT_LABELS = {
    chat: 'Chat',
    chat_cowork_unified: 'Chat and Cowork',
    claude_code: 'Claude Code',
    claude_console: 'Claude Console',
    claude_design: 'Claude Design',
    claude_in_chrome: 'Claude in Chrome',
    claude_tag: 'Claude in Slack',
    cowork: 'Cowork',
    managed_agents_api: 'Managed Agents',
    message_batches_api: 'Message Batches API',
    messages_api: 'Messages API',
    office_agent: 'Claude in Office'
};
const productLabel = (p) => (p == null ? null : PRODUCT_LABELS[p] || p);

// With a breakdown, rows also carry user_id, rbac_group_id or product. The ID columns are only
// added when present: an empty ID would make the linked name lookups show "No value" text.
const withDimensions = (row, r) => {
    if (r.user_id) row.memberId = r.user_id;
    if (r.rbac_group_id) row.rbacGroupId = r.rbac_group_id;
    if (r.product) row.product = productLabel(r.product);
    return row;
};

result = (data?.data || []).map((c) => {
    const unified = c.chat_cowork_unified_metrics || {};
    const office = Object.values(c.office_metrics || {});
    return withDimensions({
        connectorName: c.connector_display_name || c.connector_name,
        distinctUsers: c.distinct_user_count ?? null,
        readCalls: c.read_call_count ?? null,
        writeCalls: c.write_call_count ?? null,
        otherCalls: c.unclassified_call_count ?? null,
        totalCalls: sum(c.read_call_count, c.write_call_count, c.unclassified_call_count),
        chatConversations: sum(
            c.chat_metrics?.distinct_conversation_connector_used_count,
            unified.chat?.distinct_conversation_connector_used_count
        ),
        claudeCodeSessions: c.claude_code_metrics?.distinct_session_connector_used_count ?? null,
        coworkSessions: sum(
            c.cowork_metrics?.distinct_session_connector_used_count,
            unified.sessions?.distinct_session_connector_used_count
        ),
        officeSessions: sum(...office.map((o) => o?.distinct_session_connector_used_count)),
        managedAuthUsers: c.managed_auth_distinct_user_count ?? null,
        individualAuthUsers: c.individual_auth_distinct_user_count ?? null
    }, c);
});
