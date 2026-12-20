// The Global site has no nameHierarchy, so give it its name: imported objects need one. Per-row,
// so safe on every page.
result = (data?.response ?? []).map((site) => ({ ...site, nameHierarchy: site.nameHierarchy || site.name }));
