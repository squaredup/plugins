// Nautobot list filters (tags, role, location_type) match on name, so the option value is the name itself.
result = ((data && data.results) || []).map((r) => ({
    label: r.name,
    value: r.name,
}));
