// Cost rows arrive one per time bucket and group-by combination, with the dimensions in `group`
// and amounts as decimal strings in minor units (cents for USD).
//
// The API caps each request at 31 days, so longer timeframes are read as consecutive windows.
// Each window's pages come first (the API's next_page cursor, with has_more marking the last
// page); then the next window's URL is handed to the platform as the next page, until the end of
// the timeframe or now. A cursor only works with the query that issued it, so it is dropped
// when the window moves on.
// The stream's paging.in path is never used as a URL: this script always sets pagingContext.
const WINDOW = 31 * 86400000;
const nextRequest = (() => {
    const current = new URL(url.href);
    if (data?.has_more && data?.next_page) {
        current.searchParams.set('page', data.next_page);
        return current.href;
    }
    const windowEnd = Date.parse(current.searchParams.get('ending_at'));
    const limit = Math.min(Date.parse(context.timeframe.end), Date.now());
    // Data lands hours after use, so a gap of under an hour at the end isn't worth a request
    if (!(limit - windowEnd > 3600000)) {
        return undefined;
    }
    current.searchParams.delete('page');
    current.searchParams.set('starting_at', new Date(windowEnd).toISOString());
    current.searchParams.set('ending_at', new Date(Math.min(windowEnd + WINDOW, limit)).toISOString());
    return current.href;
})();
pagingContext = nextRequest;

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
const COST_TYPE_LABELS = { tokens: 'Tokens', web_search: 'Web search', code_execution: 'Code execution', session_usage: 'Session usage' };
const TOKEN_TYPE_LABELS = {
    uncached_input_tokens: 'Input',
    cache_read_input_tokens: 'Cache read',
    'cache_creation.ephemeral_5m_input_tokens': 'Cache write (5m)',
    'cache_creation.ephemeral_1h_input_tokens': 'Cache write (1h)',
    output_tokens: 'Output'
};

const actorLabel = (a) => {
    switch (a?.type) {
        case 'user_actor':
            return (a.name || a.email_address || a.user_id) + (a.deleted ? ' (removed)' : '');
        case 'service_account_actor':
            return a.service_account_id;
        case 'api_actor':
            return a.api_key_id;
        case 'federated_actor':
            return [a.provider?.type, a.subject].filter(Boolean).join(': ') || 'Federated identity';
        default:
            return null;
    }
};

result = (data?.data || []).map((r) => {
    const g = r.group || {};
    const row = {
        starting_at: r.starting_at,
        ending_at: r.ending_at,
        amount: toMajorUnits(r.cost?.amount),
        listAmount: toMajorUnits(r.cost?.list_amount),
        currency: r.cost?.currency || 'USD',
        model: g.model ?? null,
        product: productLabel(g.product),
        memberName: actorLabel(g.actor),
        actorType: g.actor_type ?? null,
        contextWindow: g.context_window ?? null,
        speed: g.speed ?? null,
        costType: g.cost_type == null ? null : COST_TYPE_LABELS[g.cost_type] || g.cost_type,
        tokenType: g.token_type == null ? null : TOKEN_TYPE_LABELS[g.token_type] || g.token_type,
        dataRefreshedAt: data.data_refreshed_at ?? null
    };
    // ID columns are only added when present: an empty ID would make the linked
    // group-name lookup show "No value" text instead of a blank cell.
    if (g.actor?.type === 'user_actor' && g.actor.user_id) {
        row.memberId = g.actor.user_id;
    }
    if (g.rbac_group_id) {
        row.rbacGroupId = g.rbac_group_id;
    }
    return row;
});
