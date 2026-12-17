# Checkpoints A & B — deploy, authenticate, import

This is the **main agent's** testing reference. It covers the two sequential gates the main agent runs inline: the Checkpoint A auth probe and the Checkpoint B import trigger/poll. The per-stream test loop (reading `squaredup test` output, the fix cycle, flags) lives in [testing.md](testing.md) and is read by the **testing sub-agents only** — the main agent never needs it.

## Mental model

`squaredup test` sends a **local** data stream config to the test endpoint and runs it against a deployed plugin's **authenticated config**. Two consequences:

- No redeploy is needed to test a new or edited stream — only the deploy in Checkpoint A, the redeploy in Checkpoint B (to ship import steps), and the final deploy.
- Testing needs prerequisites in place: a deployed+authenticated config (Checkpoint A) for any stream, **and imported objects** (Checkpoint B) for *scoped* streams.

## Always run non-interactively

You are in a non-TTY shell, so the CLI's interactive pickers (object, config, data-stream selection) block. **Always pass `--json`** and supply ids explicitly via flags.

> ⚠️ **Pass `--silent` and don't merge stderr into stdout when parsing `--json`.** The JSON payload goes to **stdout**; the progress spinner goes to **stderr**. `--silent` suppresses the spinner entirely, so pair it with `--json` on every call to make output capture safe by construction. Even so, never merge stderr into stdout with `2>&1` — a real error line would still corrupt the JSON stream. Pipe stdout only. On Windows there is no `/tmp`; use `$env:TEMP` for scratch files.

## Checkpoint A: capture the ids once, then probe auth

Once the user has authenticated the config, grab **both** ids and hold onto them for the rest of the session:

```bash
squaredup datasources --json --silent   # → { "pluginId": "plugin-...", "datasources": [ { "id": "config-...", "displayName": "..." } ] }
```

Pass `--plugin-id <id> --datasource-id <id>` on **every** subsequent `test`/`objects` call and **into every sub-agent prompt** (Phases 5–6). If omitted, the CLI re-resolves both on each invocation — two round-trips per call that add up fast across the per-stream loops. (`--datasource-id` alone does **not** skip the plugin lookup — pass both.)

Then probe auth with the configValidation backing stream. Ask for **just the HTTP status**, not the full diagnostics — `--diagnostic Status` filters to the one diagnostic, and combined with `--json` it emits a compact one-line array instead of the multi-KB `currentUser` dump:

```bash
# <validationStream> is the configValidation backing stream name (e.g. 'currentUser' from Phase 4)
squaredup test <validationStream> --plugin-id <pluginId> --datasource-id <id> --diagnostic Status --json --silent
#   → [ { "requestId": "...", "name": "Status", "controlType": "code", "value": "200" } ]
```

A 2xx `value` means auth is good. A non-2xx status — or a request error (surfaced on stderr with a non-zero exit) or a missing `Status` diagnostic (the CLI exits non-zero and lists the available diagnostics) — means the config isn't authenticated yet. **Only then** drop `--diagnostic Status` to inspect the full response. Repeat until the status is 2xx.

## Checkpoint B: trigger & poll the import

After redeploying the import steps, drive the import via the CLI yourself (no UI, no user pause):

```bash
# 1. Trigger a re-index; --no-wait returns the `since` poll anchor immediately instead of blocking until done
squaredup index --datasource-id <id> --no-wait --json --silent
#    → { "datasourceId": "config-...", "triggered": true, "alreadyRunning": false, "since": 1717000000000 }

# 2. Poll until done, passing that `since` so it pins to the run you just triggered
squaredup index-status --datasource-id <id> --since 1717000000000 --json --silent
#    → { ..., "done": false, "status": "inProgress", "succeeded": null }  # keep polling
#    → { ..., "done": true,  "status": "succeeded",   "succeeded": true, "steps": [ ... ] }  # objects indexed

# 3. Confirm objects now exist — pass an inline scope (no scoped stream exists yet; import streams have no `matches` to resolve)
squaredup objects --matches '{"sourceType":{"type":"equals","value":"<Object Type>"}}' --plugin-id <pluginId> --datasource-id <id> --json --silent   # → non-empty "objects"
```

Notes:

- `index` / `index-status` are **folder-independent** — they need only `--datasource-id <id>` (not `--plugin-id`), since the re-index endpoint is keyed purely on the datasource.
- **Branch on the JSON, not the exit code.** `index-status` exits `0` on every clean read regardless of import state. A failed import is `done: true, succeeded: false` — *not* a non-zero exit. Read the run-level `message` and the per-step `steps[]` (each step has `name`, `status`, `errorReason`, `totalObjectsReceived`, `totalObjectsWritten`) to see **which** step broke and why, fix that import stream, and re-trigger. Three platform errors read as noise but have plugin-side causes:
    - `Payload failed schema validation` with `/vertices/N/<prop>` — a [reserved property name](index-defs.md) (`id`, `state`, `__…`) in `objectMapping.properties`.
    - `Function.ResponseSizeTooLarge` — one page is over ~6MB; lower `pageSize` or trim the row.
    - `'call-chain-length' reached threshold of 220` — too many pages in the run; raise `pageSize`.

    For the last two, see [Large imports](index-defs.md#large-imports--choosing-pagesize).
- **`status` is the run's lifecycle, not the outcome.** While running it's `ready`/`inProgress`; once `done` it's one of `succeeded`, `failed`, `warning`, or `cancelled`. `succeeded` and `warning` both report `succeeded: true` (a `warning` run finished but a step emitted warnings — check the `steps[]`); `failed` and `cancelled` report `succeeded: false`. A datasource that has never imported reports `status: "notRun"`, `done: false`.
- `--since` is **exclusive** (`scheduledStart > since`): always pass the `since` from `index` so `done` can't latch on a stale previous run.
- If `index` reports `alreadyRunning: true`, it adopted the in-flight run, which may predate the redeploy: poll it to `done` with the `since` it returned, then trigger again. Imports can take several minutes (object import allows up to ~10 min); use a generous overall timeout.
- **Correlation runs after the import, not as part of it.** If the plugin ships `correlationRules/*.json`, a successful import triggers correlation fire-and-forget — `done: true, succeeded: true` says nothing about whether edges were written, and they land shortly afterwards. Confirm them with the two commands below rather than in the UI.
- The `--matches` confirm in step 3 must be **inline JSON** — `--matches @<importStream>.json` only resolves a real scope, and an import stream's `matches` is `none`/absent. Likewise `objects <stream>` needs a scoped stream, which doesn't exist until Phase 6.

## Checkpoint B, step 5: confirm relationships

Only if the plugin ships correlation rules. Correlation lands after the import, so poll for it — with an anchor, the same way you poll `index-status`:

```bash
# 0. BEFORE triggering the import (step 2; the second trigger if `index` adopted a run): read the anchor — the newest lastEvaluated across the rules.
squaredup correlate-status --datasource-id <id> --json --silent
#    → { "rules": [ { "ruleName": "relate-pod-to-node", "lastEvaluated": 1755500000000, ... } ] }
#      anchor = max(rules[].lastEvaluated), or 0 if the list is empty.
#      If any rule's status is not succeeded, warnings, failed or notRun, an earlier run is still in flight:
#      wait for it to finish before taking the anchor, or it can finish after it and pass the --since filter.
#      Don't key this on "done": a rule that has never run reports done: false too, and only runs after the import.

# 1. After index-status reports done: poll until every rule file is listed AND this run's correlation is done.
squaredup correlate-status --datasource-id <id> --since <anchor> --json --silent
#    → { "done": true, "succeeded": true,
#         "rules": [ { "ruleName": "relate-pod-to-node", "ruleId": "config-...", "status": "succeeded",
#                      "done": true, "succeeded": true, "edgesCreated": 42,
#                      "verticesProcessed": 50, "errorCount": null, "limitExceeded": false,
#                      "lastEvaluated": 1755500123456 } ] }

# 2. The edges themselves. --rule <ruleName> narrows to one rule. Lists at most 500 edges unless you pass --limit.
squaredup edges --datasource-id <id> --plugin-id <pluginId> --json --silent
#    → { "edges": [ { "source": {...}, "target": {...}, "label": "runs on", "origin": "plugin" } ], "truncated": false }
```

Notes:

- **Anchor with `--since`.** For an import, take the anchor from a pre-import `correlate-status` (the highest `rules[].lastEvaluated`, or `0` if the list is empty). `squaredup correlate --no-wait --json` prints one too, but it starts a run of its own, so use its anchor only to poll that run. Never use the `since` from `index`. [correlation-rules.md](correlation-rules.md#verifying-and-iterating-with-the-cli) explains why.
- **Wait for the rules to be listed.** The platform adds the plugin's rules to the data source a few seconds after each import finishes. Until then — and always on a data source that has never imported with them — `correlate-status` returns `{ "done": true, "succeeded": null, "rules": [] }`. That `done: true` covers nothing, so keep polling until every `correlationRules/*.json` file appears.
- **Bound the poll.** Poll every ~5s and give up after ~5 minutes (the CLI's own `correlate` polls at 5s and waits 600s by default). A timeout is **not** a failure — the run continues server-side — but it is also not a confirmation: report the relationships as unconfirmed and say which rules were still in flight, rather than reading `edges` and treating whatever is there as the result.
- **Stop before `edges` on a failure.** If `succeeded` is `false`, or any rule reports `status: "failed"`, report the run-level outcome plus the offending rule's `ruleName`, `status` and `errorCount`, and fix that before reading edges. `succeeded` is `null` while any rule is still in flight; a rule that has never been evaluated reports `status: "notRun"`, `done: false`. `status: "warnings"` counts as succeeded — the rule created edges but logged errors, so check `errorCount`.
- **The `rules` list is how you confirm the rules reached the data source.** A `correlationRules/*.json` file still missing a minute after the import finishes wasn't deployed when that import started: redeploy if needed, then run another import. `validate` only proves the file parses.
- **Read per rule, not just the top-level flags.** `succeeded: true` means every rule ran, not that any matched — a rule with `edgesCreated: 0` and a healthy `verticesProcessed` ran fine and matched nothing. That names the rule to investigate: usually an unmapped join key, join keys of different types (a numeric foreign key against `rawId`, which is always a string), or a `types` string that doesn't match `objectTypes`. But a correct rule reports zero on data that holds nothing to relate, so take a join-key value from one side and check the other side holds it (`squaredup objects --matches` with a filter on the join-key property, as in the re-index step below) before rewriting it. If a join key comes from a `valueExpression`, also run `squaredup test` on the import stream: a `value` of `__isNone` means the expression failed and the import dropped the key without an error. See the common-mistakes table in [correlation-rules.md](correlation-rules.md).
- **Old edges don't confirm a change.** For a rule edited since an earlier import, or one whose join-key values an import change altered, `edges` still holds its edges from before the change for up to 7 days ([why](correlation-rules.md#verifying-and-iterating-with-the-cli)), so a listed edge proves nothing about the new version. Judge it by this run's `edgesCreated`, which also confirms an edit that only narrows the rule, as a lower count. In `edges`, count only an edge that the rule as it is now, and no other rule (one in `correlationRules/`, or one deleted or renamed since the last import), could have made: one with the new labels, or joining a pair the old conditions or old values didn't.
- `edges` needs `--plugin-id` as well as `--datasource-id`; `correlate-status` needs only the datasource.
- `edges` lists at most 500 edges by default and sets `truncated: true` when there are more. Pass `--rule`, or `--limit` (at most 5000), before counting. If `truncated` is still `true`, the list is incomplete: report its length as a floor, not a total. For a rule's count, use `edgesCreated` from `correlate-status` — [correlation-rules.md](correlation-rules.md#verifying-and-iterating-with-the-cli) says what it counts, including when it is a floor.
- **An empty `edges` result is exit 0, not an error.** While the run is still in flight, poll it the same way you poll `index-status`. For a finished rule with `edgesCreated: 0`, diagnose the rule instead of polling `edges`.
- To re-run an edited rule without a fresh import (the authoring loop after fixing a rule), use `squaredup correlate` — **tenant admin only**. It can't run a rule the data source doesn't have yet, so a new or renamed rule still needs an import. Without admin, trigger another import instead. See [correlation-rules.md](correlation-rules.md).

## Imported objects are frozen at import time — re-index to refresh them

The objects this import created carry the shape defined by the `indexDefinitions/*.json` and import streams **as they were when the import ran**. Editing either afterwards does **not** retroactively change the objects already in the graph — every existing object stays **stale**, and a newly mapped property is absent on it until the datasource is re-imported. This is the trap behind the shipped `undefined === undefined` scope bug: a property was added to `objectMapping.properties` *after* the import, sub-agents were told it existed, and they filtered on a field that was `undefined` on every object.

So **any** change to `indexDefinitions/*.json` or an import stream after this import has run means you must **repeat this whole Checkpoint B cycle before relying on the change** — before spawning sub-agents that reference a new property or building anything that scopes on it:

1. **First check the change is even needed.** A value already covered by `id`/`name`/`type` is on every object for free (`rawId` as a scalar, `name`, `type`) — don't add a duplicate `properties` mapping to reach it (see [index-defs.md](index-defs.md)). Only re-index for a property that genuinely isn't already available.
2. **Redeploy** the edited definition/stream (invoke `deploy-plugin`).
3. **Re-index** — `squaredup index --datasource-id <id> --no-wait --json --silent`, capture the new `since`.
4. **Poll** `index-status` until `done: true, succeeded: true`.
5. **Confirm the change itself landed, not just that the import succeeded.** A typo'd source column imports cleanly and silently drops the property, so import success proves nothing about the mapping. `objects --json` returns only `id`, `name` and `sourceType`, so filter on the property instead: add `"<newProp>":{"type":"equals","value":"<a value you expect>"}` to the step-3 `--matches` filter and check objects come back (or test a scoped stream that reads `{{object.<newProp>}}` and see it resolve to a real value). Only then is it safe to tell a sub-agent the property exists.

The same staleness applies to the **deployed** tenant after the final deploy — see Phase 9's conditional final re-index in SKILL.md.
