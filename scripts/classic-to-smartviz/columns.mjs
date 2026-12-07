import fs from 'node:fs';
import path from 'node:path';
import { inferDisplayNames } from './displayNames.mjs';
import { readSqlColumnNames } from './sqlColumns.mjs';

/** Shapes whose values are numbers: the platform's number shapes, plus older names some streams still declare. */
const NUMERIC_SHAPES = new Set([
    'bitspersecondbinary',
    'bitspersecondmetric',
    'bytes',
    'bytespersecondbinary',
    'bytesperseconddecimal',
    'currency',
    'customunit',
    'days',
    'decimal',
    'duration',
    'eur',
    'exabytes',
    'gbp',
    'gibibitspersecond',
    'gigabitspersecond',
    'gigabytes',
    'gigabytespersecond',
    'gigabytespersecondbinary',
    'hours',
    'integer',
    'kibibitspersecond',
    'kilobitspersecond',
    'kilobytes',
    'kilobytespersecond',
    'kilobytespersecondbinary',
    'mebibitspersecond',
    'megabitspersecond',
    'megabytes',
    'megabytespersecond',
    'megabytespersecondbinary',
    'milliseconds',
    'minutes',
    'number',
    'number.0',
    'number.2',
    'percent',
    'petabytes',
    'seconds',
    'tebibitspersecond',
    'terabitspersecond',
    'terabytes',
    'terabytespersecond',
    'terabytespersecondbinary',
    'usd',
    'yottabytes',
    'zettabytes'
]);

/** Lower-case words anywhere, or capitalised words that start a part of a camel-case name (`RaisedDate`, `TimePeriod.Start`). */
const TIME_LIKE_NAME = /time|date|timestamp|created|updated|started|ended|^ts$|_at$|At$|day|hour|month|week|Time|Date|Day|Hour|Month|Week|Start$|End$/u;

/** The suffixes the platform's groupers add to a grouped column's name (`status_uniqueValues`, `created_byDay`). */
const GROUP_KEY_SUFFIX = /_(?:uniqueValues|byHour|byDay|byMonth|byQuarter|byYear)$/u;

const AGGREGATE_TITLES = { count: 'Count', sum: 'Sum', mean: 'Average', avg: 'Average', min: 'Minimum', max: 'Maximum' };

/**
 * Splits a column name into the header text the platform shows when a column declares no display name:
 * the last path segment, split on case changes, underscores, hyphens and spaces, each word capitalised.
 */
export const toInferredTitle = (name) => {
    const segments = name.split('.');
    const last = segments[segments.length - 1];
    const leaf = Number.isFinite(Number(last)) && segments.length > 1 ? `${segments[segments.length - 2]}[${last}]` : last;

    return (leaf.charAt(0).toUpperCase() + leaf.slice(1))
        .split(/(?=[A-Z][a-z])|_|-|(?=(?<=[a-z])[A-Z])|\s/gu)
        .filter((part) => part !== '')
        .map((part) => (/^[^a-z]*$/u.test(part) ? part : part.charAt(0).toUpperCase() + part.slice(1).toLowerCase()))
        .join(' ');
};

/** The shapes the platform registers (`@squaredup/data-streams` shape definitions); it ignores any other name. */
const PLATFORM_SHAPES = new Set([
    'array',
    'awsjsonlogevent',
    'azurevmid',
    'bitspersecondbinary',
    'bitspersecondmetric',
    'boolean',
    'bytes',
    'bytespersecondbinary',
    'bytesperseconddecimal',
    'currency',
    'customunit',
    'date',
    'eur',
    'exabytes',
    'gbp',
    'gibibitspersecond',
    'gigabitspersecond',
    'gigabytes',
    'gigabytespersecond',
    'gigabytespersecondbinary',
    'guid',
    'json',
    'kibibitspersecond',
    'kilobitspersecond',
    'kilobytes',
    'kilobytespersecond',
    'kilobytespersecondbinary',
    'mebibitspersecond',
    'megabitspersecond',
    'megabytes',
    'megabytespersecond',
    'megabytespersecondbinary',
    'milliseconds',
    'minutes',
    'none',
    'nullish',
    'number',
    'number.0',
    'number.2',
    'percent',
    'petabytes',
    'seconds',
    'state',
    'string',
    'tebibitspersecond',
    'terabitspersecond',
    'terabytes',
    'terabytespersecond',
    'terabytespersecondbinary',
    'unknown',
    'url',
    'usd',
    'yottabytes',
    'zettabytes'
]);

/** A column's declared shape, or none when the platform doesn't know the name, as it then reads the values as they come. */
const toShape = (metadataEntry) => {
    const [name, config] = Array.isArray(metadataEntry.shape) ? metadataEntry.shape : [metadataEntry.shape, undefined];
    const shapeName = typeof name === 'string' ? name.toLowerCase() : undefined;

    return PLATFORM_SHAPES.has(shapeName) ? { shapeName, shapeConfig: config } : { shapeName: undefined, shapeConfig: undefined };
};

const toColumn = (metadataEntry) => ({
    name: metadataEntry.name,
    displayName: metadataEntry.displayName || undefined,
    role: metadataEntry.role,
    isVisible: metadataEntry.visible !== false,
    isComputed: metadataEntry.computed === true,
    ...toShape(metadataEntry)
});

/**
 * The comparison columns a column's `expand` entries add, named as the platform names them, so a tile showing one
 * gets its declared header and shape. Hidden, because they only show where a tile names them.
 */
const toExpandedColumns = (entry) =>
    (Array.isArray(entry.expand) ? entry.expand : [])
        .filter((expansion) => expansion.compareTo && expansion.comparisonName)
        .map((expansion) => ({
            ...toColumn({ ...expansion, name: `${entry.name}[Expanded].comparedTo[${expansion.compareTo}].${expansion.comparisonName}` }),
            isVisible: false
        }));

/** Keeps the first entry for each column name, because a later bare `{ name }` entry only re-asserts the column. */
const toColumnSet = (metadata) => {
    const named = metadata.filter((entry) => typeof entry.name === 'string');
    const firstEntries = named.filter((entry, index) => named.findIndex((other) => other.name === entry.name) === index);
    /** A later entry for the same name can link the column to an object, so any entry with a `sourceId` counts. */
    const objectNames = new Set(named.filter((entry) => typeof entry.sourceId === 'string').map((entry) => entry.name));
    const columns = [
        ...firstEntries.map((entry) => ({ ...toColumn(entry), isObjectName: objectNames.has(entry.name) })),
        ...firstEntries.flatMap(toExpandedColumns)
    ];

    /** A shown pattern narrower than the catch-all `.*` names a family of columns the data is meant to add. */
    const hasExtraColumns = metadata.some((entry) => entry.pattern !== undefined && entry.pattern !== '.*' && entry.visible !== false);

    return { columns, isComplete: !metadata.some((entry) => entry.pattern !== undefined), hasExtraColumns };
};

const readJson = (filePath) => JSON.parse(fs.readFileSync(filePath, 'utf8'));

/** An empty `metadata` list declares nothing: the platform then shows every column the data has, as with none. */
const hasDeclaredColumns = (metadata) => Array.isArray(metadata) && metadata.length > 0;

/**
 * Reads the declared columns of every data stream in a plugin version folder, from `dataStreams/*.json` (low-code
 * plugins) or `data_streams.json` and its `rowTypes` (packaged plugins). A stream that declares no columns maps to
 * `undefined`. `isComplete` is false when a `pattern` entry lets undeclared columns through.
 */
export const readStreamColumns = (pluginDirectory) => {
    const lowCodeDirectory = path.join(pluginDirectory, 'dataStreams');
    const lowCodeStreams = fs.existsSync(lowCodeDirectory)
        ? fs
              .readdirSync(lowCodeDirectory)
              .filter((file) => file.endsWith('.json'))
              .map((file) => readJson(path.join(lowCodeDirectory, file)))
              .map((stream) => [stream.name, hasDeclaredColumns(stream.metadata) ? toColumnSet(stream.metadata) : undefined])
        : [];

    const packagedFile = path.join(pluginDirectory, 'data_streams.json');
    const packaged = fs.existsSync(packagedFile) ? readJson(packagedFile) : undefined;
    const rowTypeMetadataByName = new Map((packaged?.rowTypes ?? []).map((rowType) => [rowType.name, rowType.metadata]));
    const packagedStreams = (packaged?.dataStreams ?? []).map(({ definition = {} }) => {
        /** `rowType` names a shared row type, as a string or as `{ name }`. */
        const rowTypeName = typeof definition.rowType === 'string' ? definition.rowType : definition.rowType?.name;
        const metadata = definition.metadata ?? rowTypeMetadataByName.get(rowTypeName);

        /** A packaged plugin's handler can return columns its metadata does not declare, so the list is never complete. */
        return [definition.name, hasDeclaredColumns(metadata) ? { ...toColumnSet(metadata), isComplete: false } : undefined];
    });

    return new Map([...lowCodeStreams, ...packagedStreams]);
};

const STREAM_REFERENCE = /\{\{\s*dataStreams\.\[?([^}\]]+?)\]?\s*\}\}/u;

/** Returns the plugin stream name a tile reads, or `undefined` for a built-in stream such as SQL or properties. */
export const getStreamName = (tileConfig) => {
    const dataStream = tileConfig.dataStream ?? {};

    return STREAM_REFERENCE.exec(dataStream.id ?? '')?.[1] ?? (dataStream.id ? undefined : dataStream.name);
};

/** A group's `by` is one `[column, grouper]` pair, a list of them, or empty. */
const toByPairs = (by) => {
    if (!Array.isArray(by) || by.length === 0) {
        return [];
    }

    return Array.isArray(by[0]) ? by.filter((pair) => typeof pair[0] === 'string') : [by];
};

/** A row count with no column is named `count`; any other aggregate is `<column>_<type>`. */
const toGroupedColumns = (group, sourceColumns) => {
    const byPairs = toByPairs(group.by);
    const sourceTitle = (name) => sourceColumns.find((column) => column.name === name)?.displayName ?? toInferredTitle(name);

    const keyColumns = byPairs.map(([name, grouper]) => ({
        name: `${name}_${grouper}`,
        displayName: sourceTitle(name),
        isVisible: true,
        groupKind: /^(by|time)/iu.test(grouper) ? 'temporal' : 'nominal'
    }));
    const aggregateColumns = (group.aggregate ?? []).flatMap(({ type, names, name }) => {
        const columnNames = Array.isArray(names) ? names : name ? [name] : [];
        const toAggregateColumn = (columnName) => ({
            name: columnName ? `${columnName}_${type}` : type,
            displayName: columnName ? `${sourceTitle(columnName)} (${AGGREGATE_TITLES[type] ?? type})` : (AGGREGATE_TITLES[type] ?? type),
            isVisible: true,
            groupKind: 'quantitative'
        });

        return columnNames.length > 0 ? columnNames.map(toAggregateColumn) : [toAggregateColumn(undefined)];
    });

    return [...keyColumns, ...aggregateColumns];
};

/** Applies a tile's `dataStream.metadata` over the stream's columns: matching names are re-shaped, new names added. */
const overlayColumns = (streamColumns, tileMetadata) => {
    const tileColumns = toColumnSet(tileMetadata).columns;
    const overlaid = streamColumns.map((column) => {
        const override = tileMetadata.find((entry) => entry.name === column.name);

        if (!override) {
            return column;
        }

        return {
            ...column,
            ...(override.shape !== undefined && toShape(override)),
            ...(override.displayName && { displayName: override.displayName }),
            ...(override.role && { role: override.role }),
            ...(override.visible !== undefined && { isVisible: override.visible !== false })
        };
    });
    const added = tileColumns.filter((column) => !findColumn(streamColumns, column.name));

    return [...overlaid, ...added];
};

/** The columns a SQL tile's query returns, or `undefined` for a tile that reads a data stream. */
const findSqlColumns = (dataStream) => {
    const sql = dataStream.id === 'datastream-sql' ? dataStream.dataSourceConfig?.sql : undefined;

    if (typeof sql !== 'string') {
        return undefined;
    }

    const { names, isComplete } = readSqlColumnNames(sql);

    return { columns: names.map((name) => ({ ...toColumn({ name }), isObjectName: false })), isComplete };
};

/**
 * Resolves the columns a tile's data will have: the post-group names when the tile groups, otherwise the
 * stream's declared columns, or a SQL tile's select list, with the tile's own `dataStream.metadata` applied over
 * them. `isComplete` is true only when every column the data can have is known.
 */
export const getTileColumns = (tileConfig, streamColumnsByName) => {
    const dataStream = tileConfig.dataStream ?? {};
    const sqlColumns = findSqlColumns(dataStream);
    const streamColumns = sqlColumns ?? streamColumnsByName.get(getStreamName(tileConfig));
    const tileMetadata = Array.isArray(dataStream.metadata) ? dataStream.metadata : [];

    if (dataStream.group?.by?.length || dataStream.group?.aggregate?.length) {
        return { columns: toGroupedColumns(dataStream.group, streamColumns?.columns ?? []), isComplete: true, source: 'group' };
    }

    if (!streamColumns) {
        return { columns: overlayColumns([], tileMetadata), isComplete: false, source: tileMetadata.length ? 'tile metadata' : 'none' };
    }

    return {
        columns: overlayColumns(streamColumns.columns, tileMetadata),
        isComplete: streamColumns.isComplete,
        hasExtraColumns: Boolean(streamColumns.hasExtraColumns),
        source: sqlColumns ? 'sql' : 'stream metadata'
    };
};

/** Finds a column by name, or `undefined` when the column was not declared. */
export const findColumn = (columns, name) => columns.find((column) => column.name === name);

/**
 * The name the platform infers for a column with no display name. It infers over every column in the data at once,
 * so two columns that would read the same get more of their path ("Site / Id" and "Rack / Id").
 */
const getInferredTitle = (columns, name) => {
    const names = columns.some((column) => column.name === name) ? columns.map((column) => column.name) : [...columns.map((column) => column.name), name];

    return inferDisplayNames(names)[names.indexOf(name)];
};

/** The header a column shows: an explicit override, its declared display name, or the platform's inferred name. */
export const getColumnTitle = (columns, name, overrides = {}) =>
    overrides[name] || findColumn(columns, name)?.displayName || getInferredTitle(columns, name);

/**
 * The SmartViz field type of a declared column, or `undefined` when the column or its shape is unknown.
 * Callers fall back to the type the channel's role implies.
 */
export const findFieldType = (columns, name) => {
    const column = findColumn(columns, name);

    if (column?.groupKind) {
        return column.groupKind;
    }

    if (!column?.shapeName) {
        return undefined;
    }

    if (column.shapeName === 'date') {
        return 'temporal';
    }

    return NUMERIC_SHAPES.has(column.shapeName) ? 'quantitative' : 'nominal';
};

/**
 * True unless the tile's full column list is known and the name is not on it. Columns the platform expands
 * from object values at run time (`name[Expanded].…`) are never declared, so they count as known.
 */
export const isKnownColumn = ({ columns, isComplete, source }, name) => {
    if (findColumn(columns, name) || name.includes('[Expanded]')) {
        return true;
    }

    /** A grouped column's name on a tile that no longer groups is stale, even where the stream's list is open. */
    if (source !== 'group' && GROUP_KEY_SUFFIX.test(name)) {
        return false;
    }

    return !isComplete;
};

/**
 * The grouped column a name refers to on a tile that groups: classic configs saved before the group was added name
 * the source column (`assignee`), which grouping renames (`assignee_uniqueValues`). `undefined` unless exactly one
 * group key matches.
 */
export const findGroupedColumnName = ({ columns, source }, name) => {
    if (source !== 'group' || findColumn(columns, name)) {
        return undefined;
    }

    const matches = columns.filter((column) => column.groupKind !== 'quantitative' && column.name.startsWith(`${name}_`));

    return matches.length === 1 ? matches[0].name : undefined;
};

/** The tile's only visible column of a field type, or `undefined` when there are none or several. */
export const findSoleColumnOfType = ({ columns }, type) => {
    const matches = columns.filter((column) => column.isVisible && findFieldType(columns, column.name) === type);

    return matches.length === 1 ? matches[0].name : undefined;
};

/** Guesses whether an x-axis column holds time values from its name, for columns with no declared shape. */
export const isTimeLikeName = (name) => TIME_LIKE_NAME.test(name);
