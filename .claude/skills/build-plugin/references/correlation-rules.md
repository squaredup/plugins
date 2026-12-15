# correlationRules/ Reference — relationships between imported objects

Import definitions create **objects** (graph vertices). Nothing in `indexDefinitions/*.json` creates a **relationship** between them. Relationships come from correlation rules: one JSON file per rule in `v1/correlationRules/`, each describing "when this property on object A equals that property on object B, draw an edge".

Edges are what make a Pod appear under its Node, a device under its site, an alert under the resource that raised it — they drive the object drilldown graph, perspective scoping, and relationship-aware tiles.

---

## File layout

```text
my-plugin/
  v1/
    correlationRules/
      relate-device-to-site.json
      relate-alert-to-device.json
```

- **The filename (minus `.json`) is the `ruleName`** — the stable identifier used to match rules across plugin upgrades. Same filename on the next deploy = the rule is updated in place; a filename that disappears = the rule is removed: each data source drops it at its next import, and a background cleanup deletes its edges within about half an hour. **Renaming a file deletes the old rule and creates a new one**, so keep filenames stable once shipped.
- Rules deploy automatically with the plugin — the CLI zips the whole plugin folder, and `squaredup validate` reports `Correlation Rules: N` in its summary.
- One rule per file. There is no index or manifest to register them in.

---

## What you write vs what the platform stamps

Write only the rule's *shape*. Don't write these fields — the platform fills them in. `validate` doesn't reject them, so it won't tell you if you do:

| Field                                     | Filled in by                                                                                   |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `ruleName`                                | the filename (a value in the file is overwritten)                                               |
| `ruleType`                                | inferred from the file's shape at deploy (a value in the file is overwritten)                   |
| `schemaVersion`                           | always `2` (overwritten)                                                                        |
| condition `id`s                           | filled in when missing. `conditionLogic` refers to conditions by array position, not by id      |
| `pluginId` (rule, source, target, bridge) | deploy time — scoped to this plugin. Writing both `pluginId` and `configs` on one leg fails validation |
| `origin`                                  | deploy time                                                                                     |
| `configs`                                 | added per data source when the rule is evaluated                                                |

Never write a top-level `id` either. It isn't overwritten: it is carried into the stored rule, where it can label the rule's edges with the wrong rule id.

One consequence worth knowing: **a plugin rule can only relate object types from its own plugin.** Cross-plugin correlation exists, but only as a user-authored rule in Settings → Correlation Rules, or a platform rule from SquaredUp's catalog — a plugin can't ship one.

---

## The four shapes

Write the shape you want; the platform works out the rule type on install. Each shape is recognised purely from the fields present in the file, so there is nothing to declare:

| Shape      | What it does                                                              | Recognised by                              |
| ---------- | ------------------------------------------------------------------------- | ------------------------------------------ |
| **Relate** | Draws a labelled edge between two object types                            | the default — no `bridge`, no `objectGroup`, and `labels.forward` isn't `"is"` |
| **Bridge** | Relates source to target *through* a third, joining object type           | a `bridge` leg is present                   |
| **Group**  | Buckets source objects under a synthesised grouping object                | `target` is an `objectGroup`                 |
| **Merge**  | Marks the two objects as the same thing, via a combined object, instead of relating them | `labels.forward` is `"is"`, ignoring case and surrounding spaces |

The platform has two further rule types — **semantic** (fuzzy name matching) and **direct** (one specific object to one other) — that a plugin **cannot** ship; they only exist as user-authored rules. Writing `semanticThreshold` into a file doesn't produce a semantic rule, it produces a Relate rule with no conditions, which fails validation.

---

## Relate — the default shape (95% of what you'll write)

```json
{
    "displayName": "Node runs Pod",
    "source": {
        "types": "Pod"
    },
    "target": {
        "types": "Node"
    },
    "conditions": [
        {
            "sourceProperty": "nodeName",
            "operator": "equals",
            "targetProperty": "name"
        }
    ],
    "labels": {
        "forward": "scheduled on",
        "reverse": "hosts"
    }
}
```

- **`displayName`** — how the rule reads in Settings → Correlation Rules. It falls back to the filename when omitted, so always write one. Name the *relationship*, source-first: "Node runs Pod", "Device reports to Site".
- **`source.types` / `target.types`** (required) — a `sourceType` string, or an array of them. **Must exactly match `objectTypes` entries in `metadata.json`.** Never use the wildcard `"*"`: a bare `"*"` fails validation (with the misleading message `Source types are required.`).
- **`conditions`** (required, at least one) — each needs `sourceProperty`, `targetProperty`, and `"operator": "equals"`. `equals` is the only operator, and it is **not** optional — omitting it fails validation.
- **`labels.forward`** (required, ≤128 chars) — reads source → target. Above: "Pod *scheduled on* Node".
- **`labels.reverse`** (optional, ≤128 chars) — reads target → source: "Node *hosts* Pod". Defaults to the forward label when omitted, which reads badly in one direction — always supply it.

Never set `pluginId` or `configs` on `source`/`target`/`bridge`. They're stamped at deploy, and supplying both `pluginId` and `configs` on one leg is a validation error.

### Which side is "source"?

The side that **carries the foreign key**. In the example the Pod holds `nodeName`, so Pod is the source and Node the target. Getting this backwards still produces edges (matching is symmetric) but the labels read the wrong way round.

### Multiple conditions

Multiple conditions are **AND-ed by default** — use this whenever a single key isn't unique (a name that's only unique within a namespace, a device id that repeats per site):

```json
"conditions": [
    { "sourceProperty": "selectorAppLabel", "operator": "equals", "targetProperty": "appLabel" },
    { "sourceProperty": "namespace", "operator": "equals", "targetProperty": "namespace" }
]
```

For anything other than AND-of-all, add `conditionLogic` — a boolean expression over **1-based positional indexes** into the `conditions` array, using only `AND`, `OR`, and parentheses (at most 4 levels of nested parentheses, ≤256 chars):

```json
"conditionLogic": "(1 OR 2) AND 3"
```

A condition the logic never references is silently never evaluated, so keep the two in sync.

### Format expressions

When the two properties hold the same identity in different shapes, transform one side with `sourceExpression` / `targetExpression` — a `{{ }}` template running full JavaScript over `value` (the same expression engine as tiles), ≤512 chars, and it **must** contain a `{{ }}` block:

```json
{
    "sourceProperty": "resourceUri",
    "sourceExpression": "{{ value.split('/').pop() }}",
    "operator": "equals",
    "targetProperty": "rawId"
}
```

Common shapes: `{{ value.toLowerCase() }}` (matching is case-**sensitive**), `{{ value.split(':')[1] }}`, `{{ 'prefix-' + value }}`.

Prefer mapping a clean join key in the import over an expression — an expression runs per candidate vertex on every correlation run.

---

## Bridge — matching through a join object

When source and target share no property, but a third imported object joins them (a membership, an assignment, a mapping row), add a `bridge` leg. Its presence is what makes it a Bridge rule:

```json
{
    "displayName": "Member belongs to Team",
    "source": { "types": "Member" },
    "bridge": { "types": "Team Membership" },
    "target": { "types": "Team" },
    "sourceConditions": [
        { "sourceProperty": "rawId", "operator": "equals", "targetProperty": "memberId" }
    ],
    "targetConditions": [
        { "sourceProperty": "teamId", "operator": "equals", "targetProperty": "rawId" }
    ],
    "labels": { "forward": "member of", "reverse": "has member" }
}
```

- **`sourceConditions`** (required, at least one) compare **source → bridge**: `sourceProperty` reads the source object, `targetProperty` reads the bridge object.
- **`targetConditions`** (required, at least one) compare **bridge → target**: `sourceProperty` reads the **bridge**, `targetProperty` reads the target.
- **`conditions`** (optional) compare source → target directly, as an extra filter.
- All three arrays are AND-ed. `conditionLogic` does not apply to Bridge rules.
- The edge is written **source → target**; the bridge object isn't part of it.
- A Bridge rule cannot use the `"is"` label — see the Merge section below.

Only reach for a bridge when the join object genuinely exists as an imported type. If the join is just an array of ids on one side, a plain Relate rule matching an array property is simpler (arrays match if *any* element matches).

---

## Group — synthesising a grouping object

A Group rule buckets source objects by a property value and creates a **synthetic group object per distinct value** — useful when the API exposes a grouping dimension (region, environment, team, tag) that has no object of its own to import. The `target` is an `objectGroup` instead of types:

```json
{
    "displayName": "Device by Region",
    "source": { "types": "Device" },
    "target": {
        "objectGroup": {
            "property": "region",
            "sourceType": "Region"
        }
    },
    "conditions": [
        { "sourceProperty": "region", "operator": "equals", "targetProperty": "*" }
    ],
    "labels": { "forward": "in", "reverse": "contains" }
}
```

- `objectGroup.property` — the source property to bucket on (≤128 chars, cannot be `id`).
- `objectGroup.sourceType` — the type name given to the synthesised group objects. They're named after the property value and owned by the correlation engine, not by an import step.
- Write exactly **one** condition, with `sourceProperty` set to the same property and `targetProperty` the wildcard `"*"` (the only place the wildcard is legal). The platform buckets on `objectGroup.property` and reads only this condition's `sourceExpression`, so you can still normalise the bucket key with one. Bucket names are compared ignoring case.

Prefer importing a real object type when the API has a list endpoint for it — a real object carries properties and can be a dashboard scope. Reach for a Group rule only when there's nothing to import.

---

## Merge — rarely right for a plugin

A forward label of `"is"` (in any case, with or without surrounding spaces) is **canonical**: instead of drawing a relationship, it says the two objects are the same thing. Both objects stay in the graph. The platform adds a third, combined object that carries the properties of both, and links each original to it with an `is` edge, so `edgesCreated` counts two per merged pair. It exists to reconcile the same real-world thing seen by two different data sources — which a plugin rule can't do, because both legs are scoped to this plugin. Don't ship `"is"` unless you're deliberately deduplicating two object types within your own plugin, and never on a Bridge rule (rejected at validation).

---

## Which properties can be matched — the #1 authoring trap

A condition can only reference a property that actually exists on the **graph vertex**. That means:

| Available on every object                    | Notes                                                          |
| --------------------------------------------- | -------------------------------------------------------------- |
| `name`                                        | from `objectMapping.name`                                       |
| `rawId`                                       | the raw value of `objectMapping.id`, unprefixed                 |
| `sourceType`                                  | the object type                                                 |
| anything in `objectMapping.properties`        | **only** what you explicitly mapped                             |

A column your data stream returns but the import step doesn't map into `properties` **does not exist on the object** and will never match. So the join keys a correlation rule needs must be planned as mapped properties in Phase 2 and mapped in Phase 5 — that's why the Kubernetes plugin maps `ownerUid`, `nodeName`, and `namespace` even though no tile shows them.

Matching semantics:

- **Exact and case-sensitive, and on most rules the type counts too.** In a rule whose conditions are all AND-ed and carry no expression, a number never equals a string: a `userId` imported as `1` does not match a `rawId` of `"1"`, and the rule reports zero edges with no error. The same goes for an array of numbers against a string. Add `conditionLogic` with `OR`, or a `sourceExpression`/`targetExpression` on the condition, and both sides are compared as strings instead, so the same keys match. Don't rely on that: a later edit that drops the expression or the `OR` would quietly lose the edges. `rawId` is always a string, even when the id column is a number, and an API's numeric foreign keys import as numbers. So import every join key as a string, converting only the values that are present: `row.userId == null ? undefined : String(row.userId)` in the import stream's script. A bare `String()` turns a missing key into `"null"`, which matches every other `"null"`. For an array, use `"itemShape": "string"` and convert each member the same way, dropping missing ones. If you can't change the import, add `"sourceExpression": "{{ String(value) }}"` to the condition. Use `{{ value.toLowerCase() }}` when the two sides differ in case, and `{{ value.trim() }}` if one side may carry stray whitespace.
- **Array-valued properties match if any element matches** — a `tags` or `memberIds` array on either side works.
- A missing value on either side never matches, not even another missing value. An empty string `""` does match another `""`, so map a missing key as missing rather than as an empty string.
- **A join key computed by a `valueExpression` fails silently.** If the expression throws, the import still succeeds and drops the property, and the rule reports `edgesCreated: 0`. Run `squaredup test` on the import stream and check each join-key column's `value` isn't `__isNone` (its `raw` can look fine). Two traps cause most of these. First, `$['col']` reaches the expression as a JSON string unless `col` declares the `array` shape, so `.map` fails on it. Second, an expression can't return an array: `{{ }}` comma-joins it to `"1,2,3"`, which an array join key rejects as "Expected a serialised list". Return `JSON.stringify([...])` instead.
- Two rules can relate the same pair of objects with different labels (a character's origin and current location can be the same place); both edges exist side by side.

---

## Limits

| Thing                                    | Limit                                                     |
| ----------------------------------------- | --------------------------------------------------------- |
| labels                                    | 128 chars each — fails validation                         |
| format expressions                        | 512 chars — fails validation                              |
| `conditionLogic`                          | 256 chars, at most 4 levels of nested parentheses — fails validation |
| type and property names                   | 128 chars — `validate` warns                              |
| bridge objects per source object          | 25 — a Bridge rule stops following a source object's bridge objects after 25 |
| edges per organization                    | the organization's edge limit — a rule that reaches it reports `limitExceeded: true` |

There's no limit on the number of rules a plugin ships.

---

## Validation

`squaredup validate --json` from the plugin dir validates every rule against the same schema the platform uses, and the summary reports `Correlation Rules: N`. **Check that count matches the number of files in `correlationRules/`**, existing ones included — and treat any correlation error as blocking, since an invalid rule fails the whole plugin validation. Errors are reported per file as `<field>: <message>`, e.g. `conditions[0].operator: Condition operator must be "equals"`.

---

## Lifecycle — when edges actually appear

1. **Deploy** — rules ship with the plugin and are stored against the plugin id. Deploying doesn't touch any data source.
2. **Import** — at each import, the data source's list of rules is brought in line with the plugin's: a new or renamed rule is added, and a deleted one is dropped. A background cleanup then deletes the dropped rule's edges, within about half an hour — until then they still show in `edges`. The list is visible in Settings → Correlation → Data Source Rules. A data source created after the deploy gets the rules at its first import.
3. **Evaluation** — correlation runs automatically, fire-and-forget, **after each successful import** for that data source. It is not part of the import's success status, so edges appear shortly *after* `index-status` reports done. Organizations without the observability graph skip correlation entirely.

So the sequence to see edges is always: deploy the rules → run an import → wait a moment. A rule added after the last import produces nothing until the next import completes. An *edited* rule is different: the data source reads the plugin's current version each time it evaluates, so an edit takes effect at the next correlation run. An edit doesn't remove the edges the rule made before it, though. If you change a rule's labels or what it joins, its old edges stay alongside the new ones, through correlation runs and re-imports, until a background sweep deletes correlation edges that no run has refreshed for 7 days.

An edited rule can also be re-run on demand — see the iteration loop below — which is what makes authoring rules bearable: you do not need a fresh import for every fix to an existing rule.

---

## Verifying and iterating with the CLI

Three commands cover the whole loop. All take `--json`, and `--datasource-id` makes them folder-independent.

| Command | Answers |
| --- | --- |
| `squaredup correlate-status --datasource-id <id> --json` | Which rules are installed for this data source, and what did each last run do? `--since <epoch>` scopes `done` to a run newer than that anchor. |
| `squaredup edges --datasource-id <id> --plugin-id <pluginId> --json` | Which edges exist on this data source's objects? `--rule <ruleName>` narrows to one rule; `--object <nodeId>` to one object. |
| `squaredup correlate --datasource-id <id> --json` | Re-run the rules now and wait (5s polls, `--timeout` seconds, default 600). `--rule <ruleName>` runs one; `--no-wait` returns immediately with the `since` anchor to poll on. **Tenant admin only.** |

**Confirming the rules installed.** `correlate-status` lists one entry per rule the data source has, keyed by `ruleName` — the filename you chose. Compare that list against your `correlationRules/` directory: a file that isn't listed hasn't reached the data source. Rules reach it a few seconds after an import finishes, so wait a minute after the import; a file still missing means no import has run since the deploy that shipped it landed. Until any rule has reached the data source the list is empty and `done` is `true` — that is not a pass. This is a stronger check than `validate`, which only proves the file parses.

```jsonc
{
  "done": true,
  "succeeded": true,
  "rules": [
    { "ruleName": "relate-pod-to-node", "ruleId": "config-...", "status": "succeeded", "done": true, "succeeded": true,
      "edgesCreated": 42, "verticesProcessed": 50, "errorCount": null, "limitExceeded": false,
      "lastEvaluated": 1755500123456 },
    { "ruleName": "relate-pod-to-namespace", "ruleId": "config-...", "status": "succeeded", "done": true, "succeeded": true,
      "edgesCreated": 0, "verticesProcessed": 50, "errorCount": null, "limitExceeded": false,
      "lastEvaluated": 1755500123456 }
  ]
}
```

Read it per rule, not just the top-level flags. `succeeded: true` means every rule *ran*, not that any of them matched: `relate-pod-to-namespace` above ran cleanly and produced nothing. `edgesCreated: 0` alongside a healthy `verticesProcessed` is the classic signature of a join key that doesn't match — take that rule to the common-mistakes table below. It is not *proof* of a bug, though: a correct rule reports zero against data that holds nothing to relate. Before rewriting the rule, confirm the tenant actually has a matching pair. `squaredup objects --json` shows only `id`, `name` and `sourceType`, so filter on the property: take a join-key value from one side and look for it on the other with `squaredup objects --matches '{"sourceType":{"type":"equals","value":"<Type>"},"<joinKey>":{"type":"equals","value":"<value>"}}' --plugin-id <pluginId> --datasource-id <id> --json`. Only rewrite once you've seen a pair the rule should have joined and didn't.

**Anchor the poll, and branch on failure.** `done` without `--since` means "every rule has a finished status", which a *previous* run satisfies — so a rule that matched last import reads as a pass before this run has even started. `--since` is exclusive on `lastEvaluated`, exactly like `index-status --since` on `scheduledStart`: `correlate --no-wait --json` prints the anchor, or read the highest `rules[].lastEvaluated` yourself before triggering (`0` if the list is empty). Don't reuse the `since` from `index`: that is the previous import's start time, which the previous correlation run already cleared. Poll every ~5s and cap the wait; a timeout is not a failure (the run continues server-side) but it is not a confirmation either. `succeeded: false`, or any rule with `status: "failed"`, means stop and read that rule's `errorCount` rather than going on to `edges`. `status: "warnings"` counts as succeeded — edges were created but errors were logged. `limitExceeded: true` means the rule stopped at the tenant edge limit, so `edgesCreated` is a floor.

**The iteration loop.** Correlation normally only runs after an import, but `correlate` re-runs it on demand, so fixing an existing rule costs a redeploy rather than a full re-index. Each run reads the plugin's current version of the rule, so a redeployed edit takes effect at once:

1. Fix the rule file.
2. Redeploy (invoke `deploy-plugin`) — rules ship with the plugin, so the fix isn't live until it lands.
3. `squaredup correlate --datasource-id <id> --rule <ruleName> --json` — re-runs just that rule and waits for it, reporting `edgesCreated`.
4. `squaredup edges --datasource-id <id> --plugin-id <pluginId> --rule <ruleName> --json` — look at the edges themselves, not just the count.

Only step 2 is slow. **The loop only works for a rule the data source already has.** A new rule file, or a renamed one, reaches the data source only at its next import, so `correlate --rule` fails with `No correlation rule named "<ruleName>"` until you have run one (Checkpoint B's trigger and wait).

**`correlate` adds edges; it never removes them.** Edges the previous version of a rule created stay in the graph, so after a fix that changes what a rule joins or its labels, `edges --rule <ruleName>` shows the old edges and the new ones together. A re-import doesn't clear them either: a background cleanup deletes correlation edges that no run has refreshed for 7 days. So judge a fix by the `edgesCreated` that `correlate` reports, which counts every pair this run matched, including pairs that already had an edge, and check it equals the number of pairs you expect from the data. A pair listed in `edges` doesn't prove the current version made it: `edges` shows no run or time per edge, so an edge from an earlier version looks the same. Use `edges` to check labels and direction, not as proof that the fix works.

**This loop needs no re-index as long as the imported objects themselves are unchanged**: they are already in the graph, and correlation re-reads them. The moment the fix touches the *shape* of those objects — any edit to `indexDefinitions/*.json` or an import stream, whether that's adding a join key to `objectMapping.properties`, changing an existing mapping, or changing `id`/`name`/`type` — the objects in the graph are stale and correlation is reading the old values. Then the [re-indexing rule](../SKILL.md#re-indexing-rule) applies and you owe the full Checkpoint B cycle before trusting any correlation result.

**Reading `edges`.** Each edge names both ends, so you can see whether the rule joined what you intended and in which direction:

```jsonc
{ "source": { "id": "node-...", "name": "web-01", "sourceType": "Pod" },
  "target": { "id": "node-...", "name": "ip-10-0-1-4", "sourceType": "Node" },
  "label": "runs on", "reverseLabel": "hosts", "origin": "plugin", "configId": "config-..." }
```

- Endpoints reading backwards means source and target are swapped in the rule.
- An empty list while `correlate-status` reports `edgesCreated > 0` for that rule means the two are looking at different things — most often a `--datasource-id` that isn't the one the rule is scoped to.
- `edges` lists at most 500 edges unless you pass `--limit` (at most 5000), and sets `truncated: true` when it stops short. Read that flag before counting.
- `origin: "plugin"` confirms the edge came from a plugin rule rather than a user-authored or platform one.

**If you aren't a tenant admin**, `correlate` returns "requires a tenant admin". `correlate-status` and `edges` still work, so you can confirm everything — you just have to trigger a fresh import (Checkpoint B) to re-run rules instead of calling `correlate`.

---

## Common mistakes

| Mistake                                                      | Symptom / fix                                                                                     |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Join key not in `objectMapping.properties`                    | `correlate-status` shows the rule ran with `edgesCreated: 0`. Map the property, then **re-index** — existing objects are stale. |
| Rule written but no import run since                          | The rule is absent from `correlate-status`, or present with `status: "notRun"`. Redeploy if needed, then run an import — `correlate` can't run a rule the data source doesn't have yet. |
| Join keys of different types (number vs string)               | Zero edges, no error. Most often a numeric foreign key against `rawId`, which is always a string. Import the key as a string, or add `"sourceExpression": "{{ String(value) }}"`. A rule with `OR` logic or an expression compares as strings and hides the problem until that part is removed. |
| Join key from a failing `valueExpression`                     | Zero edges, and the import still succeeds. `squaredup test` shows the column's `value` as `__isNone`. Fix the expression; return arrays as `JSON.stringify([...])`. |
| `types` doesn't match `objectTypes` exactly                   | Zero edges, no error. Copy the string from `metadata.json`.                                          |
| `operator` omitted                                            | Validation failure — `equals` is required on every condition.                                        |
| `reverse` label omitted                                       | The relationship reads identically in both directions. Always write both.                            |
| Source/target swapped                                         | Edges exist but read backwards. Source is the side holding the foreign key.                          |
| Changing a rule's labels or join keys                         | The old edges stay alongside the new ones for up to 7 days; neither a correlation run nor a re-import removes them. Get the labels right before the first import. |
| Renaming a rule file to "tidy up"                             | Old rule dropped at each data source's next import and its edges deleted soon after; the new name only arrives with that import. Keep filenames stable. |
| `pluginId` / `configs` / `id` written into the file           | Redundant at best; both `pluginId` and `configs` on one leg is a validation error, and a top-level `id` can mislabel the rule's edges. Leave them out. |
| Expecting to correlate to another plugin's objects            | Not possible from a plugin rule — both legs are scoped to this plugin.                               |
| One rule per object-type *pair* when a `types` array would do | Use an array: one Namespace→(Pod, Deployment, Service…) rule beats eight near-identical files.       |
