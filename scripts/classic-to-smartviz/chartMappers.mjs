import {
    findColumn,
    findFieldType,
    findGroupedColumnName,
    findSoleColumnOfType,
    getColumnTitle,
    isKnownColumn,
    isTimeLikeName
} from './columns.mjs';

/** The classic Y-axis "Count (Built-in)" option. */
const BUILT_IN_COUNT = 'builtin_count_by_label';

const LEGEND_POSITIONS = new Set(['top', 'bottom', 'left', 'right']);

const REDUCTION_AGGREGATES = { sum: 'sum', mean: 'avg', avg: 'avg', min: 'min', max: 'max', count: 'count' };

const isSet = (value) => value !== undefined && value !== null && value !== '' && value !== 'auto' && value !== 'none';

const toList = (value) => (Array.isArray(value) ? value : isSet(value) ? [value] : []);

/**
 * A channel for a column, typed from its declared shape or, failing that, from the role the channel plays. Its
 * title is the header classic showed, because SmartViz falls back to the raw field name in axis titles.
 */
const toChannel = ({ columns }, field, fallbackType, extra = {}) => ({
    field,
    type: findFieldType(columns, field) ?? fallbackType,
    title: getColumnTitle(columns, field),
    ...extra
});

/** A y channel plots a measure, so it's quantitative whatever shape the column declares. */
const toMeasureChannel = (tileColumns, field) => ({ ...toChannel(tileColumns, field, 'quantitative'), type: 'quantitative' });

/** A configured column the tile still has, or `undefined` (with a note) when it is unset or gone. */
const findConfiguredColumn = (tileColumns, configured, label, notes) => {
    if (!isSet(configured)) {
        return undefined;
    }

    if (isKnownColumn(tileColumns, configured)) {
        return configured;
    }

    const groupedName = findGroupedColumnName(tileColumns, configured);

    if (groupedName) {
        notes.push(`${label} column ${configured} is grouped as ${groupedName}`);

        return groupedName;
    }

    notes.push(`${label} column ${configured} no longer exists, so SmartViz picks one as classic did`);

    return undefined;
};

/** The x channel of a line or bar chart, or `undefined` to let SmartViz pick the x column itself. */
const toXChannel = (tileColumns, configured, chartType, notes) => {
    /** A stale x column on a tile grouped by one key is that key, the column classic falls back to. */
    const groupKeys = tileColumns.source === 'group' ? tileColumns.columns.filter((column) => column.groupKind !== 'quantitative') : [];
    const isStaleOnSingleKey = isSet(configured) && !isKnownColumn(tileColumns, configured) && !findGroupedColumnName(tileColumns, configured) && groupKeys.length === 1;

    if (isStaleOnSingleKey) {
        notes.push(`x column ${configured} no longer exists; using ${groupKeys[0].name}, the tile's only group`);
    }

    const field = isStaleOnSingleKey ? groupKeys[0].name : findConfiguredColumn(tileColumns, configured, 'x', notes);

    if (!field) {
        return undefined;
    }

    const declaredType = findFieldType(tileColumns.columns, field);
    const title = getColumnTitle(tileColumns.columns, field);

    if (declaredType) {
        return { field, type: declaredType, title };
    }

    const guessedType = chartType === 'line' || isTimeLikeName(field) ? 'temporal' : 'nominal';
    notes.push(`x column ${field} has no declared shape; typed as ${guessedType}`);

    return { field, type: guessedType, title };
};

/**
 * The y channel: one column, a list of columns, or none when the columns are every numeric column the chart
 * would plot anyway.
 */
const toYEncoding = (tileColumns, configured, xField, notes) => {
    const yColumns = toList(configured);

    if (yColumns[0] === BUILT_IN_COUNT) {
        return xField
            ? { y: { field: xField, type: 'quantitative', aggregate: 'count', title: 'Count' } }
            : { blockedReason: 'counts rows with no x column set' };
    }

    const fields = yColumns
        .filter((name) => name !== BUILT_IN_COUNT)
        .map((name) => findConfiguredColumn(tileColumns, name, 'y', notes))
        .filter(Boolean);

    if (fields.length <= 1) {
        return fields.length === 1 ? { y: toMeasureChannel(tileColumns, fields[0]) } : {};
    }

    const { columns, isComplete } = tileColumns;
    const plottedByDefault = columns
        .filter((column) => column.isVisible && column.name !== xField && findFieldType(columns, column.name) === 'quantitative')
        .map((column) => column.name);
    const isEveryNumericColumn =
        isComplete && plottedByDefault.length === fields.length && fields.every((name) => plottedByDefault.includes(name));

    return isEveryNumericColumn ? {} : { y: fields.map((field) => toMeasureChannel(tileColumns, field)) };
};

/**
 * Legend and axis-title style shared by line and bar. `autoTitleAxes` lists the axes classic gives a default
 * title when the title is switched on with no text.
 */
const toLegendAndAxisStyle = (classicConfig, autoTitleAxes) => {
    const xTitle = classicConfig.xAxisLabel;
    const yTitle = classicConfig.yAxisLabel;
    const showsXTitle =
        classicConfig.showXAxisLabel !== false && Boolean(xTitle || (classicConfig.showXAxisLabel === true && autoTitleAxes.x));
    const showsYTitle =
        classicConfig.showYAxisLabel !== false && Boolean(yTitle || (classicConfig.showYAxisLabel === true && autoTitleAxes.y));

    return {
        ...(classicConfig.showLegend === false
            ? { legendPosition: 'none' }
            : LEGEND_POSITIONS.has(classicConfig.legendPosition) && { legendPosition: classicConfig.legendPosition }),
        ...(showsXTitle && { cartesianShowXAxisTitle: true, ...(xTitle && { cartesianXAxisTitle: xTitle }) }),
        ...(showsYTitle && { cartesianShowYAxisTitle: true, ...(yTitle && { cartesianYAxisTitle: yTitle }) }),
        ...(classicConfig.showGrid === false && { cartesianShowHorizontalGridLines: false })
    };
};

/** Classic's line range modes: `auto` (the default) fits the data, `fit` anchors at zero. */
const toLineRangeStyle = (classicConfig) => {
    switch (classicConfig.yAxisRangeMode ?? 'auto') {
        case 'auto':
            return { cartesianYAxisRangeMode: 'fit' };
        case 'percentage':
            return { cartesianYAxisRangeMode: 'percentage' };
        case 'custom':
            return {
                ...(typeof classicConfig.yAxisRangeFrom === 'number' && { cartesianYAxisMin: classicConfig.yAxisRangeFrom }),
                ...(typeof classicConfig.yAxisRangeTo === 'number' && { cartesianYAxisMax: classicConfig.yAxisRangeTo })
            };
        default:
            return {};
    }
};

const toVisualization = (chartType, encoding, style, notes) => ({
    spec: { chartType, encoding, ...(Object.keys(style).length > 0 && { style }) },
    notes
});

/**
 * A series column that repeats the x column, or is a measure (a y column, or any number), splits nothing classic
 * showed: classic draws one bar or line per x value either way. SmartViz would name a series per value instead.
 */
const dropMeaninglessSeries = (seriesField, { x, configuredX, y }, tileColumns, notes) => {
    if (!seriesField) {
        return undefined;
    }

    const yFields = (Array.isArray(y) ? y : y ? [y] : []).map((channel) => channel.field);
    const isX = seriesField === x?.field || seriesField === configuredX;
    const isMeasure = yFields.includes(seriesField) || findFieldType(tileColumns.columns, seriesField) === 'quantitative';

    if (isX || isMeasure) {
        notes.push(`series column ${seriesField} dropped: it ${isX ? 'is the x column' : 'is a measure'}, so it splits nothing`);

        return undefined;
    }

    return seriesField;
};

const toCartesianEncoding = (x, y, seriesField, { columns }) => ({
    ...(x && { x }),
    ...(y && { y }),
    ...(seriesField && { series: { field: seriesField, type: 'nominal', title: getColumnTitle(columns, seriesField) } })
});

/** Converts a classic `data-stream-line-graph` config to a line spec. */
export const toLineChart = (classicConfig, tileColumns) => {
    const notes = [];
    const x = toXChannel(tileColumns, classicConfig.xAxisColumn, 'line', notes);
    const { y, blockedReason } = toYEncoding(tileColumns, classicConfig.yAxisColumn, x?.field, notes);

    if (blockedReason) {
        return { blockedReason };
    }

    const seriesField = dropMeaninglessSeries(
        findConfiguredColumn(tileColumns, classicConfig.seriesColumn, 'series', notes),
        { x, configuredX: classicConfig.xAxisColumn, y },
        tileColumns,
        notes
    );

    /** Classic shades the area under every line, split into series or not, unless shading is off. */
    const hasArea = classicConfig.shading !== false;

    const style = {
        ...toLegendAndAxisStyle(classicConfig, { x: false, y: true }),
        ...toLineRangeStyle(classicConfig),
        ...(!classicConfig.dataPoints && { cartesianSymbol: 'none' }),
        ...(hasArea && { cartesianAreaGradient: true }),
        ...(classicConfig.cumulative === true && { cartesianCumulative: true }),
        ...(classicConfig.showTrendLine === true && { cartesianTrendLine: true }),
        ...(typeof classicConfig.decimalPlaces === 'number' && { cartesianYAxisDecimalPlaces: classicConfig.decimalPlaces }),
        ...(isSet(classicConfig.unitLabelColumn) && { cartesianYAxisUnitColumn: classicConfig.unitLabelColumn })
    };

    return toVisualization('line', toCartesianEncoding(x, y, seriesField, tileColumns), style, notes);
};

const PALETTE_RULE = /^(?:bar|series)Index\s*%\s*(\d+)\s*==\s*(\d+)$/u;
const LABEL_RULE = /^label\s*==\s*["'](.+?)["']$/u;
const SERIES_RULE = /^series\s*==\s*["'](.+?)["']$/u;
const VALUE_RULE = /^value\s*(>=|<=|>|<)\s*(-?\d+(?:\.\d+)?)$/u;
const VALUE_OPERATORS = { '>': 'gt', '>=': 'gte', '<': 'lt', '<=': 'lte' };

/** Converts one classic colour expression, or returns `undefined` when SmartViz has no equivalent. */
const toColorRule = ({ color, expression }) => {
    const trimmed = expression.trim();
    const series = SERIES_RULE.exec(trimmed)?.[1];
    const label = LABEL_RULE.exec(trimmed)?.[1];
    const value = VALUE_RULE.exec(trimmed);

    if (series) {
        return { mappedColor: [series, color] };
    }

    if (label) {
        return { colorRule: { label, color } };
    }

    return value ? { colorRule: { [VALUE_OPERATORS[value[1]]]: Number(value[2]), color } } : undefined;
};

/** Converts classic custom bar colours to SmartViz colour style, noting any rule it cannot express. */
const toBarColorStyle = (colorState, notes) => {
    const rules = (colorState?.type === 'custom' ? (colorState.customColors ?? []) : []).filter(
        (rule) => rule.color && rule.expression
    );

    if (rules.length === 0) {
        return {};
    }

    const paletteMatches = rules.map((rule) => PALETTE_RULE.exec(rule.expression.trim()));

    if (paletteMatches.every(Boolean)) {
        const colors = paletteMatches
            .map((match, index) => ({ remainder: Number(match[2]), color: rules[index].color }))
            .sort((a, b) => a.remainder - b.remainder)
            .map(({ color }) => color);

        return { colors };
    }

    const converted = rules.map((rule) => ({ rule, result: toColorRule(rule) }));

    converted
        .filter(({ result }) => !result)
        .forEach(({ rule }) => notes.push(`colour rule not converted: ${rule.expression.trim()} → ${rule.color}`));

    const mappedColors = Object.fromEntries(converted.map(({ result }) => result?.mappedColor).filter(Boolean));
    const colorRules = converted.map(({ result }) => result?.colorRule).filter(Boolean);

    return {
        ...(Object.keys(mappedColors).length > 0 && { mappedColors }),
        ...(colorRules.length > 0 && { cartesianColorRules: colorRules })
    };
};

/** Classic stacks the bars of several series, or of several y columns, unless grouping is on. */
const toBarStackStyle = (classicConfig, hasSeveralBars) => {
    if (classicConfig.displayMode === 'percentage') {
        return { cartesianStack: 'normalize' };
    }

    if (classicConfig.displayMode === 'cumulative') {
        return { cartesianCumulative: true };
    }

    if (!hasSeveralBars) {
        return {};
    }

    return { cartesianStack: classicConfig.grouping === true ? 'off' : 'on' };
};

/**
 * Classic sums the rows a bar chart's x value (and series) shares, where SmartViz plots each row, so every y
 * channel without an aggregate sums. Only with x set: with x on auto, SmartViz picks it after aggregating.
 */
const toSummedY = (y, x) => {
    if (!y || !x) {
        return y;
    }

    const sum = (channel) => (channel.aggregate ? channel : { ...channel, aggregate: 'sum' });

    return Array.isArray(y) ? y.map(sum) : sum(y);
};

/** Converts a classic `data-stream-bar-chart` config to a bar spec. */
/**
 * A bar chart saved before dashboard schema 1.2, as classic reads it once its one-time upgrade has run. The
 * platform flags such a chart `requiresLegacyColumnMigration`; a file still at schema 1.1 shows it by the
 * `xAxisColumn` and `yAxisColumn` keys instead. The upgrade plots `yAxisColumn`, or else the first numeric
 * column, preferring one with the value role, against `xAxisColumn`, and groups nothing.
 */
const toCurrentBarConfig = (classicConfig, { columns }, notes) => {
    const isLegacy =
        classicConfig.requiresLegacyColumnMigration === true || 'xAxisColumn' in classicConfig || 'yAxisColumn' in classicConfig;

    if (!isLegacy) {
        return classicConfig;
    }

    const numericColumns = columns.filter((column) => findFieldType(columns, column.name) === 'quantitative');
    const valueColumn = numericColumns.find((column) => column.role === 'value') ?? numericColumns[0];
    const yAxisData = classicConfig.yAxisColumn || valueColumn?.name || classicConfig.yAxisData;

    if (!classicConfig.yAxisColumn && valueColumn && valueColumn.name !== classicConfig.yAxisData) {
        notes.push(`y is ${valueColumn.name}, the column classic's upgrade of this older bar chart picks`);
    }

    return { ...classicConfig, xAxisData: classicConfig.xAxisColumn || classicConfig.xAxisData, xAxisGroup: 'none', yAxisData };
};

export const toBarChart = (savedConfig, tileColumns) => {
    const notes = [];
    const classicConfig = toCurrentBarConfig(savedConfig, tileColumns, notes);
    const x = toXChannel(tileColumns, classicConfig.xAxisData, 'bar', notes);
    const { y, blockedReason } = toYEncoding(tileColumns, classicConfig.yAxisData, x?.field, notes);

    if (blockedReason) {
        return { blockedReason };
    }

    const seriesField = dropMeaninglessSeries(
        findConfiguredColumn(tileColumns, classicConfig.xAxisGroup, 'group', notes),
        { x, configuredX: classicConfig.xAxisData, y },
        tileColumns,
        notes
    );
    const range = classicConfig.range;

    /**
     * With the series and y both on auto, classic picks a series from the data's label columns, so the bars may
     * still split, and it stacks them.
     */
    const isSeriesAutomatic =
        !y && (classicConfig.xAxisGroup === undefined || classicConfig.xAxisGroup === '' || classicConfig.xAxisGroup === 'auto');

    const style = {
        ...toLegendAndAxisStyle(classicConfig, { x: true, y: true }),
        ...toBarStackStyle(classicConfig, Boolean(seriesField) || isSeriesAutomatic || toList(classicConfig.yAxisData).length > 1),
        ...(classicConfig.horizontalLayout === 'horizontal' && { cartesianHorizontal: true }),
        ...(classicConfig.showValue === true && { showLabels: true }),
        ...(classicConfig.showTotals === true && { cartesianShowStackedTotals: true }),
        ...(range?.type === 'custom' && typeof range.minimum === 'number' && { cartesianYAxisMin: range.minimum }),
        ...(range?.type === 'custom' && typeof range.maximum === 'number' && { cartesianYAxisMax: range.maximum }),
        ...toBarColorStyle(classicConfig.color, notes)
    };

    /**
     * With y on auto and a series set, classic plots the tile's only number per x and series; naming it lets the
     * rows each pair shares sum.
     */
    const soleMeasure = !y && x && seriesField ? findSoleColumnOfType(tileColumns, 'quantitative') : undefined;
    const plottedY = y ?? (soleMeasure && toMeasureChannel(tileColumns, soleMeasure));

    return toVisualization('bar', toCartesianEncoding(x, toSummedY(plottedY, x), seriesField, tileColumns), style, notes);
};

/**
 * Reads a classic scalar or gauge `value`: a column name, or a reduction `{ type, columns }` over all rows.
 * A value column the tile no longer has falls back to its only numeric column, as classic's default does.
 * A count is flagged `isRowCount`; a gauge has no row count, so it borrows any column the tile is known to have.
 * A value left on auto is flagged `isAutomatic`, for SmartViz to find in the data as classic does.
 */
const toValueChannel = (value, tileColumns, notes) => {
    if (!isSet(value)) {
        return { isAutomatic: true };
    }

    if (typeof value === 'string') {
        if (isKnownColumn(tileColumns, value)) {
            return { channel: toChannel(tileColumns, value, 'quantitative') };
        }

        const replacement = findSoleColumnOfType(tileColumns, 'quantitative');

        if (!replacement) {
            return { blockedReason: `value column ${value} no longer exists` };
        }

        notes.push(`value column ${value} no longer exists; using ${replacement}`);

        return { channel: toChannel(tileColumns, replacement, 'quantitative') };
    }

    const aggregate = REDUCTION_AGGREGATES[value?.type];

    if (aggregate === 'count') {
        const anyField = value.columns?.[0] ?? tileColumns.columns[0]?.name;

        return {
            isRowCount: true,
            ...(anyField && { channel: { field: anyField, type: 'quantitative', aggregate: 'count', title: 'Count' } })
        };
    }

    if (aggregate && value.columns?.length === 1) {
        return { channel: toChannel(tileColumns, value.columns[0], 'quantitative', { aggregate }) };
    }

    return { blockedReason: `value reduction ${value?.type} has no SmartViz equivalent` };
};

/** Converts a classic `data-stream-scalar` config to a scalar spec. */
export const toScalar = (classicConfig, tileColumns) => {
    const notes = [];
    const { channel, isRowCount, isAutomatic, blockedReason } = toValueChannel(classicConfig.value, tileColumns, notes);

    if (blockedReason) {
        return { blockedReason };
    }

    const comparisonField = findConfiguredColumn(tileColumns, classicConfig.comparisonColumn, 'comparison', notes);
    const labelPosition = classicConfig.labelPosition;

    if (isAutomatic) {
        notes.push('value column left for SmartViz to pick, as classic does');
    } else if (!isRowCount && !findColumn(tileColumns.columns, channel.field)) {
        notes.push(`value column ${channel.field} is not declared by the stream; typed as a number`);
    }

    const labelText = typeof classicConfig.label === 'string' ? classicConfig.label : '';

    /** Classic shows no label unless one is set, where SmartViz would show the field name. */
    const labelStyle = labelText
        ? { scalarLabelText: labelText, ...(labelPosition && labelPosition !== 'bottom' && { scalarLabelPosition: labelPosition }) }
        : { scalarLabelPosition: 'none' };
    const style = { ...labelStyle, ...(isRowCount && { scalarRowCount: true }) };

    /** A row count reads no column, so it needs no value channel; an automatic value has none to name. */
    const encoding = {
        ...(!isAutomatic && { values: isRowCount ? [] : [channel] }),
        ...(comparisonField && { comparison: toChannel(tileColumns, comparisonField, 'quantitative') })
    };

    return toVisualization('scalar', encoding, style, notes);
};

/** Converts a classic `data-stream-gauge` config to a gauge spec. */
/**
 * The value a classic gauge reads: whatever reduction it names over a single column, it shows that column's
 * first row, and a SmartViz gauge with no aggregate does the same. A row count, or a reduction over several
 * columns, is left as configured.
 */
const toGaugeValue = (value) => {
    const isSingleColumnReduction =
        value !== null &&
        typeof value === 'object' &&
        REDUCTION_AGGREGATES[value.type] !== 'count' &&
        value.columns?.length === 1;

    return isSingleColumnReduction ? value.columns[0] : value;
};

export const toGauge = (classicConfig, tileColumns) => {
    const notes = [];
    const { channel, isAutomatic, blockedReason } = toValueChannel(toGaugeValue(classicConfig.value), tileColumns, notes);

    if (blockedReason) {
        return { blockedReason };
    }

    if (isAutomatic) {
        notes.push('value column left for SmartViz to pick, as classic does');
    } else if (!channel) {
        return { blockedReason: 'counts rows, and the stream declares no column to count' };
    }

    const minimumField = findConfiguredColumn(tileColumns, classicConfig.minimumColumn, 'minimum', notes);
    const maximumField = findConfiguredColumn(tileColumns, classicConfig.maximumColumn, 'maximum', notes);

    /**
     * SmartViz shows a zero-to-one percentage as 0–100 but compares it with the range as written, where classic
     * reads the range on the same zero-to-one scale, so the range scales with it.
     */
    const isZeroToOnePercent = (column) => column?.shapeName === 'percent' && column.shapeConfig?.asZeroToOne === true;
    const zeroToOneColumns = tileColumns.columns.filter((column) => column.isVisible && isZeroToOnePercent(column));

    /** A value on auto is one SmartViz picks; when the only zero-to-one percentage is the tile's, it is that one. */
    const rangeScale = (channel ? isZeroToOnePercent(findColumn(tileColumns.columns, channel.field)) : zeroToOneColumns.length === 1) ? 100 : 1;

    if (rangeScale !== 1 && (typeof classicConfig.minimum === 'number' || typeof classicConfig.maximum === 'number')) {
        notes.push('range scaled by 100 to match the zero-to-one percentage SmartViz shows as 0–100');
    }

    const style = {
        ...(typeof classicConfig.minimum === 'number' && { gaugeMin: classicConfig.minimum * rangeScale }),
        ...(typeof classicConfig.maximum === 'number' && { gaugeMax: classicConfig.maximum * rangeScale }),
        ...(classicConfig.label && { gaugeLabelText: String(classicConfig.label) })
    };

    const encoding = {
        ...(channel && { value: { ...channel, type: 'quantitative' } }),
        ...(minimumField && { min: toChannel(tileColumns, minimumField, 'quantitative') }),
        ...(maximumField && { max: toChannel(tileColumns, maximumField, 'quantitative') })
    };

    return toVisualization('gauge', encoding, style, notes);
};

/**
 * The donut's value channel: a count of rows per label for classic's "Count (Built-in)", the configured
 * column, or the tile's only numeric column when the configured one is gone. `undefined` leaves the value for
 * SmartViz to find in the data, as classic does when it is on auto or no column fits.
 */
const toDonutValue = (classicConfig, tileColumns, labelField, notes) => {
    const configured = classicConfig.valueColumn;

    if (!isSet(configured)) {
        return undefined;
    }

    if (configured === BUILT_IN_COUNT) {
        return labelField ? { field: labelField, type: 'quantitative', aggregate: 'count', title: 'Count' } : undefined;
    }

    const field = isKnownColumn(tileColumns, configured) ? configured : findSoleColumnOfType(tileColumns, 'quantitative');

    if (!field) {
        notes.push(`value column ${configured} no longer exists, so SmartViz picks one as classic did`);

        return undefined;
    }

    if (field !== configured) {
        notes.push(`value column ${configured} no longer exists; using ${field}`);
    }

    return { field, type: 'quantitative', aggregate: 'sum', title: getColumnTitle(tileColumns.columns, field) };
};

/** Converts a classic `data-stream-donut-chart` config to a donut-style pie spec. */
export const toDonut = (classicConfig, tileColumns) => {
    const notes = [];

    /** Classic's per-label colours, which SmartViz matches the same way: by label, ignoring case. */
    const hasPalette =
        classicConfig.palette !== null &&
        typeof classicConfig.palette === 'object' &&
        Object.values(classicConfig.palette).length > 0 &&
        Object.values(classicConfig.palette).every((color) => typeof color === 'string');

    /** Like classic, a label column the tile no longer has falls back to its only category column. */
    const configuredLabel = isSet(classicConfig.labelColumn) ? classicConfig.labelColumn : undefined;
    const labelField =
        configuredLabel &&
        (isKnownColumn(tileColumns, configuredLabel) ? configuredLabel : findSoleColumnOfType(tileColumns, 'nominal'));

    if (configuredLabel && labelField !== configuredLabel) {
        notes.push(
            labelField
                ? `label column ${configuredLabel} no longer exists; using ${labelField}`
                : `label column ${configuredLabel} no longer exists, so SmartViz picks one as classic did`
        );
    }

    const value = toDonutValue(classicConfig, tileColumns, labelField, notes);

    if (!labelField || !value) {
        notes.push('label or value column left for SmartViz to pick, as classic does');
    }

    const style = {
        pieInnerRadius: 60,
        pieDonutCenterValue: classicConfig.hideCenterValue === true ? 'none' : 'total',
        labelFontSize: 16,
        /** Classic always orders the slices largest first; it has no setting for it. */
        pieSort: 'desc',
        ...(classicConfig.legendMode === 'table' && { pieLegendStyle: 'table' }),
        ...(classicConfig.showValuesAsPercentage === true && { pieLabels: 'nameAndPercent' }),
        ...(hasPalette && { mappedColors: classicConfig.palette })
    };

    const encoding = {
        ...(labelField && { label: { field: labelField, type: 'nominal', title: getColumnTitle(tileColumns.columns, labelField) } }),
        ...(value && { value })
    };

    return toVisualization('pie', encoding, style, notes);
};
