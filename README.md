# PLE Status Fieldbook

A read-only competition fieldbook for the development task matrix, public evaluator results, research plan, and next decision. Built from original Vite, React, TypeScript, Tailwind, Lucide, and locally bundled Figtree components. It follows the publication pattern of the public [PLE Status Fieldbook](https://erjadi.github.io/ple-status/) without using its source, data, or assets.

## Build and publish

```sh
npm ci
node --test
node scripts/build.mjs
node scripts/build.mjs --offline offline
```

GitHub Pages is configured for **GitHub Actions**. The workflow uses Node 24, validates the public inputs, builds `dist`, and deploys a Pages artifact. `index.html` opens Brief, `#plan` opens the foldable workflow map, `#runs` opens the historical ledger, `#runs/coverage` opens the 29-task matrix, and `tasks.html` opens the searchable index. The file edition bundles its own assets and data; it makes no HTTP requests. The hosted edition reloads `fieldbook.json` at open, on focus, and every minute while visible, retaining its last valid edition on failure.

## Update policy

`site/runs.json` is a closed inventory of reviewed public evaluator records; `site/evidence.json` holds normalized operational aggregates. The build never reads a benchmark workspace. Do not copy prompts, raw logs, evaluator details, private provenance, host addresses, or credentials into this repository.

The owner may feed one approved event to `node scripts/update.mjs` on standard input. Example only:

```text
PLE_STATUS_V1 {"node":"eval-preflight","status":"planned","execution":"none","verifiedAt":"2026-01-01T00:00:00Z"}
```

Unknown nodes, extra fields, stale timestamps, and conflicting equal-time reports are rejected. An exact replay does nothing. Commit the reviewed projection to trigger publication. No dashboard action starts work or clears a gate.

`node scripts/import-cleared.mjs PUBLIC_SNAPSHOT --reviewed-public` imports only a manually reviewed, normalized snapshot. Verify the proposed changes before committing; the action also revalidates the tracked paths and data types. The local deployment can enrich data with a loopback-only collector; neither Pages nor the offline export use that collector.

## Solver Factory task rings

The four chapters describe a reusable factory, independent of the current solver, tool brands, or task counts. **Brief** separates the current launch decision, package facts, and pending runtime evidence; **Runs** separates historical signals, matched comparisons, and withheld results. Update the reviewed decision snapshot in `src/decision.ts` when the candidate or evidence changes. Solid arrows show prerequisites; dashed arrows show feedback. Only reviewed evidence marks a step verified. Retired links resolve without transferring execution status.

The task ring matrix shows the reviewed roster and its discipline mix. The Fieldbook withholds every holdout's task-level results and provenance. If the roster is missing, the deterministic **provisional** partition is for browsing, not scheduling.

The local collector reloads the Factory `rings.json` on refresh. To publish assignments to Pages or bundle them offline, prepare a reviewed JSON file with exactly `anchor`, `openWave`, and `sealedHoldout` arrays of public dev-task slugs. Run `node scripts/sync-rings.mjs REVIEWED_RINGS_JSON --reviewed-public`, review the generated `site/rings.json`, and commit it. The build automatically uses that file when present. Do not copy raw metadata, holdout scores, or diagnostics.
