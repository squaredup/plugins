// Adds the console the device is waiting to be adopted by, so rows from several consoles can be told apart.
const prop = (v) => (Array.isArray(v) ? v[0] : v);
const consoleName = prop(context.objects[0]?.name);

result = (data.data || []).map((d) => ({ ...d, consoleName }));
