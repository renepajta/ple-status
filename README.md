# PLE Status Fieldbook

Live scores retain measured zeroes and distinguish reused A from independent
repair grading. The Live Runner and Tasks matrix refresh completed pairs every
five seconds; partial Open-21 means always show their `N/21` denominator.
Anchor-8, two-task canary and Open-21 evidence remain separate.

Telemetry publishes normalized `score_a`, `score_ab`, `repair_outcome` lane keys
and `scored_mean_ab`, `scored_count` totals. The deployed relay-v1 allowlist
currently strips new keys. For compatibility, completed lanes also carry the
strict phase envelope `s1:<A to six decimals>:<AB to six decimals>:<v|n|r>`
(`v` = independently graded, `n` = reused A, `r` = rollback; `x` replaces an
unmeasured A). The client decodes
this public-only envelope and computes the completed mean from validated open
lanes; direct score keys take precedence when the relay supports them.
No authentication or relay safety checks are bypassed.

`python3 scripts/sync_benchmark_to_fieldbook.py RUN_DIR --scores-only --dry-run`
validates measured summary pairs without requiring an observations report.
Omit `--dry-run` to persist scores while preserving existing observations.

A read-only competition fieldbook for the development task matrix, public evaluator results, research plan, and next decision. Built from original Vite, React, TypeScript, Tailwind, Lucide, and locally bundled Figtree components. It follows the publication pattern of the public [PLE Status Fieldbook](https://erjadi.github.io/ple-status/) without using its source, data, or assets.

The **Arena & matched** view keeps fictional check counts and executed open-ring replicas separate from the historical dev-set matrix. The banner reports recent activity, not process liveness: an old heartbeat is shown as stale. Staged knowledge is not proof of retrieval or runtime qualification.

## Build and publish

```sh
npm ci
node --test
node scripts/build.mjs
node scripts/build.mjs --offline offline
```

GitHub Pages is configured for **GitHub Actions**. The workflow uses Node 24, validates the public inputs, builds `dist`, and deploys a Pages artifact. The only tabs are **Benchmarks** (`#benchmarks`, the default) and **Live** (`#live`). Legacy progress, task, brief, plan, run and trend links redirect to Benchmarks. The file edition bundles its own assets and data; it makes no HTTP requests. The hosted edition reloads `fieldbook.json` at open, on focus, and every minute while visible, retaining its last valid edition on failure.

## Update policy

`site/runs.json` is a closed inventory of reviewed public evaluator records; `site/evidence.json` holds normalized operational aggregates. The build never reads a benchmark workspace. Do not copy prompts, raw logs, evaluator details, private provenance, host addresses, or credentials into this repository.

The owner may feed one approved event to `node scripts/update.mjs` on standard input. Example only:

```text
PLE_STATUS_V1 {"node":"eval-preflight","status":"planned","execution":"none","verifiedAt":"2026-01-01T00:00:00Z"}
```

Unknown nodes, extra fields, stale timestamps, and conflicting equal-time reports are rejected. An exact replay does nothing. Commit the reviewed projection to trigger publication. No dashboard action starts work or clears a gate.

`node scripts/import-cleared.mjs PUBLIC_SNAPSHOT --reviewed-public` imports only a manually reviewed, normalized snapshot. Verify the proposed changes before committing; the action also revalidates the tracked paths and data types. The local deployment can enrich data with a loopback-only collector; neither Pages nor the offline export use that collector.

The same importer accepts a reviewed `benchmark_observations.json` with schema `PLE_BENCHMARK_OBSERVATIONS_V1`, produced by the Solver Factory observations builder. It saves `site/benchmark_observations.json`; subsequent builds embed its `observations` and grouped `interviews`, including expandable `taskLists`, in the Benchmarks page and offline edition. Missing reports are explicitly shown as unavailable. Invalid reports and non-open task references are rejected; review all prose before importing. A local collector may supply the same object as `benchmarkObservations` (omit to retain the current report, or set to `null` to clear it). Report notes identify their own run and do not change scored/comparable denominators or follow matrix filters.

For a completed full Open-21 evaluation directory containing `benchmark_observations.json`, `benchmarks_ab_summary.json`, and optional `blind_interviews_21.json`, run `python3 scripts/sync_benchmark_to_fieldbook.py RUN_DIR --dry-run` before syncing without `--dry-run`. The sync validates all 21 unique open tasks, rejects canary and unfinished sweeps, enriches score-blind interview signals, and updates `site/benchmark_observations.json` and `site/activity.json`. The benchmark selector numbers completed sweeps chronologically and retains their individual harness/model provenance. Held tasks remain unmeasured, not zero. Missing usage stays unknown. Partial and live scores never enter this view.

From an authenticated, clean `main` checkout, run `bash scripts/publish-status.sh COMPETITION_ROOT` (Node 24+ and Python 3 required). It projects only known telemetry fields from live-model Arena and executed open-ring receipts, merges by stable run ID, validates, tests, builds, then commits and pushes only `site/activity.json` if it changed. Each host can publish its own observations without erasing other hosts’ runs. It skips scripted previews, dry runs and sealed/release ledgers; no prompts, logs, commands or raw receipt text are published.

## Solver Factory task rings

The **Live** tab shows running Open-21 lanes only, with six compact columns and an optional full telemetry view. Agent turns are distinct from HTTP 429 retries and queue wait. Idle, paused and interrupted sweeps show Standby instead of stale rows. Workstreams, command graphs and crew operations are not part of this public UI. All navigation, badges and stage pills use text only.

Historical probes and attempt receipts remain stored for evidence continuity, but are not benchmark cards, progression points or task scores. Until the first completed full sweep is synced, Benchmarks shows an explicit awaiting state and the unscored 21-task open roster.

The task ring matrix shows the reviewed roster and its discipline mix. The Fieldbook withholds every holdout's task-level results and provenance. If the roster is missing, the deterministic **provisional** partition is for browsing, not scheduling.

The local collector reloads the Factory `rings.json` on refresh. To publish assignments to Pages or bundle them offline, prepare a reviewed JSON file with exactly `anchor`, `openWave`, and `sealedHoldout` arrays of public dev-task slugs. Run `node scripts/sync-rings.mjs REVIEWED_RINGS_JSON --reviewed-public`, review the generated `site/rings.json`, and commit it. The build automatically uses that file when present. Do not copy raw metadata, holdout scores, or diagnostics.
