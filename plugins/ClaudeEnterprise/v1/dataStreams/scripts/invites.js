// Invites page by ID: each request continues after the previous page's last_id. The API still
// returns a last_id on the final page, so has_more decides when to stop.
pagingContext = data?.has_more ? context.outputPagingContext : undefined;

// Friendly labels are set here rather than with a column formatExpression: a formatExpression
// reads the raw column, which a tile's group renames, so grouped tiles lost every label.
const ROLE_LABELS = { user: 'User', managed: 'Managed', owner: 'Owner', membership_admin: 'Membership admin', primary_owner: 'Primary owner' };
const STATUS_LABELS = { pending: 'Pending', accepted: 'Accepted', expired: 'Expired', deleted: 'Withdrawn' };

result = (data?.data || []).map((i) => ({
    id: i.id,
    email: i.email,
    role: ROLE_LABELS[i.role] || i.role,
    status: STATUS_LABELS[i.status] || i.status,
    invited_at: i.invited_at,
    expires_at: i.expires_at,
    accepted_at: i.accepted_at ?? null,
    groupCount: Array.isArray(i.rbac_group_ids) ? i.rbac_group_ids.length : null
}));
