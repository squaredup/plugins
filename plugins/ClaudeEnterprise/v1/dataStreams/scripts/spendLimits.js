// One row per member with their effective spend limit. Amounts are decimal strings in minor units
// (cents for USD); a null amount means no limit, and "0" means no spend beyond the plan's
// included usage.
const toMajorUnits = (v) => (v == null || v === '' || isNaN(Number(v)) ? null : Number(v) / 100);
const NEAR_LIMIT_PERCENT = 80;

// Friendly labels are set here rather than with a column formatExpression: a formatExpression
// reads the raw column, which a tile's group renames, so grouped tiles lost every label.
const SOURCE_LABELS = { user: 'Member override', rbac_group: 'Group', seat_tier: 'Seat tier', organization: 'Organization default' };
const PERIOD_LABELS = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' };
// limitState drives status tiles and filters; limitStatus is the same state as readable text
const STATUS_TEXT = { ok: 'OK', near: 'Near limit', reached: 'At limit', unlimited: 'Unlimited' };

result = (data?.data || []).map((s) => {
    const actor = s.actor || {};
    const limitAmount = toMajorUnits(s.amount);
    const spend = toMajorUnits(s.period_to_date_spend);
    const unlimited = s.amount == null;
    const percentUsed = !unlimited && limitAmount > 0 && spend != null ? (100 * spend) / limitAmount : null;
    const limitState = unlimited
        ? 'unlimited'
        : percentUsed == null
          ? limitAmount === 0 && spend > 0
              ? 'reached'
              : 'ok'
          : percentUsed >= 100
            ? 'reached'
            : percentUsed >= NEAR_LIMIT_PERCENT
              ? 'near'
              : 'ok';
    return {
        memberId: actor.type === 'user_actor' ? actor.user_id : null,
        memberName:
            actor.type === 'user_actor'
                ? (actor.name || actor.email_address || actor.user_id) + (actor.deleted ? ' (removed)' : '')
                : actor.scoped_api_key_id ?? null,
        email: actor.email_address ?? null,
        limitState,
        limitStatus: STATUS_TEXT[limitState],
        unlimited,
        limitAmount,
        spend,
        remaining: unlimited || spend == null ? null : Math.max(limitAmount - spend, 0),
        percentUsed,
        limitSource: s.source?.type == null ? null : SOURCE_LABELS[s.source.type] || s.source.type,
        limitSourceDetail: s.source?.seat_tier ?? s.source?.rbac_group_id ?? null,
        period: s.period == null ? null : PERIOD_LABELS[s.period] || s.period,
        currency: s.currency || 'USD'
    };
});
