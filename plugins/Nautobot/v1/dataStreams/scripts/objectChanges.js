// Each change carries full before/after snapshots of the object (object_data, object_data_v2), and Nautobot has no
// field selection, so a page of changes can exceed the response size limit. Keep only the fields the stream shows.
result = ((data && data.results) || []).map((c) => ({
    id: c.id,
    time: c.time,
    user_name: c.user_name,
    action: c.action && c.action.label,
    changed_object_type: c.changed_object_type,
    changed_object_id: c.changed_object_id,
    object_repr: c.object_repr,
    change_context: c.change_context,
    change_context_detail: c.change_context_detail,
    request_id: c.request_id,
    link: typeof c.url === "string" ? c.url.replace("/api/", "/") : null,
}));

// "Latest 1,000 changes only": Nautobot lists changes newest first, so the first page is the latest 1,000. Ending paging
// here keeps a Recent Changes table inside the tile's time limit on busy instances.
if (context && context.config && context.config.latestOnly) {
    pagingContext = undefined;
}
