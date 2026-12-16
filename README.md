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

Benchmark sync stores `site/benchmark_observations.json` as `PLE_BENCHMARK_TAKEAWAYS_V2`: a `runs` map keyed by benchmark run ID. Each run has four or five executive takeaways with a tag, title (90 characters maximum) and summary (240 characters maximum). The selected benchmark controls the takeaway card; matrix filters do not. Tagged editorial bullets in `META_HARNESS_REPORT.md` (`- [Root Cause] Title: Summary`) are supported, with clean coverage, paired-delta and outcome statistics as the fallback. Raw Markdown tables, dictionaries and task lists are never displayed. Legacy V1 inputs remain readable for migration.

For a completed full Open-21 directory containing `benchmarks_ab_summary.json`, run `python3 scripts/sync_benchmark_to_fieldbook.py RUN_DIR --dry-run` before syncing without `--dry-run`. The sync validates all 21 unique open tasks, rejects canary and unfinished sweeps, and preserves earlier runs' takeaways. It reads per-task score-blind interviews from bundle receipts or worker results without modifying source artifacts. Task-name buttons and rows toggle inline interview drawers with pre-grade confidence, hardest judgment, risks and source conflicts; harness hold reasons also appear in the collapsed row. Private paths are stripped; sealed identities, IPs, credentials and post-grade interview information are rejected. Missing interviews and usage stay explicitly unknown. Historical measured scores are preserved even when a receipt records a harness hold. Partial and live scores never enter this view.

Run `node scripts/verify-benchmark-interviews.mjs` after building to exercise the real F2.1/F2.2 data in headless Chromium, including selector switching, mouse/keyboard drawers, mobile layout and public typography. It intercepts telemetry requests rather than contacting a running benchmark.

From an authenticated, clean `main` checkout, run `bash scripts/publish-status.sh COMPETITION_ROOT` (Node 24+ and Python 3 required). It projects only known telemetry fields from live-model Arena and executed open-ring receipts, merges by stable run ID, validates, tests, builds, then commits and pushes only `site/activity.json` if it changed. Each host can publish its own observations without erasing other hosts’ runs. It skips scripted previews, dry runs and sealed/release ledgers; no prompts, logs, commands or raw receipt text are published.

## Solver Factory task rings

The **Live** tab shows the current Open-21 sweep, retaining its finished rows and completed-sweep history, with six compact columns and an optional full telemetry view. Sweep Clock measures elapsed wall-clock; Live Mean [A+B] is an interim mean of measured finished tasks, not a full-sweep result. HTTP 429s reports pool-level slot signals; unavailable per-task retry counts are never invented zeroes. Stage-pipeline counts are mutually exclusive current occupancy; selecting a pill also includes tasks with recorded activation of that stage (not skipped repairs). Latest Activity orders active grading/review and long poles first, then newest completions, held tasks and the queue. Launch Order restores ledger order; Longest Runtime sorts all rows by elapsed runtime.

Stage trails retain activation, skipped repairs, findings, review modifications/rollbacks and recorded durations on running and finished rows. A receipt or solve marker without a worker result means Grading, not Stage 5. Missing history or durations remain explicitly unknown until recorded. The publisher's `scripts/telemetry_history.py` reader caches JSON by modification time and size in memory, never writes benchmark artifacts, and does not contact benchmark containers. Idle, paused and interrupted sweeps show Standby instead of stale rows. Workstreams, command graphs and crew operations are not part of this public UI. All navigation, badges and stage pills use text only.

Telemetry publishes native optional timing/history fields without changing schema version 1. For the existing stripping relay, a versioned `~2:` suffix in `cycle` carries sweep start and pool signals; a `t2:` numeric-only envelope in each lane's 31-character `discipline` slot carries relative task timestamps, stage durations/activation, findings and recorded cached-input tokens. The existing `s1:` phase score envelope is unchanged. The client restores disciplines from the open roster, prefers native fields, and treats all-ones wire sentinels as unknown rather than zero. This fallback preserves the existing relay schema; native fields can replace it when relay deployment access is available.

Historical probes and attempt receipts remain stored for evidence continuity, but are not benchmark cards, progression points or task scores. Until the first completed full sweep is synced, Benchmarks shows an explicit awaiting state and the unscored 21-task open roster.

The task ring matrix shows the reviewed roster and its discipline mix. The Fieldbook withholds every holdout's task-level results and provenance. If the roster is missing, the deterministic **provisional** partition is for browsing, not scheduling.

The local collector reloads the Factory `rings.json` on refresh. To publish assignments to Pages or bundle them offline, prepare a reviewed JSON file with exactly `anchor`, `openWave`, and `sealedHoldout` arrays of public dev-task slugs. Run `node scripts/sync-rings.mjs REVIEWED_RINGS_JSON --reviewed-public`, review the generated `site/rings.json`, and commit it. The build automatically uses that file when present. Do not copy raw metadata, holdout scores, or diagnostics.
