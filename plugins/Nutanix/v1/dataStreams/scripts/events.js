// Shared by Events and VM Anomalies. Runs once per page, so every rule here looks at a single event.
const object = (context.objects || [])[0] || {};
const objectId = [].concat(object.rawId)[0];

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

const paramsOf = (event) => {
    const values = {};
    for (const parameter of event.parameters || []) {
        values[parameter.paramName] = paramValue(parameter.paramValue);
    }
    return values;
};

// Text carries {placeholders} that are filled from the event's own parameters.
const fill = (text, values) =>
    text ? text.replace(/[{]([A-Za-z0-9_]+)[}]/g, (match, name) => (values[name] !== undefined ? values[name] : match)) : null;

// Prism Central can filter events by their source but not by the entities they affect. Events
// filters by source on the server, so every row it gets is the object's own. VM anomaly events
// name the cluster as their source and carry the VM's ID only in the vm_uuid parameter, so VM
// Anomalies fetches every anomaly and keeps the ones whose *_uuid parameters name this object.
const matchesObject = (event, values) => {
    if (!objectId) {
        return true;
    }
    const ids = [
        event.sourceEntity && event.sourceEntity.extId,
        ...(event.affectedEntities || []).map((entity) => entity && entity.extId),
        ...Object.keys(values)
            .filter((name) => /_uuid$/.test(name))
            .map((name) => values[name])
    ];
    return ids.includes(objectId);
};

// Events have no title field. Anomalies carry one in their parameters; otherwise the event type
// is spelled out, so VmRecoveryPointSuccessAudit reads "Vm Recovery Point Success".
const titleOf = (event, values) => {
    if (values.title) {
        return fill(values.title, values);
    }
    return event.eventType
        ? event.eventType
              .replace(/Audit$/, '')
              .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
              .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
        : null;
};

const numberOf = (value) => (value ? [value.intValue, value.doubleValue, value.longValue].find((n) => typeof n === 'number') : undefined);
const formatValue = (n, unit) => {
    if (typeof n !== 'number') {
        return null;
    }
    // ppm is parts per million, so 10,000 ppm is 1%.
    return unit === 'ppm' ? `${Math.round(n / 1000) / 10}%` : `${n.toLocaleString('en-US')}${unit ? ' ' + unit : ''}`;
};

// Anomaly events have the message "None"; their metric and expected band say what happened.
const metricText = (event, values) => {
    const detail = (event.metricDetails || [])[0];
    if (!detail) {
        return null;
    }
    const name = detail.metricDisplayName || detail.metricName || 'Metric';
    const actual = formatValue(numberOf(detail.metricValue), detail.unit);
    // The unit is shown once, after the upper bound: "expected 0 to 738 iops".
    const lower = detail.unit === 'ppm' ? formatValue(Number(values.lower_bound), 'ppm') : formatValue(Number(values.lower_bound));
    const upper = formatValue(Number(values.upper_bound), detail.unit);
    const threshold = formatValue(numberOf(detail.thresholdValue), detail.unit);
    const band = values.lower_bound !== undefined && values.upper_bound !== undefined ? `expected ${lower} to ${upper}` : threshold ? `threshold ${threshold}` : null;
    return [name, actual, band && `(${band})`].filter(Boolean).join(' ');
};

result = ((data && data.data) || [])
    .map((event) => ({ event, values: paramsOf(event) }))
    .filter(({ event, values }) => matchesObject(event, values))
    .map(({ event, values }) => {
        const source = event.sourceEntity || {};
        const message = fill(event.message, values);
        const metric = metricText(event, values);
        return {
            extId: event.extId,
            title: titleOf(event, values),
            message: message && message !== 'None' ? message : metric,
            eventType: event.eventType || null,
            classifications: event.classifications || [],
            sourceEntityType: source.type || null,
            sourceEntityName: source.name || null,
            sourceEntityExtId: source.extId || null,
            affected: (event.affectedEntities || [])
                .map((entity) => entity && entity.name)
                .filter(Boolean)
                .join(', ') || null,
            clusterExtId: event.clusterUUID || event.sourceClusterUUID || null,
            clusterName: event.clusterName || null,
            metric,
            creationTime: event.creationTime || null,
            // The UTC date, so tiles can count events per day by grouping on it.
            day: event.creationTime ? String(event.creationTime).slice(0, 10) : null
        };
    });
