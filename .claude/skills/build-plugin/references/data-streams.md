# Data Streams Reference

## Contents

- [One stream per shape (consolidate near-duplicates)](#one-stream-per-shape)
- [baseDataSourceName — request modes](#basedatasourcename)
- [Stream-level properties](#stream-level-properties)
- [Visibility](#visibility)
- [matches — object selection](#matches)
- [Expressions in config](#expressions)
- [Column expressions (valueExpression, formatExpression)](#column-expressions)
- [POST requests](#post-requests)
- [expandInnerObjects](#expandinnerobjects)
- [manualConfigApply](#manualconfigapply)
- [Pagination (paging)](#pagination)
- [errorHandling](#errorhandling)
- [pathToData](#pathtodata)
- [timeframes](#timeframes) — [Response size limit](#response-size-limit-6mb), [Paging time budget](#paging-time-budget-12s)
- [defaultShaping](#defaultshaping)
- [metadata — column definitions](#metadata-column-definitions)
- [Post-request scripts](#post-request-scripts) — [Wiring a script](#wiring-a-script-to-a-stream), [When to use](#default-no-script), [Globals](#available-globals), [Setting the paging cursor](#setting-the-paging-cursor-from-a-script), [Non-JSON responses](#parsing-non-json-responses)

---

## One stream per shape

A data stream encodes a transformation that is correct for **every** dashboard — parsing the response, excluding non-billable rows, scoping to an object. How those rows are then _grouped_, _aggregated_, _bucketed by time_, or _sorted_ is **presentation**, and the tile does it natively. Do not bake a presentation choice into its own stream.

**The consolidate/split test.** Before authoring a second stream on an endpoint you already cover, ask what actually differs:

| If the only difference is…                           | Verdict         | The tile already does this via…                                                        |
| ---------------------------------------------------- | --------------- | -------------------------------------------------------------------------------------- |
| **Grouping key** (by project / by service / …)       | **Consolidate** | tile `group.by`                                                                        |
| **Aggregation** (sum / mean / count / min / max)     | **Consolidate** | tile `group.aggregate`                                                                 |
| **Time granularity of a timeline** (daily / monthly) | **Consolidate** | the `byHour`/`byDay`/`byMonth`/`byQuarter`/`byYear` groupers on a `date`-shaped column |
| **Object scope** (account-wide vs one object)        | **Consolidate** | an optional `objects` filter bound to a dashboard variable (see below)                 |
| **A different endpoint / API call**                  | **Split**       | — different data, not a different view                                                 |
| **A different object type**                          | **Split**       | — different `matches`                                                                  |
| **A granularity the API can't return**               | **Split**       | a tile can bucket _coarser_ than the rows, never _finer_                               |

So: same rows, different view → **one** configurable stream. Different underlying data → split.

### Push grouping, filtering and sorting down to the cheapest layer

"One stream per shape" puts grouping, sorting and aggregation in the **tile** — not in a stream per view. But the tile isn't the only place that work can happen, and it isn't always the cheapest. Before defaulting to tile-side, ask whether the **API** can do it for you.

The same group/filter/sort can live in three layers. Prefer the highest one the endpoint supports:

| Layer                                                                              | Use when                                               | Why it wins                                                                                                                                                | Cost                                                                              |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| **1 — API param** (`?groupBy=project`, `?interval=P1D`, `?status=open`, `?top=10`) | the endpoint offers a param that does it               | the API returns _less data_ — fewer bytes over the wire, less Lambda memory, and often the only way to stay under the [~6MB cap](#response-size-limit-6mb) | none, if you keep the param **optional** (below)                                  |
| **2 — Tile** (native `group`/`aggregate`/`sort`, `byDay`/`byMonth` buckets)        | the API has no param for it                            | one fine-grained stream still feeds every view; fully interactive                                                                                          | transfers every row, then groups in the browser                                   |
| **3 — Post-request script** (`_.groupBy`, reduce)                                  | neither layer can express it — rare for plain grouping | —                                                                                                                                                          | worst case: you pay to transfer _all_ rows **and** burn Lambda time grouping them |

So the rule is **push it down**: if the API can group/filter/sort, let it; otherwise the tile does it; a script does it only when the shape can't be expressed either way (see [When a script IS the right tool](#when-a-script-is-the-right-tool)).

**Make the API param optional — then you give up nothing.** Wire it to a stream `ui` field and leave it unset by default. Return `null`/`undefined` for the arg when the field is empty (`{{groupBy || null}}`) so the server drops it from the request (see [Expressions](#expressions)). Unset → the API returns fine-grained rows and the tile groups, exactly as "one stream per shape" intends. Set → the API groups and returns far less data. One stream covers both — and because a tile can carry **more than one dataset**, a user who wants two grains at once (cost by project _and_ by service) just adds the stream twice with different param values, so there's never a reason to hold the data fine "just in case".

The `cost` example below does exactly this: its optional `groupBy` `choiceChips` param **is** layer-1 push-down.

**Filter and count in the API when the API caps its results.** Check which kind of cap an endpoint has:

- **A cap on the total result** (e.g. a search that never returns more than 2,000 rows) can't be paged past. A count of the rows that came back, or a filter applied in the tile or a script after the request, silently undercounts: one shipped plugin showed 303 of 601 SLA breaches this way. The filter or count has to be an API parameter.
- **A cap per page** is recovered by [paging](#pagination), provided the endpoint honours its paging parameters.

### Anti-pattern: five "Cost by X" streams

A shipped plugin has five cost streams — `costByProject`, `costByService`, `costDailyTimeline`, `projectCosts`, `projectCostTimeline`. All five issue the **identical** request to `/v1/billing/charges` (same `getArgs`), and each `postRequestScript` does the same thing: parse the NDJSON, filter to `ChargeCategory === 'Usage'`, then group-and-sum by a different key (project / service / day) — two of them additionally filtering to a scoped project. They differ **only** by group key and scope, which is the "consolidate" column above.

**One stream replaces all five.** A single `cost` stream returns one row per finest-grained charge:

```jsonc
// dataStreams/cost.json — returns raw-ish rows; the dashboard shapes them
{
    "name": "cost",
    "displayName": "Cost",
    "description": "Usage cost, one row per charge",
    "tags": ["Cost", "Billing"],
    "baseDataSourceName": "httpRequestUnscoped",
    "config": {
        "httpMethod": "get",
        "endpointPath": "/v1/billing/charges",
        "getArgs": [
            { "key": "from", "value": "{{timeframe.start}}" },
            { "key": "to", "value": "{{timeframe.end}}" },
            { "key": "groupBy", "value": "{{groupBy || null}}" },
        ],
        "postRequestScript": "cost.js",
    },
    "matches": "none",
    "ui": [
        {
            "type": "objects",
            "name": "project",
            "label": "Project (optional)",
            "matches": {
                "sourceType": { "type": "oneOf", "values": ["Vercel Project"] },
            },
        },
        {
            "type": "choiceChips",
            "name": "groupBy",
            "label": "Group by",
            "options": [
                {
                    "value": "service",
                    "label": "Service",
                },
                {
                    "value": "project",
                    "label": "Project",
                },
            ],
        },
    ],
    "metadata": [
        {
            "name": "date",
            "displayName": "Date",
            "shape": "date",
            "role": "timestamp",
        },
        {
            "name": "totalCost",
            "displayName": "Cost ($)",
            "shape": [
                "currency",
                {
                    "decimalPlaces": 2,
                    "code": "usd",
                    "thousandsSeparator": true,
                },
            ],
            "role": "value",
        },
        // plus label/string columns projectName, serviceName, serviceCategory,
        // and projectId (visible: false) — ordinary metadata, see the metadata section
    ],
    "timeframes": ["last24hours", "last7days", "last30days"],
}
```

The dashboard then reproduces every original stream as a tile shaping (the exact `group`/`filter`/`sort` syntax, and the post-group column-naming rule, are in [oob-content.md](oob-content.md#shaping-in-the-tile-group-filter-sort)):

- **Cost by Project** → group by `projectName`, aggregate `sum`.
- **Cost by Service** → group by `serviceName`, aggregate `sum`.
- **Daily timeline** → bucket `date` `byDay`, aggregate `sum` (use `byMonth` for a monthly view — no extra stream).
- **Per-project drilldown** → bind the project perspective's dashboard variable into the `objects` filter (see [oob-content.md](oob-content.md)); the same tiles now show that project only.

Those tiles leave `groupBy` unset, so the API returns row-per-charge and the **tile** groups. The param is there for when pushing the grouping to the API pays off — set it (e.g. to `service`) and the API returns pre-aggregated rows, far fewer of them, which also keeps a wide timeframe under the [~6MB cap](#response-size-limit-6mb). Same stream either way; see [Push grouping, filtering and sorting down to the cheapest layer](#push-grouping-filtering-and-sorting-down-to-the-cheapest-layer).

### What the script keeps vs drops

The boundary is: a transformation true for **every** dashboard stays in the stream; a transformation that is **one way of looking** at the data moves to metadata or the tile.

| Stays in `cost.js` (correctness / format / scope)                  | Moves out (presentation)                                     |
| ------------------------------------------------------------------ | ------------------------------------------------------------ |
| Parse NDJSON (`response.body` → records)                           | Grouping / summing → API param if offered, else tile `group` |
| Filter to `ChargeCategory === 'Usage'` (exclude credits, taxes)    | Time bucketing → tile `byDay` grouper                        |
| If the `objects` param has a selection, filter to those project(s) | `Math.round(x * 100) / 100` → metadata `decimalPlaces: 2`    |
| Return one row per charge                                          | `.sort(...)` → [defaultShaping](#defaultshaping) or the tile |

```javascript
// cost.js — parse + correctness-filter + optional scope only; NO grouping/rounding/sorting
const records = response.body
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => JSON.parse(l))
    .filter((r) => r.ChargeCategory === "Usage");

// Optional `project` object-picker parameter (stream `ui` name "project").
// Selected objects arrive at context.config.project as an ARRAY (multi-select),
// each rawId a single-element array. Empty/absent → account-wide, no filter.
const unwrap = (v) => (Array.isArray(v) ? v[0] : v);
const selected = (context.config && context.config.project) || [];
const projectIds = new Set(
    selected.map((o) => unwrap(o.rawId)).filter(Boolean),
);
const scoped = projectIds.size
    ? records.filter((r) => r.Tags && projectIds.has(r.Tags.ProjectId))
    : records;

result = scoped.map((r) => ({
    date: r.ChargePeriodStart,
    projectId: (r.Tags && r.Tags.ProjectId) || "unknown",
    projectName:
        (r.Tags && r.Tags.ProjectName) ||
        (r.Tags && r.Tags.ProjectId) ||
        "unknown",
    serviceName: r.ServiceName,
    serviceCategory: r.ServiceCategory || "",
    totalCost: r.BilledCost || 0,
}));
```

> **Out-of-the-box dashboards don't suffer.** You still ship the same ready-made tiles — each one is a `cost` tile with its `group`/bucket and (for drilldown) its `objects` binding pre-configured in `defaultContent`. The five views survive as five tiles backed by one stream, not five streams.

---

## baseDataSourceName

**`httpRequestScopedSingle`** — one API request per selected object; results combined. Use when the API only accepts one object at a time.

```json
{
    "name": "batterySummary",
    "displayName": "Battery Summary",
    "description": "Current battery state",
    "tags": ["Energy", "Battery"],
    "baseDataSourceName": "httpRequestScopedSingle",
    "config": {
        "httpMethod": "get",
        "endpointPath": "installations/{{object.siteId}}/widgets/BatterySummary",
        "getArgs": [{ "key": "instance", "value": "{{object.instance}}" }]
    },
    "matches": { "sourceType": { "type": "oneOf", "values": ["My Battery"] } },
    "metadata": [...],
    "timeframes": false
}
```

**`httpRequestScoped`** — one API request regardless of how many objects are selected. All selected objects available via `{{objects}}`. Use when the API accepts multiple objects in a single call.

```json
{
    "baseDataSourceName": "httpRequestScoped",
    "config": {
        "httpMethod": "get",
        "endpointPath": "devices/status",
        "getArgs": [
            {
                "key": "ids",
                "value": "{{objects.map(o => o.deviceId).join(',')}}"
            }
        ]
    },
    "matches": { "sourceType": { "type": "oneOf", "values": ["My Device"] } }
}
```

**`httpRequestUnscoped`** — no object selection. Single request with no object context. Use for global/account-level endpoints. Pair with `"matches": "none"`.

```json
{
    "baseDataSourceName": "httpRequestUnscoped",
    "config": { "httpMethod": "get", "endpointPath": "alerts" },
    "matches": "none"
}
```

---

## Stream-level properties

- `name` — internal identifier; derived by camelCasing the display name (e.g. `"CPU Usage"` → `cpuUsage`). **Renaming is a breaking change.**
- `displayName` — shown in the UI.
- `description` — one sentence, no full stop at end. Describe what data the stream returns, not how it gets consumed.

    > ⚠️ Never mention dashboards, tiles, or import — every stream ends up in a dashboard somewhere, so saying so adds no information. This includes rephrasings like "used for import", "used by the X tile", "powers the X dashboard", "for monitoring X".

- `tags` — required on most streams; title case (e.g. `"User"`, `"Security"`, `"Analytics"`). Tags group related streams in the tile editor, so choose them across the whole plugin: not one tag shared by every stream, and not many tags that each cover a single stream. Reuse existing tags from other plugins/data streams where it makes sense. Do not use the plugin name as a tag.

---

## Visibility

Hide a stream from the tile editor when any of these apply:

- **Feeds a tile-editor dropdown only** — another stream references it via `dataInputs[].data.dataStreamName` (e.g. a stream that lists spreadsheets so the user can pick one). Not meant for dashboarding.
- **Powers indexing only** — referenced by `indexDefinitions/*.json` and the rows are awkward as a tile (raw IDs, internal fields). Users see the indexed objects via the built-in `datastream-properties` stream instead.
- **Used only by `configValidation.json`** — sole purpose is testing credentials or access during setup.

If a stream serves a real dashboarding purpose _and_ one of the above, leave it visible — the dashboard use case wins.

```json
"visibility": { "type": "hidden" }
```

---

## matches

Controls whether SquaredUp asks the user to select objects. Target a **single object type** — do not match multiple types in one stream.

```json
// User picks objects of a specific type
"matches": { "sourceType": { "type": "oneOf", "values": ["My Device"] } }

// User picks any object from any plugin
"matches": "all"

// No object selection — global stream
"matches": "none"
```

Available operators on any property: `oneOf`, `notOneOf`, `contains`, `notContains`, `equals`, `notEquals`, `regex`, `notRegex`, `any`.

---

## Expressions

**Any string value anywhere under `config` can contain `{{ ... }}` expressions.** The server walks every string leaf of the config object and substitutes placeholders before the request is sent — there is no allowlist of fields. Common cases are `endpointPath`, `getArgs[].value`, `headers[].value`, and `postBody`, but the same syntax works in any string under `config` (e.g. a paging path, an `errorHandling.path`).

Expressions support **inline JavaScript** inside `{{ }}`:

```
{{objects.map(o => o.siteId).join(',')}}   // comma-separated list
{{paramName.split('/')[0]}}                // first segment of a slash-delimited param
{{object.name.toLowerCase()}}             // transform a property value
```

| Expression                                          | Resolves to                                            |
| --------------------------------------------------- | ------------------------------------------------------ |
| `{{dataSource.fieldName}}`                          | Plugin top-level config field (`ui.json`)              |
| `{{paramName}}`                                     | Data stream's own `ui` config (parameterised streams)  |
| `{{object.propName}}`                               | Property on matched object (`httpRequestScopedSingle`) |
| `{{objects}}`                                       | Array of selected objects (`httpRequestScoped`)        |
| `{{variable1}}`                                     | Selected object(s) from a dashboard variable           |
| `{{timeframe.start}}` / `{{timeframe.end}}`         | ISO 8601 strings                                       |
| `{{timeframe.unixStart}}` / `{{timeframe.unixEnd}}` | Unix epoch seconds                                     |
| `{{timeframe.interval}}`                            | Suggested data resolution, e.g. `PT1M`, `PT1H`         |
| `{{timeframe.enum}}`                                | Timeframe name, e.g. `last24hours`                     |

**Optional args and headers.** When a `getArgs` or `headers` value resolves to `null` or `undefined`, the server drops that entry from the request entirely. So `{{groupBy || null}}` sends `groupBy` only when the stream's `groupBy` param has a value and omits it otherwise — the idiom for an optional query param (and the mechanism behind [pushing optional grouping/filtering down to the API](#push-grouping-filtering-and-sorting-down-to-the-cheapest-layer)).

**Parameterised stream** (one configurable stream instead of many hardcoded ones):

```json
{
    "name": "deviceMetric",
    "displayName": "Device Metric",
    "ui": [{ "name": "metric", "label": "Metric Name", "type": "text" }],
    "config": {
        "endpointPath": "devices/{{object.deviceId}}/metrics",
        "getArgs": [
            { "key": "metric", "value": "{{metric}}" },
            { "key": "start", "value": "{{timeframe.unixStart}}" },
            { "key": "end", "value": "{{timeframe.unixEnd}}" }
        ]
    }
}
```

In OOB dashboard tiles, set the stream parameter in the tile's `dataStream` config.

---

## POST requests

```json
"config": {
    "httpMethod": "post",
    "endpointPath": "queries/_search",
    "postBody": "{{query}}"
}
```

`postBody` can be a template string or a JSON object with expressions:

```json
"postBody": {
    "statement": "{{query}}",
    "database": "{{typeof database !== 'undefined' ? database : undefined}}"
}
```

> ⚠️ **`postBody` must be a JSON object, not a string, if [`paging`](#pagination) uses `realm: "body"`.** The server writes the page-size/cursor/offset value into the body with a path-based `set` that only runs against an object — against a string `postBody` it silently does nothing, and the request goes out without the paging value, with no error.

> ⚠️ **`pageSize.value` is sent exactly as written.** The examples on this page write it as a string (`"value": "100"`), which suits a query argument or header. In the body, an API that checks types rejects `"100"`, so write a number:
>
> ```json
> "pageSize": { "realm": "body", "path": "filters.pageSize", "value": 500 }
> ```

---

## expandInnerObjects

```json
"config": { "expandInnerObjects": true, ... }
```

Flattens nested objects into dot-notation columns (e.g. `{ "patchManagement": { "patchesInstalled": 5 } }` → `patchManagement.patchesInstalled`). Avoids needing a post-request script for simple nested structures.

---

## manualConfigApply

```json
"manualConfigApply": true
```

Shows an **Apply** button instead of running on every config change. Use for expensive or slow queries (e.g. database queries, large search requests).

---

## Pagination

The `paging` block in `config` controls how SquaredUp fetches multiple pages.

Only declare paging an endpoint actually honours: check that its paging parameters change the response. If the endpoint ignores them, SquaredUp re-fetches the same page: a tile repeats rows until the [paging time budget](#paging-time-budget-12s) runs out, an object import fails when pages repeat, and a cache sync fails when the cursor repeats. `"mode": "none"` with the limit written in the README is the better choice there. Before adding paging to a stream with a post-request script, read the [per-page warning](#post-request-scripts).

**Check what the last page returns.** Paging stops when the cursor `in` reads is missing, empty, `null`, `false` or `0`. An API that still returns a cursor on its last page and marks the end some other way (`"hasMore": false`) keeps paging, and the failures above follow. Set the cursor yourself in a post-request script to fix it (see [Setting the paging cursor from a script](#setting-the-paging-cursor-from-a-script)).

**No paging:**

```json
"paging": { "mode": "none" }
```

**Next-URL** — API returns a URL for the next page in the response body or a header:

```json
"paging": {
    "mode": "nextUrl",
    "pageSize": { "realm": "queryArg", "path": "max", "value": "100" },
    "in": { "realm": "payload", "path": "pageDetails.nextPageUrl" }
}
```

**Next-URL via `Link` header** — API returns pagination links in a standard HTTP `Link` header (RFC 8288) instead of the body, e.g. GitHub, Checkly:

```json
"paging": {
    "mode": "nextUrl",
    "pageSize": { "realm": "queryArg", "path": "per_page", "value": "100" },
    "in": { "realm": "webLink", "path": "next" }
}
```

> ⚠️ For `realm: "webLink"`, `path` is the link's **rel name** (`next`, `prev`, `last`, `first`), not a JSON path — the server parses the `Link` header and looks up that rel. This differs from every other realm, where `path` is a dot-notation path or header name.

> ⚠️ Whatever value `in` extracts (`payload`, `header`, or `webLink`) is used as the **complete URL for the next request** — it is not appended to `baseUrl`/`endpointPath`. The API must return a fully-qualified URL; a relative path will break pagination.

`pageSize` is optional on every mode — omit it (or set `"pageSize": { "realm": "none" }`) when the API has no separate page-size parameter, e.g. a `nextUrl` response whose URL already encodes the page size:

```json
"paging": {
    "mode": "nextUrl",
    "in": { "realm": "payload", "path": "pageDetails.nextPageUrl" }
}
```

**Token** — API returns a cursor/token to send with the next request:

```json
"paging": {
    "mode": "token",
    "pageSize": { "realm": "queryArg", "path": "limit", "value": "100" },
    "in": { "realm": "payload", "path": "meta.next_cursor" },
    "out": { "realm": "queryArg", "path": "cursor" }
}
```

**Offset** — increments a page number or row offset:

```json
"paging": {
    "mode": "offset",
    "pageSize": { "realm": "queryArg", "path": "limit", "value": "100" },
    "offset": {
        "mode": "page",
        "rowCountIn": { "realm": "payloadArraySize", "path": "items" },
        "base": 1
    },
    "out": { "realm": "queryArg", "path": "page" }
}
```

> For a `payload`/`payloadArraySize` path (`in`, `rowCountIn`), use `"."` to mean "the response body itself is the array" — unlike [`pathToData`](#pathtodata), where a root-level array means omitting the field entirely, an empty/omitted `path` here is not equivalent to `"."`.

**`realm` options differ per field — they are not interchangeable:**

| Field                              | Valid `realm` values                     |
| ----------------------------------- | ----------------------------------------- |
| `pageSize`                          | `none`, `queryArg`, `header`, `body` (POST only) |
| `out` (token/offset)                | `queryArg`, `header`, `body` (POST only)  |
| `in` on `nextUrl`                   | `header`, `payload`, `webLink`            |
| `in` on `token`                     | `header`, `payload`                       |
| `offset.rowCountIn`                 | `header`, `payload`, `payloadArraySize`   |

`offset.mode`: `"page"` (increments 1,2,3…) or `"row"` (increments by the number of rows actually returned, read via `rowCountIn` — not necessarily the configured `pageSize`).

---

## errorHandling

```json
// Extract error message from a response field
"errorHandling": { "type": "path", "realm": "payload", "path": "error.message" }

// Custom script — access response (.status, .body) and data
"errorHandling": { "type": "script", "script": "errorHandling/incidents.js" }
```

### Script files

Reference the script as a file — the same mechanism [`postRequestScript`](#post-request-scripts) uses. Place the file in `dataStreams/scripts/errorHandling/`, named after the stream's `name` field, and set `script` to its path relative to `dataStreams/scripts/` — **the `.js` extension is required** (a bare `.js` path with no newline is what marks the value as a file reference; deploy inlines the file's source, and an unresolvable reference is a validation error).

Script file (`dataStreams/scripts/errorHandling/incidents.js`) — `{{ ... }}` expressions work in script files too:

```javascript
const apiMsg = data && (data.message || data.error);

result = apiMsg || ('Request failed with HTTP ' + response.status);
```

---

## pathToData

Selects a path within the response body; each element of the resolved array becomes one row:

```json
"config": { "httpMethod": "get", "endpointPath": "devices", "pathToData": "data.items" }
```

If the response body is already a root-level array, omit `pathToData` entirely — the plugin iterates the root array directly. No script needed.

Works on primitives too — a string, number, or boolean at the path is returned as a single row with a `result` column.

> `rowPath` is a legacy alternative — use `pathToData` for new streams.

---

## timeframes

```json
"timeframes": false                          // current state only — no timeframe picker
"timeframes": true                           // all timeframes available (default)
"timeframes": ["last24hours", "last7days"]   // limit to specific options
```

**Canonical enum values** — these are the only valid entries in a `timeframes` array. Anything else fails validation with an opaque `✖ Invalid input`. **They are _not_ the values `defaultTimeframe` takes** — that field accepts only `"none"` or `"dashboard"` (see below).

```text
last1hour    last12hours   last24hours   last7days   last30days
thisMonth    thisQuarter   thisYear
lastMonth    lastQuarter   lastYear
none
```

`none` is only valid when `supportsNoneTimeframe` is set (see below).

**Apply both ends of the range.** A stream that filters by timeframe must pass both the start and the end to the API (or clamp to both in its script). Filtering only on the start, or looping up to now instead of the end, looks right for "last 7 days" but over-returns for closed windows such as `lastMonth` or `lastQuarter`.

JSON-only timeframe properties (not settable via the Save as data stream modal):

```json
"supportsNoneTimeframe": true      // adds "None" as a valid option
"defaultTimeframe": "none"         // new tiles default to "None"
"requiresParameterTimeframe": true // timeframe params always injected even without user selection
```

⚠️ **`defaultTimeframe` accepts exactly two values: `"none"` or `"dashboard"`.** It is not a timeframe enum — `"last7days"` and every other value from the list above fail validation with `Invalid value — expected one of: none, dashboard (path: defaultTimeframe)`. It chooses where a new tile's timeframe comes from, not which range it opens on:

- `"dashboard"` (the default when omitted) — the tile inherits the dashboard's timeframe.
- `"none"` — the tile **opens** on "None"; every other entry in `timeframes` stays selectable. This is not the same as `timeframes: false`, which removes timeframe support altogether — availability comes from `timeframes`, `defaultTimeframe` only picks the starting selection. Pair it with `supportsNoneTimeframe: true` so "None" is a valid option in the first place.

**There is no way to make a new tile default to a specific range.** If a range is wrong for the stream, remove it from `timeframes` so it can't be selected at all — restricting the array is the only lever you have.

### Response size limit (~6MB)

The Lambda that runs a stream caps its response at ~6MB. Exceeding it surfaces as a `Function.ResponseSizeTooLarge` 500 — not a validation error. Long timeframes are the usual trigger: a wide range × a fine interval returns far more rows than a short one.

Remediation:

- **If the endpoint can group, filter, or bucket server-side, push that down** (see [Push grouping, filtering and sorting down to the cheapest layer](#push-grouping-filtering-and-sorting-down-to-the-cheapest-layer)) — pre-aggregated rows are far smaller than raw ones, and this is often the only fix when even a short timeframe overflows.
- Remove a timeframe that fails whether the stream is read live or from a cache (see [Prove each timeframe](#prove-each-timeframe)). `defaultTimeframe` can't steer new tiles to a shorter range (it only takes `"none"` or `"dashboard"`, see [timeframes](#timeframes)), so any tile can select a range you keep.
- **Apply the same restriction to every sibling stream on the same endpoint family.** If one stream on an endpoint overflows at `last30days`, its siblings hitting the same (or a heavier) endpoint will too — fixing only the one you happened to test leaves the rest broken.

**A smaller `pageSize` is not a fix.** The cap applies to each page and to the combined result, so a smaller page only helps when a single page is over it. It also means more pages, and a tile has a time budget for paging (below). Below the cap, a smaller page can turn the 500 into incomplete data with no error.

### Paging time budget (~12s)

A tile reads all of a stream's pages within about 12 seconds. When the time runs out, SquaredUp returns the rows read so far with a warning on the tile ("The request timed out. The tile may not display all available data.") rather than an error, and caches that partial result. The number of rows a tile gets therefore depends on the page size and on how fast the API answers: one plugin returned 1,400 rows at a page size of 50 and 2,500 at 100, for a window holding about 10,000.

A cache works differently. Users can cache a stream (Settings > Cache), and the cache syncs it by reading one page per step, so this time budget doesn't apply. The ~6MB cap still applies to each page. But a cache can only use a timeframe the stream's `timeframes` allows (an unsupported one is replaced with a supported one), so removing a timeframe because live tiles cut it short also stops users caching it. Keep it instead (below).

#### Prove each timeframe

For each timeframe you offer, test the stream at that timeframe on the largest account you have:

1. Read the last page in the output's `requests` (see [testing.md](testing.md#requests--the-plugin-diagnostics-raw-api-exchange)). If it still says there's another page (a next-page cursor or URL, or the API's own marker such as `"hasMore": true`), paging was cut short. If a script works out the cursor from the rows instead (NinjaOne's `devices.js`), the response has no marker, so check whether the last page came back full.
2. Test again at a second page size and compare `data.metadata.rawRowCount`. The counts must match. A count that changes with the page size means the result was cut short.

Passing both checks isn't proof on its own. They can't see an API that caps its total result and stops returning a cursor (see [Filter and count in the API](#push-grouping-filtering-and-sorting-down-to-the-cheapest-layer)), so compare against a count from the API or its documented limit too.

A timeframe that fails only because paging is cut short can stay: a live tile shows the rows it read with a warning, and a cache of the stream gets every row. List those timeframes in the README's limitations and say they are only complete when the stream is cached. Remove a timeframe only when it fails cached as well as live.

Choose `pageSize` for the per-page cap, not to control the total.

---

## defaultShaping

Sets default sort/group/aggregate behaviour when a tile is first added:

```json
"defaultShaping": { "sort": { "by": [["rank", "asc"]] } }
```

---

## metadata — column definitions

```json
{ "name": "voltage", "displayName": "Voltage (V)", "shape": "number" }
{ "name": "status", "displayName": "Status", "shape": "state" }
{ "name": "label", "displayName": "Name", "shape": "string", "role": "label" }
{ "name": "ts", "displayName": "Time", "shape": "string", "role": "timestamp" }
{ "name": "id", "displayName": "ID", "shape": "string", "visible": false }
{ "pattern": ".*" }   // catch-all: include all columns, infer types from values
```

Always use `displayName` — column names in scripts are often terse API field names.

**Column inclusion — choose one approach:**

- **All columns**: include `{ "pattern": ".*" }` as the last entry.
- **Explicit set only**: list each column; unlisted columns are hidden.
- **Mix**: list specific columns with shapes/roles, then add the pattern for the rest.

**Type inference**: SquaredUp infers column types from the JS primitive returned. Return the correct primitive type from your script — don't coerce to string. Declared `shape` overrides inference. A list is the exception — it is never inferred; an array is serialised to a JSON string unless the column declares the `array` shape (see [List columns](#list-columns-array-shape)).

### Shapes

_Value_

| Shape       | Notes                                                                    |
| ----------- | ------------------------------------------------------------------------ |
| `"string"`  | Plain text                                                               |
| `"number"`  | Numeric. Options: `decimalPlaces` (0–10), `thousandsSeparator` (boolean) |
| `"boolean"` | Boolean                                                                  |

_Time_

| Shape            | Notes                                                                              |
| ---------------- | ---------------------------------------------------------------------------------- |
| `"date"`         | Date/datetime. Options: `format` (e.g. `"dd/MM/yyyy"`), `timeZone`, `inputPattern` |
| `"seconds"`      | Duration in seconds. Options: `formatDuration`, `decimalPlaces`                    |
| `"milliseconds"` | Duration in milliseconds                                                           |
| `"minutes"`      | Duration in minutes                                                                |

_Math_

| Shape       | Notes                                                                     |
| ----------- | ------------------------------------------------------------------------- |
| `"percent"` | Percentage 0–100. Options: `asZeroToOne` (multiply by 100 before display) |

_Data size_ (auto-scale, 1024 factors): `"bytes"`, `"kilobytes"`, `"megabytes"`, `"gigabytes"`, `"terabytes"`, `"petabytes"`, `"exabytes"`, `"zettabytes"`, `"yottabytes"`

_Data rates_:

- Metric bit rates (×1000): `"bitspersecondmetric"`, `"kilobitspersecond"`, `"megabitspersecond"`, `"gigabitspersecond"`, `"terabitspersecond"`
- Binary bit rates (×1024): `"bitspersecondbinary"`, `"kibibitspersecond"`, `"mebibitspersecond"`, `"gibibitspersecond"`, `"tebibitspersecond"`
- Decimal byte rates (×1000): `"bytesperseconddecimal"`, `"kilobytespersecond"`, `"megabytespersecond"`, `"gigabytespersecond"`, `"terabytespersecond"`
- Binary byte rates (×1024): `"bytespersecondbinary"`, `"kilobytespersecondbinary"`, `"megabytespersecondbinary"`, `"gigabytespersecondbinary"`, `"terabytespersecondbinary"`

_Currency_: `"usd"`, `"eur"`, `"gbp"`, `"currency"` (options: `code` e.g. `"jpy"`)

_Special_

| Shape          | Notes                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------- |
| `"state"`      | Health dot. Values: `success`, `warning`, `error`, `unknown`, `unmonitored`. Options: `map` |
| `"url"`        | Hyperlink. Options: `label` (static or template e.g. `"{{column.name}}"`)                   |
| `"json"`       | JSON display                                                                                |
| `"guid"`       | GUID                                                                                        |
| `"customunit"` | Custom unit label. Options: `prefix`, `separator`                                           |

_List_

| Shape     | Notes                                                                                                  |
| --------- | ------------------------------------------------------------------------------------------------------ |
| `"array"` | A list of values. Options: `itemShape` (any shape above). See [List columns](#list-columns-array-shape) |

**With options** — use the `[name, options]` form when you need formatting options:

```json
{ "name": "price", "shape": ["number", { "decimalPlaces": 2 }] }
{ "name": "expiry", "shape": ["date", { "format": "dd/MM/yyyy" }] }
{ "name": "updatedAt", "shape": ["date", { "format": "dd/MM/yyyy hh:mm", "timeZone": "Etc/UTC" }] }
{ "name": "health", "shape": ["state", { "map": { "success": ["ok","active"], "error": ["failed","down"], "warning": ["degraded"] } }] }
{ "name": "cost", "shape": ["currency", { "code": "jpy" }] }
```

### List columns (`array` shape)

When a field holds several values — tags, topics, IP addresses, environments — and should stay a list, declare the `array` shape:

```json
{ "name": "topics", "displayName": "Topics", "shape": ["array", { "itemShape": "string" }] }
{ "name": "ports", "displayName": "Ports", "shape": ["array", { "itemShape": ["number", { "thousandsSeparator": false }] }] }
{ "name": "seenAt", "displayName": "Seen at", "shape": ["array", { "itemShape": "date" }] }
```

Without it the platform serialises the array to a JSON string (`"[\"devops\",\"cli\"]"`). Don't work around that by joining to a comma-separated string or adding a display twin of the column: one list column feeds table display, tile filtering, the import and `objectPropertyPath` read-back.

**`itemShape`** takes any shape from the tables above, in either form: a name (`"string"`, `"number"`, `"boolean"`, `"date"`, `"url"`, `"state"`, `"bytes"`, `"seconds"`, `"percent"`, …) or `[name, options]`. Each member is converted to and formatted as that shape. `"shape": "array"` with no `itemShape` infers it from the first non-null member. Declare it anyway, so the column's type doesn't depend on whichever row came first.

**The value** is a real JS array of primitives: the raw API array via `pathToData`, or an array your script builds (split a delimited string here, rather than in the tile). A serialised JSON array string, for example from a `valueExpression`, is parsed back into members too.

| Member                                         | Result                                                                                                 |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `null`                                         | Dropped                                                                                                |
| An object, alongside primitives                | Dropped                                                                                                |
| Every member an object (`[{ "name": "a" }]`)   | The whole cell stays a JSON string. Map to primitives in the script first: `tags.map((t) => t.name)`   |
| Not convertible (`"abc"` with a `number` item) | The whole cell becomes no data, not a shorter list                                                     |
| Empty list                                     | An empty list, rendered blank                                                                          |

**Downstream behaviour:**

- **Display:** the members are joined with `, `.
- **Tile filters** test each member. `contains` and `equals` keep a row if any member matches, and a negated filter drops a row if any member matches. Numeric and date comparisons need a `number` or `date` `itemShape`. They are refused on a list of strings, just as on a string column.
- **Not a scalar:** a list column is never picked as a tile's value column, so scalar, gauge and bar tiles still need a separate numeric column.
- **Import:** a list column mapped into `objectMapping.properties` is written as a multi-value graph property. See [index-defs.md](index-defs.md).
- **Read-back:** an `objectPropertyPath` column that reads a list property must declare the `array` shape as well. Without it you get only the first value. See [Object property lookup](#object-property-lookup).

### Roles

| Role          | Description                                                                  |
| ------------- | ---------------------------------------------------------------------------- |
| `label`       | Primary display name for the row                                             |
| `value`       | Primary data value (used by scalar tiles)                                    |
| `timestamp`   | Time axis column for line graphs                                             |
| `id`          | Unique row identifier                                                        |
| `sourceId`    | Object identifier — enables drilldowns when paired with a fixed `sourceType` |
| `link`        | Hyperlink or navigation field                                                |
| `unitLabel`   | Measurement unit identifier                                                  |
| `comparison`  | Enables comparative analysis                                                 |
| `computed`    | Derived or calculated field                                                  |
| `description` | Supplementary explanatory content                                            |
| `none`        | No specific role                                                             |

### Column expressions

Use `valueExpression` or `formatExpression` to transform per-row data without a post-request script. Both use `{{ ... }}` syntax; inside the expression, `$['columnName']` reads the current row's value for that column.

> ⚠️ **`$['columnName']` only works for columns that are declared in `metadata`.** If the column you want to read is not listed as a metadata entry, the expression receives `undefined`. This applies to both `computed: true` and regular (non-computed) columns. If you need to derive a value from a response field that you don't want to show in the UI, declare the field in metadata with `"visible": false` so the expression can reference it.

> ⚠️ **Don't use `computed: true` just to rename a column.** A `computed` entry whose entire expression is `{{ $['otherField'] }}` is redundant — declare `otherField` directly in metadata and use `displayName` to rename it. Only use `computed: true` when the column doesn't exist in the response at all and must be synthesised (e.g. a constant `sourceType`, or a value derived from two or more other columns).

**`valueExpression`** — computes the column's **actual value**. Sorts, aggregations, shape inference, and downstream tile features all see the result. Uses js evals, so supports most js methods.

With `"computed": true`, the column doesn't have to exist in the response — empty rows are materialized and the expression fills them. Use this to derive a new column from other columns:

```json
{
    "name": "complianceState",
    "displayName": "Compliance State",
    "computed": true,
    "valueExpression": "{{ $['softwareStatus'] }}",
    "shape": [
        "state",
        {
            "map": {
                "success": ["Compliant"],
                "error": ["Not Compliant"]
            }
        }
    ]
}
```

If the column `softwareStatus` doesn't appear in metadata, `$['softwareStatus']` is `undefined` and the expression silently returns nothing. Add it explicitly if needed:

```json
{ "name": "softwareStatus", "visible": false }
```

Without `computed: true`, `valueExpression` overrides the value of a column that's already in the response — useful for building a derived link from raw fields:

```json
{
    "name": "link",
    "valueExpression": "{{ $['status'] !== 'success' ? `https://status.example.com/#${$['id']}` : '' }}",
    "shape": ["url", { "label": "" }]
}
```

**`formatExpression`** — changes only the **displayed string** for a column. The underlying raw value is untouched, so sorting, aggregations, and rollups still operate on the original value.

Use it when the API returns a value in one unit but you want to display another, or to map enum codes to friendly labels for display only:

```json
{ "name": "download_kbps", "displayName": "Download Speed",
  "formatExpression": "{{ $['download_kbps'] / 1000 }} Mbps", "shape": "number" }

{ "name": "impact",
  "formatExpression": "{{ ({ maintenance: 'Maintenance', degradedPerformance: 'Degraded Performance' })[$['impact']] || $['impact'] }}" }
```

> If the transformed value needs to participate in math, sort, or aggregation, use `valueExpression`. `formatExpression` is display-only and the raw value still flows downstream.

### Drilldown metadata entry

Links a column's cells to an indexed object, opening one of the plugin's dashboards with its variable set to that object:

```json
{
    "name": "deviceName", // column whose cells link
    "sourceId": "deviceId", // column whose value is the object's sourceId (can be this column)
    "sourceType": "My Device", // MUST be a fixed string — cannot be dynamic
    "drilldown": { "pluginDashboardPath": "devices/device-health" } // the plugin dashboard to open
}
```

> ⚠️ `sourceType` must be a hardcoded string. Dynamic per-row sourceType is not supported.

- **Without `drilldown`, the column only links in organizations with the Observability Graph**, where it opens the object's graph drilldown. Elsewhere it doesn't link at all. With `drilldown`, the Graph still opens the object's drilldown, on that dashboard.
- **`pluginDashboardPath`** is the dashboard's path within the plugin: each folder under `defaultContent/`, then the dashboard's `name` (not its file name), each lowercased with spaces and punctuation turned into `-`. `defaultContent/Devices/device.dash.json` named `Device Health` is `devices/device-health`. A typo, a rename or a moved folder breaks the link silently: the platform ignores a `drilldown` it can't use rather than failing validation.
- **Point it at a perspective for the type**: a dashboard whose variable's [scope](oob-content.md#scopesjson) holds the column's `sourceType`. Where the type has several, pick the one that fits what the stream shows. If the plugin has no dashboard for the type, leave `drilldown` out.
- **Give every linking column its own `sourceType`**, even when its `sourceId` column has one: differently named columns are separate. Entries with the same `name` merge, so a second `{ "name", "sourceId", "sourceType", "drilldown" }` entry for an existing column works too.
- **`"drilldown": false`** turns off a link the column would otherwise have, including the Graph's. Don't use it to mean "no dashboard".

> ⚠️ **Blocks tiles** also require `linkColumn` in the viz config set to the same column as `name` in the drilldown entry. Without it, blocks render but don't navigate.

### Object property lookup

Replace a raw ID column with a human-readable property from a related indexed object:

```json
{ "name": "AgentName", "sourceId": "AgentID", "sourceType": "my-agent", "objectPropertyPath": "name" }

// Combine properties
{ "name": "AgentLabel", "sourceId": "AgentID", "sourceType": "my-agent",
  "objectPropertyPath": "name", "valueExpression": "{{ object.name }} ({{ object.company }})" }

// Read back a multi-value property — the array shape returns every value, not just the first
{ "name": "repoTopics", "displayName": "Repository topics", "sourceId": "repoId", "sourceType": "Repository",
  "objectPropertyPath": "topics", "shape": ["array", { "itemShape": "string" }] }
```

Appending a related object's list property this way lets tiles filter and group a stream's rows by it (e.g. issues filtered by their repository's topics). See [List columns](#list-columns-array-shape).

These columns link to the object too, so give them a `drilldown` as in [Drilldown metadata entry](#drilldown-metadata-entry).

---

## Post-request scripts

Scripts run after the HTTP response is received. Input is `data` (parsed JSON body). Set `result` to an array of row objects.

> ⚠️ **On a paged stream the script runs once per page and sees only that page.** SquaredUp concatenates each page's `result`. Anything that needs the whole result set is wrong once there is a second page: de-duplicating, pairing related records (an alert and the event that clears it), totals, counts or unions. Turning paging on does not fix this, it causes it. Either derive the value from data within each record (one plugin used each alert's own link to its clearing event instead of searching the page for it), push the work to the API, or leave it to the tile's `group`/`aggregate`, which runs on the combined rows. (For a datasource-level script that runs _before_ every request — custom auth flows — see [Pre-request scripts](metadata.md#pre-request-scripts-custom-auth-flows) in metadata.md.)

### Wiring a script to a stream

Set `postRequestScript` inside `config` to the script's filename — **the `.js` extension is required**. Name the file after the stream's `name` field and place it in `dataStreams/scripts/`. ([errorHandling scripts](#errorhandling) use the same file-reference mechanism, from the `errorHandling/` sub-folder.)

Stream JSON (`dataStreams/incidents.json`):

```json
{
    "name": "incidents",
    "displayName": "Incidents",
    "description": "All open incidents grouped by severity",
    "tags": ["Incidents"],
    "baseDataSourceName": "httpRequestUnscoped",
    "config": {
        "httpMethod": "get",
        "endpointPath": "incidents",
        "postRequestScript": "incidents.js"
    },
    "matches": "none",
    "metadata": [{ "pattern": ".*" }],
    "timeframes": false
}
```

Script file (`dataStreams/scripts/incidents.js`):

```javascript
// dataStreams/scripts/incidents.js
result = (data.groups || []).flatMap((group) =>
    group.items.map((item) => ({ severity: group.severity, ...item })),
);
```

> ⚠️ `pathToData` is **ignored** when `postRequestScript` is set. The script receives the raw response body as `data` regardless of `pathToData`, so leaving both configured is dead config — pick one. If a script isn't actually needed, drop it and use `pathToData` alone.

---

> ⚠️ **Don't imitate existing plugins on this.** Many shipped plugins use scripts where they shouldn't — they predate `valueExpression` / `expandInnerObjects` or were never refactored. Evaluate against the checklist below, not against precedent.

### Default: no script

Most streams that look like they need one don't. Run through this checklist first — if every line of the script you were about to write resolves to a row in this table, delete it before you write it:

| Need                                                      | Use instead                                                                              |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Navigate to a nested array                                | `pathToData: "a.b.items"`                                                                |
| Each row is a primitive (string/number) you need to parse | `pathToData` + `valueExpression` reading `$['result']`                                   |
| Flatten one level of nested object per row                | `expandInnerObjects: true` (produces `nested.field` columns)                             |
| Constant column value per row (e.g. fixed sourceType)     | `{ "name": "sourceType", "computed": true, "valueExpression": "My Type" }`               |
| Derive one column from others on the same row             | `valueExpression: "{{ $['a'] + $['b'] }}"` (add `"computed": true` if not in response)   |
| Coerce `"unknown"` / `"n/a"` / `""` to null for a numeric | `valueExpression: "{{ ['unknown','n/a',''].includes($['x']) ? null : Number($['x']) }}"` |
| Count an array on the row                                 | `valueExpression: "{{ ($['arr'] \|\| []).length }}"`                                     |
| Rename for display only                                   | `displayName` in the column's metadata entry                                             |
| Map enum codes to friendly labels                         | `state` shape with `map` (or `formatExpression` for non-state)                           |

If a script does nothing beyond items in this table, delete it.

### When a script IS the right tool

Use scripts ONLY for transformations that can't be expressed declaratively:

- Flattening **deeply nested** (>1 level) or **array-into-rows** structures
- Filtering rows based on cross-field logic
- Deduplicating
- Joining values across rows (rankings, running totals)
- Anything that needs `_.groupBy` or similar reduce-style operations
- Parsing a **non-JSON response body** (NDJSON, CSV, plain text) — the handler only auto-parses JSON and XML (see [Parsing non-JSON responses](#parsing-non-json-responses))

Renaming, flattening single-level nesting, value coercion, adding constant columns, and `data.items.map(...)` reshapes are **never** valid reasons.

### Available globals

Scripts have access to `data`, `response` (the raw HTTP response — `.status`, `.headers`, `.body`), `context`, `fetch`, and **lodash** (`_`). `fetch` reaches only the base URL's domain unless the plugin lists more hosts in `allowedScriptHosts` — see [Fetching other hosts](metadata.md#fetching-other-hosts).

```javascript
// dataStreams/scripts/myStream.js
_.groupBy(items, "type");
_.uniqBy(items, "id");
_.orderBy(items, ["name"], ["asc"]);
```

### Setting the paging cursor from a script

A script can also set `pagingContext`. It replaces the cursor that `paging.in` read from the response, and `undefined` ends paging. Use it when the API marks its last page some other way than leaving the cursor out:

```javascript
// The API returns a cursor on every page and "hasMore": false on the last one.
pagingContext = data.hasMore ? context.outputPagingContext : undefined;
```

Read the cursors from `context`: `context.outputPagingContext` is the one `paging.in` read from this response, and `context.pagingContext` is the one this page was requested with. Don't read the `pagingContext` variable itself. Until the script sets it, it holds a placeholder, not a cursor.

The same approach works for a cursor that isn't in the response at all, such as the last row's id (NinjaOne's `devices.js`). Keep `paging` declared in the stream so the cursor is sent through `out`.

### The context object

```javascript
// dataStreams/scripts/myStream.js
context.objects; // array of selected objects (their indexed properties)
context.objects[0]; // first selected object — use with httpRequestScopedSingle
context.timeframe; // { start, end, unixStart, unixEnd, interval, enum }
context.config; // current stream parameters (values set by the user in the tile)
```

> ⚠️ **`context.objects` (scope) vs `context.config.<name>` (an `objects` parameter) are different things — don't cross them.**
>
> | Source                  | Global                                                                          | Filled by                                                                                   | Shape                                                                         |
> | ----------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
> | **Scope**               | `context.objects`                                                               | the stream's `matches` (`httpRequestScopedSingle`) or `--object` in test mode               | array of object envelopes                                                     |
> | **`objects` parameter** | `context.config.<name>` (the field's own `name`, e.g. `context.config.project`) | a tile-editor `objects` picker, or a dashboard variable bound via `dataSourceConfig.<name>` | array of object envelopes (multi-select), each property (`rawId` included) a single-element array |
>
> A **consolidated** stream (`matches: "none"` + an optional `objects` param — see [One stream per shape](#one-stream-per-shape)) reads `context.config.<name>`, **not** `context.objects` (which is empty for it). Confusing the two means the filter silently never matches and the stream returns account-wide rows even when an object is selected.
>
> ⚠️ **Properties you added via `objectMapping.properties` arrive on `context.objects[N]` as arrays.** The graph stores user-defined indexed properties as multi-valued, and the script context preserves that shape — so a scalar like `url` shows up as `["https://..."]`. Templates (`{{object.url}}`) auto-unwrap single-element arrays; the script context does not. Unwrap before comparing:
>
> ```javascript
> const prop = (p) => (Array.isArray(p) ? p[0] : p);
> result = (data || []).filter((row) =>
>     (row.relatedUrls || []).includes(prop(context.objects[0]?.url)),
> );
> ```
>
> Common failure mode: `(arr || []).includes(scalar)` silently returns nothing because the script is comparing array-to-string.
>
> **Always-scalar fields** — these come from the entity envelope, not the indexed property bag, and don't need unwrapping.
>
> | Field on `context.objects[N]` | Type     | What it is                                                                                                                       |
> | ----------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------- |
> | `id`                          | `string` | Internal graph node id                                                                                                           |
> | `sourceId`                    | `string` | Source-side id (value from `objectMapping.id`)                                                                                   |
> | `rawId`                       | `string` | The raw `objectMapping.id` value without the `sourceType~` prefix — usually what scripts want when calling the API for an object |
> | `name`                        | `string` | Display name (alias of `displayName`)                                                                                            |
> | `displayName`                 | `string` | Display name                                                                                                                     |
> | `type`                        | `string` | The `sourceType`                                                                                                                 |
> | `tenant`                      | `string` | Tenant id                                                                                                                        |
> | `configId`                    | `string` | Plugin config instance id                                                                                                        |
> | `workspaceId`                 | `string` | Workspace id (absent on workspace nodes themselves)                                                                              |
>
> Everything else — anything you added via `objectMapping.properties` in `indexDefinitions/` — needs the defensive unwrap above.

### Type primitives

Return actual JS number primitives for numeric columns — returning `"29.19"` (string) instead of `29.19` (number) causes the column to show as String type.

### Deduplication pattern

This de-duplicates within one response. On a paged stream it only removes duplicates within each page (see the warning under [Post-request scripts](#post-request-scripts)).

```javascript
// dataStreams/scripts/myStream.js
const seen = new Set();
const devices = [];

for (const record of data?.records || []) {
    const key = `${record.type}-${record.instance}`;
    if (seen.has(key)) continue;
    seen.add(key);
    devices.push({ sourceId: key, name: record.name, sourceType: "My Device" });
}

result = devices;
```

### Parsing non-JSON responses

The handler auto-parses only **JSON** and **XML** response bodies into `data`. For any other format (NDJSON, CSV, plain text), `data` is `undefined` — the handler ran `JSON.parse` on the body, it threw, and the error was swallowed. The raw text is still available as `response.body`, so parse it yourself.

NDJSON (one JSON object per line):

```javascript
// dataStreams/scripts/myStream.js
result = response.body
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => JSON.parse(line));
```

The same approach applies to CSV or plain text — split and parse `response.body` into row objects, then assign the array to `result`.
