// One row per increase request. Only pending requests carry a spend_summary (the member's current
// limit and spend); it is null once a request is approved or denied. Amounts are decimal strings in
// minor units (cents for USD).
const toMajorUnits = (v) => (v == null || v === '' || isNaN(Number(v)) ? null : Number(v) / 100);
// Friendly labels are set here rather than with a column formatExpression: a formatExpression
// reads the raw column, which a tile's group renames, so grouped tiles lost every label.
const SOURCE_LABELS = { user: 'Member override', rbac_group: 'Group', seat_tier: 'Seat tier', organization: 'Organization default' };
const PERIOD_LABELS = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' };
const STATUS_LABELS = { pending: 'Pending', approved: 'Approved', denied: 'Denied' };

const actorLabel = (a) =>
    a?.type === 'user_actor'
        ? (a.name || a.email_address || a.user_id) + (a.deleted ? ' (removed)' : '')
        : a?.scoped_api_key_id ?? null;

result = (data?.data || []).map((r) => {
    const summary = r.spend_summary || {};
    const limitAmount = toMajorUnits(summary.amount);
    const spend = toMajorUnits(summary.period_to_date_spend);
    return {
        requestId: r.id,
        memberId: r.actor?.type === 'user_actor' ? r.actor.user_id : null,
        memberName: actorLabel(r.actor),
        status: STATUS_LABELS[r.status] || r.status,
        createdAt: r.created_at,
        resolvedAt: r.resolved_at ?? null,
        resolvedBy: actorLabel(r.resolved_by),
        limitAmount,
        spend,
        remaining: limitAmount == null || spend == null ? null : Math.max(limitAmount - spend, 0),
        percentUsed: limitAmount > 0 && spend != null ? (100 * spend) / limitAmount : null,
        limitSource: summary.source?.type == null ? null : SOURCE_LABELS[summary.source.type] || summary.source.type,
        limitSourceDetail: summary.source?.seat_tier ?? summary.source?.rbac_group_id ?? null,
        period: ((p) => (p == null ? null : PERIOD_LABELS[p] || p))(r.period ?? summary.period),
        currency: summary.currency || 'USD'
    };
});
