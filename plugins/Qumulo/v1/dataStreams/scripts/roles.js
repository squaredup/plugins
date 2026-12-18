// Qumulo returns an object keyed by role name rather than a list.
const list = Array.isArray(data) ? data : Object.entries(data || {}).map(([name, role]) => ({ name, ...(role || {}) }));

result = list.map((role) => ({
    name: role.name,
    description: role.description || '',
    privileges: (role.privileges || []).length
}));
