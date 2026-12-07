import { findColumn, getColumnTitle, isKnownColumn } from './columns.mjs';

const MAX_TABLE_COLUMNS = 50;
const MAX_HIDDEN_COLUMNS = 100;

const isSet = (value) => value !== undefined && value !== null && value !== '' && value !== 'auto' && value !== 'none';

/** Wraps a Handlebars template so the platform's install-time templating leaves it for SmartViz to resolve. */
export const toRawTemplate = (template) => `{{{{raw}}}}${template}{{{{/raw}}}}`;

/**
 * A Handlebars reference to a column. A name with dots or brackets (`status[Expanded].rawState`) would read as a
 * path, so it is looked up by its whole name instead.
 */
const toTemplateReference = (name) =>
    /^[A-Za-z_$][\w$]*$/u.test(name) ? `{{${name}}}` : `{{lookup this ${JSON.stringify(name)}}}`;

/** A link label naming one column, `{{column.name}}`, as written or wrapped in `{{{{raw}}}}` for install-time templating. */
const COLUMN_REFERENCE = /^(?:\{\{\{\{raw\}\}\}\})?\{\{\s*column\.([^}\s]+)\s*\}\}(?:\{\{\{\{\/raw\}\}\}\})?$/u;

/**
 * Picks the richTable renderer that shows a column the way the classic table did. Text, date and status
 * renderers show the shape-formatted value, so units and decimals carry over unchanged. Classic shows a state as
 * a dot alone, with the state and any raw value in its tooltip; a table that shows the raw value lists its
 * `<name>[Expanded].rawState` column as well.
 */
const toRenderer = (column) => {
    switch (column?.shapeName) {
        case 'state':
            return { type: 'status', showLabel: false };
        case 'date':
            return { type: 'date' };
        case 'url': {
            const labelField = COLUMN_REFERENCE.exec(String(column.shapeConfig?.label ?? ''))?.[1];

            return labelField ? { type: 'link', labelField } : { type: 'link' };
        }
        default:
            return { type: 'text' };
    }
};

/**
 * The columns a classic table shows, in order. Classic shows every column that isn't hidden: a `hiddenColumns`
 * list decides that outright, and without one the stream's own `visible` flags do. `columnOrder` only orders
 * them; the columns it leaves out follow in stream order. Names the data no longer has are dropped. When the
 * stream does not declare its full column list, an uncustomised table is left `isAutomatic` for SmartViz to
 * find its columns in the data, as classic does. So is an uncustomised SQL table, whose select list names its
 * columns but not their shapes, and a table that hides columns the data has beyond the stream's list, or shows
 * none the stream declares, with `hiddenNames` to hide. Any other customised table lists the columns it can
 * name, so any the stream doesn't declare, which classic shows after them, are left out.
 */
const getShownColumnNames = (classicConfig, tileColumns, notes) => {
    const { columns, isComplete, source } = tileColumns;
    const hasHiddenList = Array.isArray(classicConfig.hiddenColumns);
    const hiddenColumns = new Set(hasHiddenList ? classicConfig.hiddenColumns : []);
    const columnOrder = Array.isArray(classicConfig.columnOrder) ? classicConfig.columnOrder : [];
    const isCustomised =
        hiddenColumns.size > 0 || columnOrder.length > 0 || Object.keys(classicConfig.columnDisplayNames ?? {}).length > 0;

    if ((!isComplete || source === 'sql') && !isCustomised) {
        return { isAutomatic: true };
    }

    /**
     * A column the stream doesn't declare is only known from `columnOrder`, and shows unless hidden. Classic's
     * editor saves every column it shows into `columnOrder`, so a column the stream hides that isn't there was
     * added or hidden after the tile was saved: it stays hidden, as the editor would have hidden it.
     */
    const isShown = (name) => {
        const column = findColumn(columns, name);

        if (!hasHiddenList) {
            return column ? column.isVisible : !isComplete;
        }

        return !hiddenColumns.has(name) && (!column || column.isVisible || columnOrder.includes(name));
    };
    const shownNames = columns.filter((column) => isShown(column.name)).map((column) => column.name);
    const orderedNames = columnOrder.filter((name) => isShown(name) && (!isComplete || findColumn(columns, name)));
    const allNames = [...orderedNames, ...shownNames.filter((name) => !orderedNames.includes(name))];

    /**
     * More declared columns than a SmartViz table holds is usually a stream declaring far more than the data has;
     * `columnOrder`, the columns classic showed when the tile was saved, is the list then.
     */
    const isOverCap = allNames.length > MAX_TABLE_COLUMNS && orderedNames.length > 0 && orderedNames.length <= MAX_TABLE_COLUMNS;
    const names = isOverCap ? orderedNames : allNames;

    if (isOverCap) {
        notes.push(`lists the ${orderedNames.length} columns classic saved; ${allNames.length - orderedNames.length} more declared columns are left out`);
    }

    /** A column the stream already hides needs no entry. */
    const namesToHide = [...hiddenColumns].filter((name) => findColumn(columns, name)?.isVisible !== false);

    /**
     * A table that hides a column the stream doesn't declare was saved against data holding more columns than
     * the stream names, and classic shows the rest of them, as it does the columns a stream's shown pattern adds;
     * one that shows no declared column shows only those. Each stays automatic and hides classic's list, as
     * listing would leave those columns out. Otherwise the data holds only declared columns, and listing them
     * keeps classic's order.
     */
    const isDeclared = (name) => Boolean(findColumn(columns, name)) || name.includes('[Expanded]');
    const hasUndeclaredColumns =
        tileColumns.hasExtraColumns || [...hiddenColumns].some((name) => !isDeclared(name)) || !names.some(isDeclared);

    /** A table that renames a column it shows was curated to those columns, and an automatic one can't rename. */
    const hasRenamedColumn = names.some((name) => Boolean(classicConfig.columnDisplayNames?.[name]));

    /**
     * Classic's editor saves every column it shows into `columnOrder`, so a table with one lists those columns
     * outright, undeclared ones included, which keeps classic's order and columns: an automatic table would show
     * them in the data's order, beside any the data adds.
     */
    const hasColumnOrder = columnOrder.some((name) => !hiddenColumns.has(name));

    if (
        !isComplete &&
        hasUndeclaredColumns &&
        !hasRenamedColumn &&
        !hasColumnOrder &&
        hiddenColumns.size > 0 &&
        namesToHide.length <= MAX_HIDDEN_COLUMNS
    ) {
        return { isAutomatic: true, hiddenNames: namesToHide };
    }

    const staleNames = isComplete ? columnOrder.filter((name) => !hiddenColumns.has(name) && !findColumn(columns, name)) : [];

    if (staleNames.length > 0) {
        notes.push(`dropped column(s) the tile no longer has: ${staleNames.join(', ')}`);
    }

    if (!isComplete) {
        notes.push('the stream does not declare every column, so columns classic shows beyond these are not listed');
    }

    return { names };
};

const getRowLinkField = (classicConfig) => {
    const rowLink = classicConfig.rowLinkColumnName;
    const field = typeof rowLink === 'string' ? rowLink : rowLink?.value;

    return field && field !== 'None' ? field : undefined;
};

/** Converts a classic `data-stream-table` config to a richTable spec. */
export const toRichTable = (classicConfig, tileColumns) => {
    const notes = [];
    const { names, isAutomatic, hiddenNames = [], blockedReason } = getShownColumnNames(classicConfig, tileColumns, notes);

    if (blockedReason) {
        return { blockedReason };
    }

    const rowLinkField = getRowLinkField(classicConfig);
    const style = {
        ...(classicConfig.transpose === true && { richTableTranspose: true }),
        ...(rowLinkField && isKnownColumn(tileColumns, rowLinkField) && { richTableRowLinkField: rowLinkField }),
        ...(hiddenNames.length > 0 && { richTableHiddenColumns: hiddenNames })
    };
    const withStyle = (encoding) => ({ chartType: 'richTable', encoding, ...(Object.keys(style).length > 0 && { style }) });

    if (isAutomatic) {
        const shownNote = hiddenNames.length > 0 ? 'shows every column the data has but the ones classic hides' : 'shows every column the data has, as classic does';

        return { spec: withStyle({}), notes: [...notes, shownNote] };
    }

    if (names.length === 0) {
        return { blockedReason: 'no columns to show' };
    }

    if (names.length > MAX_TABLE_COLUMNS) {
        return { blockedReason: `shows ${names.length} columns; a SmartViz table holds at most ${MAX_TABLE_COLUMNS}` };
    }

    const { columns } = tileColumns;
    const displayNameOverrides = classicConfig.columnDisplayNames ?? {};
    const undeclaredNames = names.filter((name) => !findColumn(columns, name));

    if (undeclaredNames.length > 0) {
        notes.push(`header and renderer inferred for undeclared column(s): ${undeclaredNames.join(', ')}`);
    }

    return {
        spec: withStyle({
            columns: names.map((name) => ({
                field: name,
                title: getColumnTitle(columns, name, displayNameOverrides),
                renderer: toRenderer(findColumn(columns, name))
            }))
        }),
        notes
    };
};

const toNominalChannel = (field) => ({ field, type: 'nominal' });

/**
 * A configured column if the tile still has it, otherwise the first column `fallback` finds. Classic blocks
 * resolve a missing state or link column the same way.
 */
const resolveColumn = (tileColumns, configured, fallback, label, notes) => {
    if (isSet(configured) && isKnownColumn(tileColumns, configured)) {
        return configured;
    }

    if (isSet(configured)) {
        notes.push(`${label} column ${configured} no longer exists`);
    }

    return tileColumns.columns.find(fallback)?.name;
};

/**
 * Converts a classic `data-stream-blocks` config to a statusGrid spec. Classic fits its columns to the number of
 * blocks (up to 3) where SmartViz always uses 3, so a tile scoped to a variable that selects one object, which
 * shows one block, gets one column.
 */
/**
 * Whether a tile's variable usually selects one object, as a tile scoped to the dashboard's object does. A variable
 * the plugin's scopes default to all objects opens on many.
 */
const isSingleObjectVariable = (tileConfig, variablesByName) => {
    const reference = /\{\{\s*variables\.\[?([^}\]]+?)\]?\s*\}\}/u.exec(String(tileConfig.scope?.variable ?? ''))?.[1];

    if (!reference) {
        return false;
    }

    const variable = variablesByName?.get(reference);

    return variable?.default !== 'all';
};

export const toStatusGrid = (classicConfig, tileColumns, tileConfig = {}, { variablesByName } = {}) => {
    const notes = [];

    const labelField = resolveColumn(tileColumns, classicConfig.labelColumn, (column) => column.role === 'label', 'label', notes);

    if (!labelField) {
        notes.push('label column left for SmartViz to pick, as classic does');
    }

    const statusField =
        classicConfig.stateColumn === 'none'
            ? undefined
            : resolveColumn(tileColumns, classicConfig.stateColumn, (column) => column.shapeName === 'state', 'state', notes);

    /**
     * Classic draws blocks with no state in grey, and so does a status grid with no status, unless the data has a
     * state column it can take.
     */
    if (!statusField) {
        const stateColumn = tileColumns.columns.find((column) => column.isVisible && column.shapeName === 'state');

        notes.push(
            stateColumn
                ? `blocks are coloured by ${stateColumn.name}, which SmartViz finds for a grid with no status; classic draws them grey`
                : 'blocks have no state, so they are grey, as classic draws them'
        );
    }

    const isUrlColumn = (column) => column.role === 'link' || column.shapeName === 'url';
    const configuredLinkField = resolveColumn(tileColumns, classicConfig.linkColumn, isUrlColumn, 'link', notes);
    const configuredLinkColumn = configuredLinkField && findColumn(tileColumns.columns, configuredLinkField);

    /**
     * A SmartViz link opens the column's text as a URL. Classic links a block to the object behind a column that
     * isn't a URL, which SmartViz does without a link, so a column declared as an object name or a non-URL shape is
     * dropped. One with no declared shape is kept, as the platform may infer a URL from its values.
     */
    const isKnownNotUrl =
        configuredLinkColumn &&
        !isUrlColumn(configuredLinkColumn) &&
        (configuredLinkColumn.isObjectName || configuredLinkColumn.shapeName !== undefined);
    const linkField = isKnownNotUrl ? undefined : configuredLinkField;

    if (configuredLinkField && !linkField) {
        notes.push(`link column ${configuredLinkField} is not a URL, so blocks link to their object as classic does`);
    }

    const groupField = resolveColumn(tileColumns, classicConfig.groupBy, () => false, 'group', notes);
    const orderField = resolveColumn(tileColumns, classicConfig.orderBy, () => false, 'order', notes);
    const sublabelField = resolveColumn(tileColumns, classicConfig.sublabel, () => false, 'sublabel', notes);
    const blockHeight = Number(classicConfig.blockHeight);

    const columnsPerRow =
        typeof classicConfig.columns === 'number'
            ? classicConfig.columns
            : isSingleObjectVariable(tileConfig, variablesByName)
              ? 1
              : undefined;

    const style = {
        ...(columnsPerRow && { statusGridColumnsPerRow: columnsPerRow }),
        ...(sublabelField && { statusGridSecondaryTemplate: toRawTemplate(toTemplateReference(sublabelField)) }),
        ...(classicConfig.wrapLabels === true && { statusGridLabelWrap: true }),
        ...(orderField && { statusGridOrderByField: orderField }),
        ...(blockHeight >= 50 && blockHeight <= 310 && { statusGridMaxBlockHeight: Math.round(blockHeight) })
    };

    return {
        spec: {
            chartType: 'statusGrid',
            encoding: {
                ...(labelField && { label: toNominalChannel(labelField) }),
                ...(statusField && { status: toNominalChannel(statusField) }),
                ...(groupField && { group: toNominalChannel(groupField) }),
                ...(linkField && { link: toNominalChannel(linkField) })
            },
            ...(Object.keys(style).length > 0 && { style })
        },
        notes: [
            ...notes,
            ...(!labelField || findColumn(tileColumns.columns, labelField) ? [] : [`label column ${labelField} is not declared by the stream`])
        ]
    };
};
