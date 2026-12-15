// Members page by ID: each request continues after the previous page's last_id. The API still
// returns a last_id on the final page, so has_more decides when to stop.
pagingContext = data?.has_more ? context.outputPagingContext : undefined;

// Friendly labels are set here rather than with a column formatExpression: a formatExpression
// reads the raw column, which a tile's group renames, so grouped tiles lost every label.
const ROLE_LABELS = { user: 'User', managed: 'Managed', owner: 'Owner', membership_admin: 'Membership admin', primary_owner: 'Primary owner' };

result = (data?.data || []).map((u) => ({
    id: u.id,
    memberName: u.name || u.email,
    email: u.email,
    role: ROLE_LABELS[u.role] || u.role,
    added_at: u.added_at
}));
