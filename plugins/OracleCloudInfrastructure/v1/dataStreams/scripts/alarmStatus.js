// Alarm status rows carry no region, because each request only covers the region it
// was sent to. Add the region from the object this request was scoped to: a Region's
// own id, or a resource's region property. Then keep only the statuses picked in the
// tile (all of them when none are picked).
const first = (value) => [].concat(value ?? [])[0];
const scope = context.objects?.[0];
const region = first(scope?.region) ?? first(scope?.rawId);

const wanted = new Set(
    [].concat(context.config?.statuses ?? []).map((s) => (s && s.value) || s).filter(Boolean)
);

result = (Array.isArray(data) ? data : [])
    .filter((alarm) => wanted.size === 0 || wanted.has(alarm.status))
    .map((alarm) => ({ ...alarm, region }));
