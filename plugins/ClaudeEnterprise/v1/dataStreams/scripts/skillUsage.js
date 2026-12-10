// One row per skill, rolled up over the timeframe. Sessions and conversations are reported per
// product, with Chat and Cowork unified usage in its own block, so each product column adds both.
// Amounts are decimal strings in minor units (cents for USD).
const sum = (...values) => {
    const present = values.filter((v) => v != null && !isNaN(Number(v)));
    return present.length ? present.reduce((total, v) => total + Number(v), 0) : null;
};
const toMajorUnits = (v) => (v == null || v === '' || isNaN(Number(v)) ? null : Number(v) / 100);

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

result = (data?.data || []).map((s) => {
    const unified = s.chat_cowork_unified_metrics || {};
    const office = Object.values(s.office_metrics || {});
    return withDimensions({
        skillName: s.skill_display_name || s.skill_name,
        shareStatus: ({ organization: 'Organization', private: 'Private', public: 'Public' })[s.share_status] ?? s.share_status ?? null,
        pluginId: s.plugin_id ?? null,
        distinctUsers: s.distinct_user_count ?? null,
        invocations: s.invocation_count ?? null,
        enables: s.enable_count ?? null,
        chatConversations: sum(
            s.chat_metrics?.distinct_conversation_skill_used_count,
            unified.chat?.distinct_conversation_skill_used_count
        ),
        claudeCodeSessions: s.claude_code_metrics?.distinct_session_skill_used_count ?? null,
        coworkSessions: sum(
            s.cowork_metrics?.distinct_session_skill_used_count,
            unified.sessions?.distinct_session_skill_used_count
        ),
        officeSessions: sum(...office.map((o) => o?.distinct_session_skill_used_count)),
        listPrice: toMajorUnits(s.attributed_list_price),
        overageSpend: toMajorUnits(s.estimated_overage_spend),
        currency: s.currency || 'USD'
    }, s);
});
