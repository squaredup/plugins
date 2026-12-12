// Prism Central rejects $filter on the category list, so system categories (AppType, Quarantine
// and the like) are dropped here unless the tile asks for them.
const config = context.config || {};
const allTypes = config.type === 'all';

// associations holds one summary per resource type; the VM one carries the count.
const vmCountOf = (associations) =>
    (associations || []).filter((a) => a && a.resourceType === 'VM').reduce((total, a) => total + (a.count || 0), 0);

result = ((data && data.data) || [])
    .filter((category) => allTypes || category.type === 'USER')
    .map((category) => ({
        extId: category.extId,
        label: `${category.key}: ${category.value}`,
        key: category.key || null,
        value: category.value || null,
        vmCount: vmCountOf(category.associations),
        type: category.type || null,
        description: category.description || null
    }));

// A SQL tile returns nothing, without an error, when one of its tables has no rows, so a tile can ask for
// one row with every column and no ID instead. The import reads this stream too, so it's opt-in.
if (config.whenEmpty === 'emptyRow' && result.length === 0) {
    result = [{ extId: null, label: null, key: null, value: null, vmCount: null, type: null, description: null }];
}
