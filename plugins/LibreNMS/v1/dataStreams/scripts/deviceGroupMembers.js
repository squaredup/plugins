// Re-emits the group with its member device ids. The group's other properties are copied from the
// object so this step writes the same values as the deviceGroups step.
const first = (v) => (Array.isArray(v) ? v[0] : v);
const group = (context.objects && context.objects[0]) || {};
result = [
    {
        id: String(group.rawId),
        name: group.name,
        description: first(group.description) || null,
        membership: first(group.membership) || null,
        deviceIds: ((data && data.devices) || []).map((d) => String(d.device_id))
    }
];
