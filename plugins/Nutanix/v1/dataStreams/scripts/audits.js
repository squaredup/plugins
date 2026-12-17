// Runs once per page. Audit messages carry {placeholders} filled from the audit's own parameters,
// as events do: "Updated VM {vm_name}".
const paramValue = (value) => {
    if (!value) {
        return '';
    }
    for (const key of ['stringValue', 'intValue', 'boolValue', 'doubleValue']) {
        if (value[key] !== undefined) {
            return String(value[key]);
        }
    }
    return '';
};

const fill = (text, values) =>
    text ? text.replace(/[{]([A-Za-z0-9_]+)[}]/g, (match, name) => (values[name] !== undefined ? values[name] : match)) : null;

result = ((data && data.data) || []).map((audit) => {
    const parameters = (audit.parameters || []).map((parameter) => [parameter.paramName, paramValue(parameter.paramValue)]);
    const values = Object.fromEntries(parameters);
    const entity = audit.sourceEntity || {};
    const cluster = audit.clusterReference || {};
    const user = audit.userReference || {};
    return {
        extId: audit.extId,
        title: fill(audit.message, values),
        status: audit.status || null,
        userName: user.name || null,
        userIpAddress: user.ipAddress || null,
        entityType: entity.type || null,
        entityName: entity.name || null,
        entityExtId: entity.extId || null,
        // Only a VM links to a perspective, so the Entity column links through this ID alone.
        vmExtId: entity.type === 'vm' ? entity.extId || null : null,
        clusterExtId: cluster.extId || null,
        clusterName: cluster.name || null,
        auditType: audit.auditType || null,
        operationType: audit.operationType || null,
        // Before-and-after settings arrive as JSON strings too long to be useful in a table cell.
        details: parameters.filter(([name, value]) => value !== '' && !/^config_(before|after)$/.test(name)).map(([name, value]) => `${name}: ${value}`),
        creationTime: audit.creationTime || null
    };
});
