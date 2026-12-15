// The two project endpoints differ slightly: the new projects experience reports sessions, a
// status and attributed spend, classic projects report conversations. Both map to one row shape.
// Amounts are decimal strings in minor units (cents for USD).
const toMajorUnits = (v) => (v == null || v === '' || isNaN(Number(v)) ? null : Number(v) / 100);

result = (data?.data || []).map((p) => {
    const creator = p.created_by || {};
    return {
        projectId: p.project_id,
        projectName: p.project_name || '(private or unnamed)',
        status: ({ active: 'Active', archived: 'Archived' })[p.project_status] ?? p.project_status ?? null,
        createdById: creator.user_id ?? creator.id ?? null,
        createdBy: creator.email_address ?? null,
        createdAt: p.created_at ?? null,
        distinctUsers: p.distinct_user_count ?? null,
        messages: p.message_count ?? null,
        sessions: p.distinct_session_count ?? p.distinct_conversation_count ?? null,
        listPrice: toMajorUnits(p.attributed_list_price),
        overageSpend: toMajorUnits(p.estimated_overage_spend),
        currency: p.currency || 'USD'
    };
});
