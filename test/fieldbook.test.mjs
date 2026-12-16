import test from "node:test";
import assert from "node:assert/strict";
import {cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {join} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";
import {readFieldbook, readJson} from "../scripts/fieldbook-data.mjs";
import {applyEnvelope} from "../scripts/update.mjs";
import {
  CELL_STATES, HARNESS_STAGES, INTERVIEW_TAKEAWAY_THEMES, LIVE_MCP_OPEN_TASKS,
  LIVE_RUNNER_STAGES, STANDALONE_OPEN_TASKS, assembleFieldbook, cellStateMeta,
  classifyBenchmarkCell, cohortForTask, compactionBadgeMeta, computeOpen21Benchmarks,
  computeScoreTrends, estimateOpusCostUsd, formatBenchmarkScore, formatDenominator, formatRepairDelta, formatUsdCost,
  liveStageMeta, mergeActivity, mergeLiveTelemetrySnapshot, mergeLocal, parseFeed, repairOutcomeMeta,
  resolveStepId, reviewedProjection, validateBenchmarkObservations, validateLiveTelemetryPayload,
} from "../site/projection.mjs";
import {provisionalRings, validateRingPlan, validateRings} from "../site/rings.mjs";
import {validateActivity, validateEvidence, validateRuns} from "../site/schema.mjs";
import {retiredSteps} from "../site/workflow.mjs";
import {benchmarkRelease, completedBenchmarkRuns, liveLaneMatchesStage, liveLaneOccupancy, orderLiveLanes, withLiveBenchmarkScores} from "../site/benchmarks.mjs";

const root = new URL("../", import.meta.url);
const publishedBook = readFieldbook(root);
const book = {...publishedBook, activity: publishedBook.activity.filter(run => run.kind !== "open")};
const evidence = readJson(new URL("site/evidence.json", root));
const initial = {schema: 1, revision: 0, updates: {}};
const event = {
  node: "eval-preflight", status: "running", execution: "chat", verifiedAt: "2026-12-11T00:00:00Z",
};
const line = data => `PLE_STATUS_V1 ${JSON.stringify(data)}`;

test("Opus cost estimates apply ephemeral cache blending and round USD to cents", () => {
  assert.equal(estimateOpusCostUsd({}), null);
  assert.equal(estimateOpusCostUsd({inputTokens: null, outputTokens: null}), null);
  assert.equal(estimateOpusCostUsd({inputTokens: 0, outputTokens: 0, calls: 0}), 0);
  for (const counts of [
    {inputTokens: 0, outputTokens: 0, calls: 1},
    {inputTokens: 0, outputTokens: 0, calls: 12},
    {inputTokens: null, outputTokens: 0, calls: 2},
    {inputTokens: 0, calls: 2},
    {inputTokens: 0, calls: 0},
    {inputTokens: 0, outputTokens: 0},
  ]) {
    assert.equal(estimateOpusCostUsd(counts), null);
    assert.equal(formatUsdCost(estimateOpusCostUsd(counts)), "—");
  }
  assert.equal(estimateOpusCostUsd({inputTokens: 1_000_000}), 5.5);
  assert.equal(estimateOpusCostUsd({outputTokens: 1_000_000}), 25);
  for (const calls of [0, 1, null]) {
    assert.equal(estimateOpusCostUsd({inputTokens: 1_000_000, outputTokens: 1_000_000, calls}), 30.5);
  }
  assert.equal(estimateOpusCostUsd({inputTokens: 1_000_000, outputTokens: 1_000_000, calls: 2}), 28.38);
  assert.equal(estimateOpusCostUsd({inputTokens: 1_000_000, outputTokens: 1_000_000, calls: 10}), 26.68);
  assert.equal(formatUsdCost(2.38), "$2.38");
  assert.equal(formatUsdCost(0), "$0.00");
  assert.equal(formatUsdCost(null), "—");
  for (const inputTokens of [-1, NaN, Infinity, "1000"]) {
    assert.throws(() => estimateOpusCostUsd({inputTokens}), RangeError);
  }
});

test("live stage pills distinguish finished, held and untouched queued lanes from active stages", () => {
  for (const stage of LIVE_RUNNER_STAGES) {
    assert.equal(liveStageMeta(stage.stage, {phase: "solve"}).shortLabel, stage.shortLabel);
  }
  for (const lane of [
    {phase: "completed"},
    {phase: "solve", score_ab: 0, repair_outcome: "repaired_verified"},
    {phase: "solve", score_ab: 1, repair_outcome: "clean_verified"},
  ]) {
    const meta = liveStageMeta(5, lane);
    assert.equal(meta.shortLabel, "Finished");
    assert.equal(meta.pillClass, "stage-pill-finished");
  }
  assert.equal(liveStageMeta(5, {phase: "held"}).pillClass, "stage-pill-held");
  assert.equal(liveStageMeta(5, {phase: "completed", repair_outcome: "hold"}).shortLabel, "Held");
  assert.equal(liveStageMeta(5, {phase: "held", score_ab: 1, repair_outcome: "clean_verified"}).shortLabel, "Held");
  assert.equal(liveStageMeta(0, {phase: "queued", completed_calls: 0, total_wall_sec: 0}).shortLabel, "Queued");
  assert.equal(liveStageMeta(0, {phase: "queued", completed_calls: 0, total_wall_sec: 0}).pillClass, "stage-pill-queued");
  for (const lane of [
    {phase: "queued", completed_calls: 1, total_wall_sec: 0},
    {phase: "queued", completed_calls: 0, total_wall_sec: 1},
    {phase: "fix", score_ab: null, repair_outcome: "pending"},
  ]) assert.equal(liveStageMeta(5, lane).shortLabel, "5 Cold-Eyes Review");
});

const observationReport = () => ({
  schema: "PLE_BENCHMARK_OBSERVATIONS_V1",
  run_id: "open21-example",
  recipe: "A -> A+B",
  observations: [
    {kind: "Binary Gate Cliffs", title: "Measured zero", summary: "Measured 0.00% is not an unmeasured hold."},
    {kind: "Unmeasured Holds", title: "Held tasks excluded", summary: "Unmeasured tasks never count as zero."},
  ],
  interviews: [
    {kind: "Coverage", title: "Score-blind interviews", summary: "Captured before score attachment."},
    {
      kind: "Interview takeaway",
      title: "Workbook checks",
      summary: "Tasks reporting formula-cache friction.",
      theme: "Workbook & Deliverable Closure",
      confidence: "Moderate (score-blind)",
      suspectedWeakPoints: ["Cached formula values not evaluated", "Summary sheet unit mismatch"],
      missingInputs: ["Explicit rounding precision on schedule totals"],
      taskLists: [{label: "Workbook verification", ids: ["data-hall-device-takeoff", "engineers-estimate-check"]}],
    },
  ],
});

test("benchmark observation reports survive build inputs and feed round-trips without changing score denominators", () => {
  const scratchParent = join(fileURLToPath(root), ".impeccable", "node-scratch");
  mkdirSync(scratchParent, {recursive: true});
  const directory = mkdtempSync(join(scratchParent, "fieldbook-observations-"));
  try {
    cpSync(new URL("site/", root), join(directory, "site"), {recursive: true});
    const temporaryRoot = pathToFileURL(`${directory}/`);
    const report = observationReport();
    const source = join(directory, "site", "benchmark_observations.json");
    writeFileSync(source, JSON.stringify(report));
    const loaded = readFieldbook(temporaryRoot);
    assert.deepEqual(loaded.benchmarkObservations, report);
    assert.deepEqual(parseFeed(JSON.parse(JSON.stringify(loaded))).benchmarkObservations, report);
    assert.deepEqual(computeOpen21Benchmarks(loaded).summary, computeOpen21Benchmarks(publishedBook).summary);
    // Minimal report omitting optional interview signal fields also round-trips cleanly.
    const minimalReport = {
      ...report,
      interviews: [
        report.interviews[0],
        {
          kind: "Interview takeaway",
          title: "Workbook checks",
          summary: "Tasks reporting formula-cache friction.",
          taskLists: [{label: "Workbook verification", ids: ["data-hall-device-takeoff", "engineers-estimate-check"]}],
        },
      ],
    };
    writeFileSync(source, JSON.stringify(minimalReport));
    assert.deepEqual(readFieldbook(temporaryRoot).benchmarkObservations, minimalReport);
    writeFileSync(source, "{");
    assert.throws(() => readFieldbook(temporaryRoot), SyntaxError);
    rmSync(source);
    assert.equal(readFieldbook(temporaryRoot).benchmarkObservations, null);
    assert.equal(parseFeed({...book, benchmarkObservations: undefined}).benchmarkObservations, null);
  } finally {
    rmSync(directory, {recursive: true, force: true});
  }
});

test("benchmark observation validation rejects malformed rows, private tokens, extra fields, and sealed or unknown task references", () => {
  const report = observationReport();
  assert.deepEqual(validateBenchmarkObservations(report, book.rings), report);
  const fakeIp = ["10", "24", "8", "5"].join(".");
  const fakeUserPath = ["", "Users", "alice", "secret.json"].join("/");
  for (const bad of [
    {...report, schema: "unknown"},
    {...report, prompt: "not public"},
    {...report, observations: {}},
    {...report, interviews: [{...report.interviews[0], title: ""}]},
    {...report, observations: [{...report.observations[0], source: "raw"}]},
    {...report, observations: [{...report.observations[0], summary: book.rings.sealedHoldout[0]}]},
    {...report, observations: [{...report.observations[0], summary: `Host ${fakeIp} leaked`}]},
    {...report, observations: [{...report.observations[0], summary: `Path ${fakeUserPath} leaked`}]},
    {...report, interviews: [{...report.interviews[1], suspectedWeakPoints: [""]}]},
    {...report, interviews: [{...report.interviews[1], missingInputs: [book.rings.sealedHoldout[0]]}]},
    ...[["unknown-task"], [book.rings.sealedHoldout[0]], ["roof-deck-design", "roof-deck-design"]].map(ids => ({
      ...report, interviews: [{...report.interviews[1], taskLists: [{label: "Tasks", ids}]}],
    })),
    {...report, interviews: [{...report.interviews[1], taskLists: null}]},
  ]) assert.throws(() => validateBenchmarkObservations(bad, book.rings), /Benchmark observations/);
  assert.deepEqual(validateBenchmarkObservations({...report, observations: [], interviews: []}, book.rings), {
    ...report, observations: [], interviews: [],
  });
});

test("local observation refreshes retain, replace, and explicitly clear the report", () => {
  const original = parseFeed({...book, benchmarkObservations: observationReport()});
  const snapshot = {
    schema: 1, mode: "local", generated_at: "2026-12-15T16:00:00Z", runs: [],
    ops: {
      mentor: {passed: evidence.mentor.passed, total: evidence.mentor.total, modules: Array(evidence.mentor.modules), checked_at: evidence.mentor.checkedAt},
      submission: {checks: Array.from({length: evidence.submission.total}, (_, i) => ({present: i < evidence.submission.present}))},
      vault: {cards: evidence.vault.cards, markdown_files: evidence.vault.markdownFiles, streams: evidence.vault.streams},
      runner: {state: evidence.runner.power, size: evidence.runner.size, checked_at: evidence.runner.checkedAt},
    },
  };
  assert.deepEqual(mergeLocal(original, snapshot).data.benchmarkObservations, original.benchmarkObservations);
  const replacement = {...observationReport(), run_id: "next-open21"};
  assert.deepEqual(mergeLocal(original, {...snapshot, benchmarkObservations: replacement}).data.benchmarkObservations, replacement);
  assert.equal(mergeLocal(original, {...snapshot, benchmarkObservations: null}).data.benchmarkObservations, null);
  assert.throws(() => mergeLocal(original, {...snapshot, benchmarkObservations: {}}), /Benchmark observations/);
});

test("two pure views isolate completed benchmarks from live scores and render honest standby", async () => {
  const {createServer} = await import("vite");
  const {createElement} = await import("react");
  const {renderToStaticMarkup} = await import("react-dom/server");
  const server = await createServer({
    root: fileURLToPath(root), configFile: false, appType: "custom",
    esbuild: {jsx: "automatic"}, server: {middlewareMode: true, watch: null, hmr: false},
  });
  try {
    const {Benchmarks} = await server.ssrLoadModule("/src/benchmarks.tsx");
    const {shortDuration} = await server.ssrLoadModule("/src/ui.tsx");
    assert.equal(shortDuration(59.9), "1m 0s");
    assert.equal(shortDuration(359.9), "6m 0s");
    assert.equal(shortDuration(3599.9), "1h 0m");
    const payload = {
      schema_version: 1, vm_size: "Standard_D48s_v5", vcpus: 48, ram_gib: 188,
      status: "running", cycle: "Example F20 sweep", model_name: "Pinned solver", solve_effort: "high", fix_effort: "medium",
      captured_at_utc: "2026-12-15T16:00:00Z",
      started_at_utc: "2026-12-15T10:26:00Z", sweep_elapsed_sec: 20040, slot_429_signals: 390,
      lanes: ["roof-deck-design", "engineers-estimate-check"].map((lane, i) => ({
        started_at_utc: "2026-12-15T10:26:00Z", finished_at_utc: `2026-12-15T15:${i ? "32" : "00"}:00Z`,
        stages_activated: {s1: true, s2: true, s3: false, s5: true, grade: true},
        stage_durations_sec: {s1: 2460, s2: null, s3: null, s5: 1260, grade: 60},
        stage_states: {s1: "completed", s2: "completed", s3: "skipped", s5: "modified", grade: "completed"},
        s2_findings_count: 1,
        score_a: i ? 0.230769 : 0, score_ab: i ? 0.230769 : 1,
        repair_outcome: i ? "noop_reuses_a" : "repaired_gain",
        lane, discipline: "Engineering", mode: cohortForTask(lane), stage: 1, phase: "solve",
        completed_calls: 2, cumulative_input_tokens: 1000, cumulative_output_tokens: 500, compactions: 0,
        stage_wall_sec: 5, total_wall_sec: 10, queue_sec: 0, model_sec: 5, tool_sec: 0,
        last_event_age_sec: 0, worker_cpu_pct: 10, worker_ram_mib: 100,
      })),
      totals: {
        active_lanes: 2, completed_lanes: 0, completed_calls: 4, cumulative_input_tokens: 2000,
        cumulative_output_tokens: 1000, compactions: 0, host_cpu_pct: 10, host_ram_used_gib: 1,
      },
    };
    const telemetry = mergeLiveTelemetrySnapshot(null, payload, Date.parse(payload.captured_at_utc));
    assert(telemetry && !telemetry.standby);
    const html = renderToStaticMarkup(createElement(Benchmarks, {
      book: parseFeed({...book, benchmarkObservations: observationReport()}), edition: "test",
      page: "benchmarks",
      liveTelemetry: {telemetry, endpointConfigured: true, connected: true},
    }));
    assert.match(html, /data-benchmark-observations/);
    assert.equal((html.match(/data-benchmark-observations/g) ?? []).length, 1);
    assert.doesNotMatch(html, /data-live-runner/);
    assert.match(html, /Awaiting Benchmark #1 \(Full Open-21 Sweep\)/);
    assert.equal((html.match(/data-benchmark-row=/g) ?? []).length, 21);
    assert.doesNotMatch(html, /<svg|✓|✔|✕|✖|●|Canary F2.0|Historical Pre|data-milestone-ledger|61.54%|Measured 0.00% is not an unmeasured hold/);
    const live = renderToStaticMarkup(createElement(Benchmarks, {
      book, edition: "test", page: "live", liveTelemetry: {telemetry, endpointConfigured: true, connected: true},
    }));
    assert.match(live, /data-live-view="compact"/);
    assert.match(live, /Sweep Clock.*5h 34m/);
    assert.match(live, /Live Mean \[A\+B\].*61.5% · 2\/21 scored/);
    assert.match(live, /Started 10:26 UTC/);
    assert.match(live, /data-pool-429s[^>]*>.*HTTP 429s.*390/);
    assert.match(live, /data-stage-pipeline/);
    assert.match(live, /data-stage-filter="finished"[^>]*>Finished <strong>\(2\)/);
    assert.match(live, /S1 41m 0s/);
    assert.match(live, /S2\(1\)/);
    assert.match(live, /S3 skip/);
    assert.match(live, /S5 21m 0s · modified/);
    assert.match(live, /Finished .* ago/);
    assert.match(live, /15:32 UTC/);
    assert.doesNotMatch(live, /Stage 0s/);
    assert.match(live, /data-live-order="latest" aria-pressed="true"/);
    assert.match(live, /0.0% → 100.0% \(\+100.0 pp\)/);
    assert.match(live, /23.1% → 23.1% \(0.0 pp\)/);
    assert.match(live, /data-live-view-toggle="compact" aria-pressed="true"/);
    assert.match(live, /data-live-view-toggle="full" aria-pressed="false"/);
    assert.match(live, /data-live-sweep-cost[^>]*>\$0.04/);
    assert.equal((live.match(/data-live-task-cost="true">\$0.02/g) ?? []).length, 2);
    assert.equal((live.match(/Compactions/g) ?? []).length, 1);
    assert.doesNotMatch(live, /<svg|✓|✔|✕|✖|●|Active Workstreams|Command Graph/);
    assert.equal((live.match(/stage-pill-finished/g) ?? []).length, 2);
    for (const [phase, stage, calls, wall, pillClass, label] of [
      ["completed", 5, 2, 10, "stage-pill-finished", "Finished"],
      ["held", 5, 2, 10, "stage-pill-held", "Held"],
      ["queued", 0, 0, 0, "stage-pill-queued", "Queued"],
      ["fix", 5, 2, 10, "stage-pill-5", "5 Cold-Eyes Review"],
      ["grading", 5, 2, 10, "stage-pill-grading", "Grading"],
    ]) {
      const state = mergeLiveTelemetrySnapshot(null, {...payload, totals: {
        ...payload.totals, completed_calls: calls, cumulative_input_tokens: 0, cumulative_output_tokens: 0,
      }, lanes: [{
        ...payload.lanes[0], phase, stage, completed_calls: calls, total_wall_sec: wall,
        score_a: null, score_ab: null, repair_outcome: "pending",
        cumulative_input_tokens: 0, cumulative_output_tokens: 0,
      }]}, Date.parse(payload.captured_at_utc));
      assert.equal(state.lanes[0].stageMeta.pillClass, pillClass);
      const stateHtml = renderToStaticMarkup(createElement(Benchmarks, {
        book, edition: "test", page: "live", liveTelemetry: {telemetry: state, endpointConfigured: true, connected: true},
      }));
      assert(stateHtml.includes(`class="stage-pill ${pillClass}" data-stage-pill="${stage}">${label}</span>`));
      assert.match(stateHtml, calls ? /data-live-task-cost="true">—/ : /data-live-task-cost="true">\$0.00/);
      assert.match(stateHtml, calls ? /data-live-sweep-cost[^>]*>—/ : /data-live-sweep-cost[^>]*>\$0.00/);
    }
    const matrix = renderToStaticMarkup(createElement(Benchmarks, {book, edition: "test", page: "benchmarks"}));
    assert.equal((matrix.match(/data-benchmark-row=/g) ?? []).length, 21);
    assert.equal((matrix.match(/data-benchmark-task-cost=/g) ?? []).length, 21);
    assert.equal((matrix.match(/<details/g) ?? []).length, 0);
    const liveMatrix = renderToStaticMarkup(createElement(Benchmarks, {
      book, edition: "test", page: "benchmarks", liveTelemetry: {telemetry, endpointConfigured: true, connected: true},
    }));
    assert.equal(liveMatrix, matrix);
    assert.match(matrix, /8 Sealed Holdouts/);
    assert.doesNotMatch(matrix, /data-stage-card|data-live-runner|Historical Pre/);
    const liveHeader = live.match(/<table class="bench-table live-lanes-table"><thead>(.*?)<\/thead>/)?.[1];
    assert(liveHeader);
    assert.equal((liveHeader.match(/<th(?: |>)/g) ?? []).length, 6);
    const absent = renderToStaticMarkup(createElement(Benchmarks, {
      book: parseFeed({...book, benchmarkObservations: null}), edition: "test",
    }));
    assert.match(absent, /Available after the first completed Full Open-21 sweep/);
    const standby = renderToStaticMarkup(createElement(Benchmarks, {book, edition: "test", page: "live"}));
    assert.match(standby, /Standby — No active Open-21 sweep running/);
    assert.doesNotMatch(standby, /data-live-lane=|<svg/);
    const full = {
      id: "full-f21", benchmarkRunId: "open21-f21-benchmark1", kind: "open", state: "completed", at: "2026-12-15T20:00:00Z",
      trials: [], harnessBundle: {label: "F2.1", commit: "abcdef0", image: "serve:example", packs: []},
      abBenchmarks: [...book.rings.anchor, ...book.rings.openWave].map(task => ({
        task, arm: "candidate", state: "completed", snapshotAScore: 0.5, finalABScore: 0.75,
        repairOutcome: "repaired_verified", compactions: 0, calls: 2, inputTokens: 1000, outputTokens: 500,
      })),
    };
    const synced = {...book, activity: [full], benchmarkObservations: {
      schema: "PLE_BENCHMARK_TAKEAWAYS_V2", runs: {
        [full.benchmarkRunId]: {run_id: full.benchmarkRunId, recipe: "F2.1",
          takeaways: Array.from({length: 4}, () => ({
            tag: "Architecture", title: "Keep holds distinct",
            summary: "Measured 0.00% is not an unmeasured hold.",
          }))},
      },
    }};
    assert.deepEqual(completedBenchmarkRuns(synced), [full]);
    assert.equal(benchmarkRelease(full), "F2.1");
    for (const invalid of [
      {...full, state: "running"}, {...full, kind: "anchor"},
      {...full, benchmarkRunId: "canary2-f21"}, {...full, abBenchmarks: full.abBenchmarks.slice(0, 2)},
      {...full, abBenchmarks: [...full.abBenchmarks.slice(1), full.abBenchmarks[1]]},
      {...full, abBenchmarks: full.abBenchmarks.map((entry, i) => i ? entry : {...entry, state: "running"})},
    ]) assert.deepEqual(completedBenchmarkRuns({...book, activity: [invalid]}), []);
    const completedHtml = renderToStaticMarkup(createElement(Benchmarks, {book: synced, edition: "test"}));
    assert.match(completedHtml, /Benchmark #1 · F2.1/);
    assert.match(completedHtml, /75.00%/);
    assert.match(completedHtml, /Measured 0.00% is not an unmeasured hold/);
    assert.equal((completedHtml.match(/data-benchmark-row=/g) ?? []).length, 21);
    assert.doesNotMatch(completedHtml, /<svg|✓|✔|✕|✖|●|Historical Pre/);
  } finally {
    await server.close();
  }
});

test("live scores decode relay-v1 envelopes, normalize percentages and exclude unmeasured or sealed lanes", () => {
  const payload = {
    schema_version: 1, status: "running", cycle: "F20 (1968399)", captured_at_utc: "2026-12-15T20:00:00Z",
    lanes: [
      {lane: "data-center-site-model", phase: "s1:0.000000:1.000000:v"},
      {lane: "pre-application-capacity-response", phase: "s1:0.230769:0.230769:n"},
      {lane: "roof-deck-design", score_a: 0, score_ab: 0, repair_outcome: "repaired_verified"},
      {lane: "wind-diaphragm-shear", score_a: 50, score_ab: 75, repair_outcome: "repaired_gain"},
      {lane: "foundation-strategy", score_a: 1, score_ab: 1, ab_measured: false},
      {lane: "frame-extension-method", score_ab: NaN},
      {lane: book.rings.sealedHoldout[0], score_a: 1, score_ab: 1},
      {lane: "unknown-task", score_a: 1, score_ab: 1},
    ], totals: {scored_count: 21, scored_mean_ab: 1},
  };
  const telemetry = mergeLiveTelemetrySnapshot(null, payload, Date.parse(payload.captured_at_utc), {sealedIds: book.rings.sealedHoldout});
  assert.equal(telemetry.lanes.length, 6);
  assert.equal(telemetry.totals.scored_count, 4);
  assert.equal(telemetry.totals.scored_mean_ab, 0.495192);
  assert.equal(telemetry.lanes[1].repair_outcome, "clean_verified");
  assert.equal(telemetry.lanes[3].score_ab, 0.75);
  const projected = withLiveBenchmarkScores(book, telemetry);
  const view = computeOpen21Benchmarks(projected);
  assert.equal(view.summary.scoredCount, 4);
  assert.equal(view.rows.find(row => row.id === "data-center-site-model").snapshotAScore, 0);
  assert.equal(view.rows.find(row => row.id === "pre-application-capacity-response").cellStateAB.reusesSnapshotA, true);
  assert.equal(computeOpen21Benchmarks(projected, {arm: "control"}).summary.scoredCount, 0);
  const trends = computeScoreTrends(projected);
  const live = trends.open21Sweeps.find(point => point.id === "live-f20");
  assert.equal(live.state, "partial");
  assert.equal(live.scoredCount, 4);
  assert.equal(live.afterMean, 0.495192);
  for (const invalid of [{...telemetry, isStale: true}, {...telemetry, standby: true},
    {...telemetry, cycle: "F21 new bundle"}, {...telemetry, ageSec: 181}]) {
    assert.equal(withLiveBenchmarkScores(book, invalid), book);
  }
  const stale = mergeLiveTelemetrySnapshot(null, payload, Date.parse(payload.captured_at_utc) + 181000);
  assert.equal(stale.isStale, true);
  const completed = mergeLiveTelemetrySnapshot(null, {...payload, status: "completed"}, Date.parse(payload.captured_at_utc));
  assert.equal(completed.standby, false);
  assert.equal(completed.totals.scored_count, 4);
  assert.equal(validateLiveTelemetryPayload({...payload, lanes: [payload.lanes[0], payload.lanes[0]]}), null);
  const abOnly = mergeLiveTelemetrySnapshot(null, {...payload, lanes: [
    {lane: "data-center-site-model", phase: "s1:x:0.500000:v"},
    {lane: "roof-deck-design", score_a: 0.8, score_ab: 0.2, repair_outcome: "repaired_regressed"},
    {lane: "wind-diaphragm-shear", score_a: 0, score_ab: 0, repair_outcome: "repaired_neutral"},
  ]}, Date.parse(payload.captured_at_utc));
  assert.equal(abOnly.totals.scored_count, 3);
  const abRow = computeOpen21Benchmarks(withLiveBenchmarkScores(book, abOnly)).rows.find(row => row.id === "data-center-site-model");
  assert.equal(abRow.snapshotAScore, null);
  assert.equal(abRow.finalABScore, 0.5);
  assert.equal(abRow.repairDelta, null);
  assert.equal(abRow.cellStateAB.displayValue, "50.0%");
  assert.equal(abRow.cellStateA.state, "unmeasured_hold");
  const explicitNull = validateLiveTelemetryPayload({...payload, lanes: [
    {...payload.lanes[0], score_a: null, score_ab: null},
  ]});
  assert.equal(explicitNull.totals.scored_count, 0);
});

test("run provenance distinguishes loop changes, preserves candidate pins and records the verified canary", () => {
  const trends = computeScoreTrends(book);
  const canary = trends.milestones.find(point => point.code === "Canary F2.0");
  assert.equal(canary.beforeMean, 0.1154);
  assert.equal(canary.afterMean, 0.6154);
  assert.equal(canary.deltaMean, 0.5);
  assert.equal(canary.estCostUsd, 6.08);
  assert.equal(canary.timestamp, "2026-12-15T17:09:00Z");
  assert.equal(canary.deltaType, "Loop + Harness changed");
  assert.match(trends.anchorProbes[2].factoryLoop, /Hermes-Harbor-v1/);
  assert.equal(trends.milestones[2].deltaType, "Harness-only delta");
  assert.match(trends.anchorProbes.at(-1).harnessBundle.label, /H13-ZeroProse \(-72.8% static prose\)/);
  const source = structuredClone(book.activity.find(run => run.kind === "anchor" && run.state === "completed"));
  source.id = "activity-1234567890abcdef";
  source.kind = "open";
  source.at = "2026-12-15T19:00:00Z";
  source.factoryLoop = "Open21-AB-v3 · altered replay";
  source.harnessBundle = {label: "FreeHand F2.0", commit: "abcdef0", image: "serve:abcdef", packs: ["Different pack"]};
  source.modelConfig = {model: "Pinned model", solveEffort: "high", fixEffort: "medium"};
  const changed = computeScoreTrends({...book, activity: [source]});
  const actual = changed.open21Sweeps.find(point => point.id === source.id);
  assert.equal(actual.code, "F2.0", "F2.0 must not be relabelled as F1.0 just because it is the first completed sweep");
  assert.deepEqual(actual.harnessBundle, source.harnessBundle);
  assert.deepEqual(actual.modelConfig, source.modelConfig);
  assert.equal(actual.factoryLoop, source.factoryLoop);
  assert.equal(actual.beforeMean, null, "Candidate/control scores cannot masquerade as snapshot A/AB");
  const merged = mergeActivity([source], [{...source, harnessBundle: undefined}].map(run => {
    delete run.harnessBundle; delete run.factoryLoop; delete run.modelConfig; return run;
  }));
  assert.deepEqual(merged[0].harnessBundle, source.harnessBundle);
  assert.throws(() => validateActivity([{...source, harnessBundle: {...source.harnessBundle, image: book.rings.sealedHoldout[0]}}], book.rings), /provenance/);
  for (const point of [...trends.anchorProbes, ...trends.open21Sweeps, ...trends.milestones]) {
    assert(point.factoryLoop && point.harnessBundle.label && point.harnessBundle.commit && point.harnessBundle.image);
    assert(point.modelConfig.model && Array.isArray(point.harnessBundle.packs));
  }
});

test("live provenance accepts explicit bundle changes and supplies backward-compatible F2.0 defaults", () => {
  const base = {
    schema_version: 1, status: "running", captured_at_utc: "2026-12-15T18:00:00Z", lanes: [], totals: {},
    model_name: "test-model", solve_effort: "high", fix_effort: "medium",
  };
  const fallback = validateLiveTelemetryPayload(base);
  assert.equal(fallback.factory_loop, "Open21-AB-v2 · Dual-Snapshot A→A+B · 14-Lane LPT");
  assert.deepEqual(fallback.harness_bundle, {name: "freehand-opus-candidate-f20", commit: "1968399", image: "plebench-serve:481fd8f9dde4213c"});
  const explicit = validateLiveTelemetryPayload({...base, factory_loop: "Different loop",
    harness_bundle: {name: "Different harness", commit: "abc1234", image: "serve:new"}});
  assert.equal(explicit.factoryLoop, "Different loop");
  assert.deepEqual(explicit.harnessBundle, {label: "Different harness", commit: "abc1234", image: "serve:new", packs: []});
  assert.deepEqual(explicit.modelConfig, {model: "test-model", solveEffort: "high", fixEffort: "medium"});
});

test("the complete development register and highlighted signals are grounded in the inventory", () => {
  assert.equal(book.tasks.length, 29);
  assert.equal(new Set(book.tasks.map(task => task.id)).size, 29);
  assert.equal(book.streams.length, 10);
  for (const [name, id] of Object.entries({
    roof: "roof-deck-design", mep: "data-hall-mep-routing", heat: "heat-rejection-life-cycle-cost", site: "data-center-site-model",
  })) {
    const row = book.meter[name];
    assert(row && row.task === id && book.runs.some(run => run.id === row.id));
  }
  assert.equal(book.meter.roof.version, "H6");
  assert(book.tasks.some(task => task.coverage === "none" && task.best === null));
  assert(book.tasks.some(task => task.coverage === "baseline"));
  assert(book.runs.some(row => row.score === 0 && row.state === "harness-failure"));
});

test("factory steps have stable references, in sequence, without dependency cycles", () => {
  const primary = book.chapters.map(chapter => chapter.steps.filter(step => !step.reference).map(step => step.id));
  assert.deepEqual(primary.map(ids => ids.length), [7, 8, 8, 7]);
  const steps = book.chapters.flatMap(chapter => chapter.steps);
  const byId = new Map(steps.map(step => [step.id, step]));
  assert.equal(steps.length, byId.size);
  function visit(id, path = []) {
    assert(!path.includes(id), `Dependency cycle at ${id}`);
    assert(byId.has(id), `Unknown prerequisite ${id}`);
    byId.get(id).needs.forEach(need => visit(need, [...path, id]));
  }
  steps.forEach(step => visit(step.id));
  for (const chapter of book.chapters) {
    const rank = new Map(chapter.lanes.flatMap((lane, i) => lane.ids.map(id => [id, i])));
    assert.deepEqual([...rank.keys()], chapter.steps.filter(step => !step.reference).map(step => step.id));
    for (const [id, position] of rank) {
      const step = byId.get(id);
      assert(step.session.role && step.session.input && step.session.output);
      assert(step.needs.every(need => !rank.has(need) || rank.get(need) < position));
    }
    assert(rank.has(chapter.feedback.from));
    assert(byId.has(chapter.feedback.to));
    assert(!byId.get(chapter.feedback.to).needs.includes(chapter.feedback.from));
  }
  assert.equal(book.chapters[3].feedback.from, "eval-stage-a2-waves");
  assert.equal(book.chapters[3].feedback.to, "wt-intake");
  assert.equal(byId.get("distill-package-build").join, "one");
});

test("the public goal, chapter copy, and visible step guidance are independent of the current snapshot", () => {
  const snapshotTerms = /\b(?:H\d+|Stock Hermes|ghcp|Harbor|kb-v\d+|pe[_ -]toolkit|D16\w*|29|13|10|8|5|twenty[- ]nine|thirteen|ten|eight|five)\b|\$\s*0\b|\b40\s*\/\s*60\b/i;
  for (const [field, text] of Object.entries(book.goal)) assert.doesNotMatch(text, snapshotTerms, `goal.${field}`);
  for (const chapter of book.chapters) {
    for (const text of [chapter.title, chapter.tag, chapter.description, chapter.feedback.label, ...chapter.lanes.map(lane => lane.label)]) {
      assert.doesNotMatch(text, snapshotTerms, `${chapter.id}: ${text}`);
    }
    for (const step of chapter.steps) {
      for (const text of [step.title, step.text, ...Object.values(step.session ?? {})]) {
        assert.doesNotMatch(text, snapshotTerms, `${step.id}: ${text}`);
      }
    }
  }
});

test("retired workflow links resolve to visible steps without borrowing old execution status", () => {
  const visible = new Set(book.chapters.flatMap(chapter => chapter.steps.map(step => step.id)));
  assert.equal(visible.size, 31);
  for (const [old, target] of retiredSteps) {
    assert(!visible.has(old), `Retired step still visible: ${old}`);
    assert(visible.has(target), `Redirect target missing: ${target}`);
    assert.equal(resolveStepId(old), target);
  }
  assert.equal(resolveStepId("single-lever-h6"), "distill-hypothesis");
  assert.equal(resolveStepId("h7-readiness"), "distill-package-build");
  assert.equal(resolveStepId("stock-hermes"), "distill-hypothesis");
  assert.equal(resolveStepId("roof-deck-design"), "roof-deck-design");
  const oldUpdate = {...event, node: "freeze-paired-run", status: "complete", execution: "none"};
  const oldFeed = structuredClone(book);
  for (const step of oldFeed.chapters.flatMap(chapter => chapter.steps)) step.update = null;
  oldFeed.revision = 1;
  oldFeed.chapters[3].steps.push({id: oldUpdate.node, update: oldUpdate});
  const refreshed = parseFeed(oldFeed);
  const preflight = refreshed.chapters[3].steps.find(step => step.id === "eval-preflight");
  assert.equal(preflight.update, null);
  assert.equal(preflight.report, "planned");
  assert.equal(refreshed.revision, 1);
  assert.throws(() => applyEnvelope(initial, line(oldUpdate)), /invalid node/);
});

test("only the narrow fictional receipts mark their steps verified", () => {
  const status = (data, id) => data.chapters[1].steps.find(step => step.id === id).report;
  assert.equal(status(book, "syn-discrimination-gate"), "complete");
  assert.equal(status(book, "syn-leakage-lock"), "complete");
  assert.equal(status(book, "syn-calibrate-loop"), "planned");
  const changed = structuredClone(book);
  changed.factoryEvidence.synthetic.verified--;
  changed.factoryEvidence.leakage.matches++;
  assert.equal(status(parseFeed(changed), "syn-discrimination-gate"), "planned");
  assert.equal(status(parseFeed(changed), "syn-leakage-lock"), "planned");
  changed.factoryEvidence.leakage.patterns = ["private-pattern"];
  assert.throws(() => parseFeed(changed), /unexpected fields/);
});

test("provisional task rings partition the register and reject malformed rosters", () => {
  const rings = provisionalRings();
  assert.deepEqual(rings, provisionalRings());
  assert.deepEqual(Object.values(rings).map(ids => ids.length), [8, 13, 8]);
  assert.equal(new Set(Object.values(rings).flat()).size, 29);
  assert.deepEqual(rings.anchor, [...new Set(book.runs.filter(run => run.score !== null && rings.anchor.includes(run.task)).map(run => run.task))].sort());
  for (const domain of book.domains) {
    assert.equal(rings.sealedHoldout.filter(id => book.tasks.some(task => task.id === id && task.domain === domain)).length, 2);
  }
  assert.throws(() => validateRings({...rings, comments: "private"}), /ring arrays/);
  assert.throws(() => validateRings({...rings, openWave: rings.openWave.slice(1)}), /size/);
  assert.throws(() => validateRings({...rings, openWave: [...rings.openWave.slice(1), rings.anchor[0]]}), /repeated/);
  assert.throws(() => validateRings({...rings, openWave: [...rings.openWave.slice(1), "unknown-task"]}), /Unknown/);
  const swapped = {...rings, openWave: [...rings.openWave], sealedHoldout: [...rings.sealedHoldout]};
  const holdout = swapped.sealedHoldout.findIndex(id => book.tasks.find(task => task.id === id).domain === book.domains[0]);
  const open = swapped.openWave.findIndex(id => book.tasks.find(task => task.id === id).domain !== book.domains[0]);
  [swapped.openWave[open], swapped.sealedHoldout[holdout]] = [swapped.sealedHoldout[holdout], swapped.openWave[open]];
  assert.throws(() => validateRings(swapped), /two tasks per discipline/);
  assert.deepEqual(validateRingPlan(swapped, "factory").rings, swapped);
});

test("the local factory roster takes precedence, and sealed evidence never reaches the projection", () => {
  const rings = provisionalRings();
  const old = rings.sealedHoldout[0];
  const domain = book.tasks.find(task => task.id === old).domain;
  const replacement = rings.openWave.find(id => book.tasks.find(task => task.id === id).domain === domain);
  rings.sealedHoldout[0] = replacement;
  rings.openWave[rings.openWave.indexOf(replacement)] = old;
  const row = {...book.runs[0], task: replacement, source: "pilot-runs/sealed-example/eval/results.json"};
  const {data, sources} = mergeLocal(book, {
    schema: 1, mode: "local", generated_at: "2026-12-11T00:00:00Z", rings, ringSource: "factory", runs: [row],
    activity: [], benchmarkObservations: null,
    ops: {
      mentor: {passed: evidence.mentor.passed, total: evidence.mentor.total, modules: Array(evidence.mentor.modules), checked_at: evidence.mentor.checkedAt},
      submission: {checks: Array.from({length: 6}, (_, i) => ({present: i < evidence.submission.present}))},
      vault: {cards: evidence.vault.cards, markdown_files: evidence.vault.markdownFiles, streams: evidence.vault.streams},
      runner: {state: evidence.runner.power, size: evidence.runner.size, checked_at: evidence.runner.checkedAt},
    },
  });
  assert.deepEqual(data.rings, rings);
  assert.equal(data.ringSource, "factory");
  assert.equal(data.tasks.find(task => task.id === replacement).best, null);
  assert.equal(data.tasks.find(task => task.id === old).ring, "openWave");
  assert.deepEqual(data.runs, []);
  assert.deepEqual(sources, {});
  assert.deepEqual(parseFeed(data).rings, rings);
});

test("the public inventory rejects local provenance, unknown tasks, malformed UTC and misplaced release tags", () => {
  for (const fields of [
    {source: "private"}, {prompt: "private"}, {grader: "private"}, {task: "unknown-task"},
    {model: "unreviewed model"}, {at: "2026-02-31T02:00:00Z"}, {track: "ghcp", version: "H7"},
    {score: null, state: "graded"}, {steps: Infinity},
  ]) assert.throws(() => validateRuns([{...book.runs[0], ...fields}]), /allowlist|fields/);
  assert.throws(() => validateRuns([book.runs[0], book.runs[0]]), /allowlist/);
  assert.throws(() => validateEvidence({...evidence, runner: {...evidence.runner, address: "private"}}), /fields/);
  assert.throws(() => reviewedProjection({schema: 1, mode: "local"}), /public snapshot/);
});

test("zero and unmeasured remain different through the public and client projections", () => {
  const row = book.runs.find(run => run.task === "data-hall-mep-routing");
  const zero = {...row, score: 0, state: "harness-failure", area: "pilot-runs", role: "candidate"};
  const noScore = {...row, id: "run-0123456789abcdef", score: null, state: "unmeasured", area: "pilot-runs", role: "candidate"};
  const built = assembleFieldbook(initial, [zero, noScore], evidence);
  assert.equal(built.tasks.find(task => task.id === row.task).best, 0);
  assert.equal(built.tasks.find(task => task.id === row.task).coverage, "pilot");
  assert.deepEqual(parseFeed(built).runs, built.runs);
  assert.throws(() => parseFeed({...built, runs: [{...zero, secret: "private"}]}));
});

test("activity stays separate from scores and rejects private fields or sealed tasks", () => {
  const at = "2026-12-11T00:00:00Z";
  const trial = {arm: "candidate", slot: 2, task: null, release: "H8.3", state: "running",
    at, seconds: 42, dispatches: null, tools: 7, checks: null, score: null, kb: "ready", toolkit: null};
  const activity = {id: "activity-0123456789abcdef", kind: "arena", wave: null, state: "running", at, trials: [trial]};
  const refreshed = parseFeed({...book, activity: [activity]});
  assert.deepEqual(refreshed.activity, [activity]);
  assert.deepEqual(refreshed.runs, book.runs);
  assert.deepEqual(refreshed.tasks, book.tasks);
  for (const fields of [{command: "private"}, {score: .7}, {task: book.rings.sealedHoldout[0]}]) {
    assert.throws(() => validateActivity([{...activity, trials: [{...trial, ...fields}]}], book.rings), /allowlist|fields/);
  }
  const sealed = {...activity, kind: "anchor", trials: [{...trial, task: book.rings.sealedHoldout[0]}]};
  assert.throws(() => validateActivity([sealed], book.rings), /allowlist/);
  const older = {...activity, at: "2026-12-10T00:00:00Z", state: "interrupted"};
  assert.deepEqual(mergeActivity([activity], [older]), [activity]);
  assert.deepEqual(mergeActivity([activity], []), [activity]);
});

test("workflow updates replay idempotently and reject stale, conflicting and out-of-scope events", () => {
  const result = applyEnvelope(initial, line(event));
  assert.equal(result.revision, 1);
  assert.equal(result.updates[event.node].status, "running");
  assert.strictEqual(applyEnvelope(result, line({...event})), result);
  assert.throws(() => applyEnvelope(result, line({...event, verifiedAt: "2026-12-10T00:00:00Z"})), /older/);
  assert.throws(() => applyEnvelope(result, line({...event, execution: "detached-host"})), /Conflicting/);
  for (const fields of [{note: "unreviewed"}, {node: "unknown"}, {status: "complete"}, {verifiedAt: "yesterday"}]) {
    assert.throws(() => applyEnvelope(initial, line({...event, ...fields})));
  }
  assert.throws(() => applyEnvelope(initial, `${line(event)}\n${line(event)}`), /one/);
});

test("plan loops and brief encode clean-context, subtraction, adversarial red-team, and fail-closed governance invariants", () => {
  const byId = new Map(book.chapters.flatMap(chapter => chapter.steps.map(step => [step.id, step])));
  assert.equal(book.goal.headline, "Expose real engineering failure modes, turn them into synthetic verification gates, and distill only general capabilities into a calm solver.");
  assert.match(book.goal.detail, /clean-context[\s\S]*illustrative independent-gate/i);
  assert.equal(byId.get("wt-saved-byte-audit").title, "Reopen the saved deliverables");
  assert.match(byId.get("wt-saved-byte-audit").text, /trajectory and attention-drift forensics[\s\S]*unread static prose/i);
  assert.match(byId.get("wt-probe-solve").text, /score-blind pre-score self-interview[\s\S]*score-stripped safe bundle/i);
  assert.equal(byId.get("syn-discrimination-gate").title, "Verify the synthetic gate");
  assert.match(byId.get("syn-intake").text, /cost-gated diagnostic funnel[\s\S]*context-rot[\s\S]*formal authority holds/i);
  assert.equal(byId.get("distill-hypothesis").title, "Formulate a single-lever hypothesis");
  assert.equal(byId.get("distill-package-build").title, "Build a pinned candidate");
  assert.match(byId.get("distill-kb-v2").text, /failure-trap checklists[\s\S]*zero-prose/i);
  assert.match(byId.get("distill-pe-toolkit").text, /harness-agnostic CLI verifiers/i);
  assert.match(byId.get("distill-ergonomics").text, /adversarial red-team/i);
  assert.equal(byId.get("eval-stage-b-holdout").title, "Sealed Holdout Ring");
  assert.match(byId.get("eval-preflight").text, /portable runtime challenger[\s\S]*reopened byte parity/i);
  assert.match(byId.get("eval-rc-gate").text, /fail-closed release projection[\s\S]*pre-score and post-score receipts/i);

  const briefText = `${readFileSync(new URL("src/brief.tsx", root), "utf8")}\n${readFileSync(new URL("src/decision.ts", root), "utf8")}`;
  assert.match(briefText, /Unlock the gate\. Prove it transfers\./);
  assert.match(briefText, /illustrative independent-gate effect/);
  assert.match(briefText, /bounded multi-case[\s\S]*formal authority hold/);
  assert.match(briefText, /3W\/3T\/2L[\s\S]*H8\.4/);
  assert.match(briefText, /H14[\s\S]*unmeasured/);
  assert.match(briefText, /FreeHand[\s\S]*unmeasured/);
});

test("unrun Open-21 benchmark matrix defaults to honest N/E and Pending Pre-Spend Gate without sealed holdouts", () => {
  const view = computeOpen21Benchmarks(book);
  assert.equal(view.summary.openTaskCount, 21);
  assert.equal(view.summary.anchorCount, 8);
  assert.equal(view.summary.openWaveCount, 13);
  assert.equal(view.summary.sealedHoldoutCount, 8);
  assert.equal(view.rows.length, 21);
  assert(view.rows.every(row => !book.rings.sealedHoldout.includes(row.id)));
  assert.equal(view.rows.filter(row => row.ringLabel === "Anchor").length, 8);
  assert.equal(view.rows.filter(row => row.ringLabel === "Wave 1").length, 3);
  assert.equal(view.rows.filter(row => row.ringLabel === "Wave 2").length, 3);
  assert.equal(view.rows.filter(row => row.ringLabel === "Wave 3").length, 3);
  assert.equal(view.rows.filter(row => row.ringLabel === "Wave 4").length, 4);

  assert.equal(view.summary.scoredCount, 0);
  assert.equal(view.summary.pendingGate, true);
  assert.equal(view.summary.gateStatusLabel, "Pending Pre-Spend Gate");
  assert.equal(view.summary.beforeRepairMean, null);
  assert.equal(view.summary.beforeRepairMedian, null);
  assert.equal(view.summary.afterRepairMean, null);
  assert.equal(view.summary.afterRepairMedian, null);
  assert.equal(view.summary.netRepairDeltaMean, null);
  assert.equal(view.summary.netRepairDeltaMedian, null);
  assert.equal(formatBenchmarkScore(view.summary.beforeRepairMean), "N/E");
  assert.equal(formatBenchmarkScore(view.summary.afterRepairMean), "N/E");
  assert.equal(formatRepairDelta(view.summary.netRepairDeltaMean), "N/E");
  assert.equal(view.summary.zeroCompactionStatus, "standby");
  assert.deepEqual(view.summary.outcomes, {
    repaired: 0, unchanged: 0, rolledBackToA: 0, hold: 0, pendingOnly: 21, pending: 21,
  });
  assert(view.rows.every(row =>
    row.snapshotAScore === null && row.finalABScore === null && row.repairDelta === null && row.repairOutcome === "pending"));
  assert.equal(repairOutcomeMeta("pending").label, "Pending Gate");

  assert.equal(view.disciplines.length, 4);
  assert.deepEqual(view.disciplines.map(d => d.totalTasks), [7, 5, 5, 4]);
  assert(view.disciplines.every(d =>
    d.scoredTasks === 0 && d.beforeRepairMean === null && d.afterRepairMean === null && d.netRepairDeltaMean === null));
  assert.equal(HARNESS_STAGES.length, 6);
  assert.deepEqual(view.stagePipeline.stages.map(s => s.label), [
    "Spec Compile", "Clean Solve [A]", "Deterministic Audit", "Surgical Fix", "Source Arbitration", "Regression Lock [A+B]",
  ]);
});

test("approved A -> A+B benchmark projections compute exact means, medians, deltas, rolled_back_to_A, and discipline rollups", () => {
  const at = "2026-12-15T12:00:00Z";
  const stages = HARNESS_STAGES.map(s => ({stage: s.stage, name: s.name, state: "completed", seconds: 30, compactions: 0}));
  const stageTelemetry = {
    currentStage: 5,
    compactions: 0,
    compactionViolation: false,
    zeroCompactionBadge: "verified_zero_compactions",
    atomicRollback: "rolled_back_to_A",
    stages,
  };
  const mkTrial = (slot, task, score) => ({
    arm: "candidate", slot, task, release: "H8.3", state: "completed",
    at, seconds: 180, dispatches: 1, tools: 12, checks: null, score, kb: "ready", toolkit: "observed",
  });
  const approvedRun = {
    id: "activity-ab0123456789abcd",
    kind: "open",
    wave: null,
    state: "completed",
    at,
    trials: [
      mkTrial(1, "roof-deck-design", 0.9),
      mkTrial(2, "data-hall-mep-routing", 0.8),
      mkTrial(3, "mv-conveyance-study", 0.85),
      mkTrial(4, "data-center-site-model", 0.75),
    ],
    stageTelemetry,
    abBenchmarks: [
      {
        arm: "candidate", slot: 1, task: "roof-deck-design", state: "completed",
        snapshotAScore: 0.7, finalABScore: 0.9, repairDelta: 0.2,
        inputTokens: 1_000_000, outputTokens: 100_000, calls: 10,
        compactions: 0, compactionViolation: false, zeroCompactionBadge: "verified_zero_compactions",
        repairOutcome: "repaired_verified", stageTelemetry: null,
      },
      {
        arm: "candidate", slot: 2, task: "data-hall-mep-routing", state: "completed",
        snapshotAScore: 0.8, finalABScore: 0.8, repairDelta: 0,
        inputTokens: 0, outputTokens: 0, calls: 0,
        compactions: 0, compactionViolation: false, zeroCompactionBadge: "verified_zero_compactions",
        repairOutcome: "unchanged_clean", stageTelemetry: null,
      },
      {
        arm: "candidate", slot: 3, task: "mv-conveyance-study", state: "completed",
        snapshotAScore: 0.85, finalABScore: 0.85, repairDelta: 0,
        compactions: 0, compactionViolation: false, zeroCompactionBadge: "verified_zero_compactions",
        repairOutcome: "rolled_back_to_A", stageTelemetry: null,
      },
      {
        arm: "candidate", slot: 4, task: "data-center-site-model", state: "completed",
        snapshotAScore: 0.65, finalABScore: 0.75, repairDelta: 0.1,
        outputTokens: 100_000,
        compactions: 0, compactionViolation: false, zeroCompactionBadge: "verified_zero_compactions",
        repairOutcome: "repaired_verified", stageTelemetry: null,
      },
    ],
  };

  const refreshed = parseFeed({...book, activity: [...book.activity, approvedRun]});
  const view = computeOpen21Benchmarks(refreshed);
  assert.equal(view.rows.find(row => row.id === "roof-deck-design").estCostUsd, 4.18);
  assert.equal(view.rows.find(row => row.id === "data-hall-mep-routing").estCostUsd, 0);
  assert.equal(view.rows.find(row => row.id === "mv-conveyance-study").estCostUsd, null);
  assert.equal(view.rows.find(row => row.id === "data-center-site-model").estCostUsd, 2.5);
  assert.equal(view.summary.estCostUsd, 6.68);
  assert.equal(view.summary.costMeasuredTasks, 3);
  for (const field of ["inputTokens", "outputTokens", "calls"]) {
    for (const invalid of [-1, 0.5, "1000", Infinity]) {
      assert.throws(() => validateActivity([{
        ...approvedRun, abBenchmarks: [{...approvedRun.abBenchmarks[0], [field]: invalid}],
      }], book.rings), /telemetry must contain non-negative integers/);
    }
  }
  assert.equal(view.summary.scoredCount, 4);
  assert.equal(view.summary.beforeRepairMean, 0.75);
  assert.equal(view.summary.beforeRepairMedian, 0.75);
  assert.equal(view.summary.afterRepairMean, 0.825);
  assert.equal(view.summary.afterRepairMedian, 0.825);
  assert.equal(view.summary.netRepairDeltaMean, 0.075);
  assert.equal(view.summary.netRepairDeltaMedian, 0.05);
  assert.equal(formatBenchmarkScore(view.summary.beforeRepairMean), "75.0%");
  assert.equal(formatBenchmarkScore(view.summary.afterRepairMean), "82.5%");
  assert.equal(formatRepairDelta(view.summary.netRepairDeltaMean), "+7.5 pp");
  assert.equal(formatRepairDelta(0), "0.0 pp");
  assert.equal(formatRepairDelta(-0.05), "-5.0 pp");

  assert.equal(view.summary.zeroCompactionStatus, "verified");
  assert.equal(view.summary.totalCompactions, 0);
  assert.equal(view.summary.compactionViolationTasks, 0);
  assert.deepEqual(view.summary.outcomes, {
    repaired: 2, unchanged: 1, rolledBackToA: 1, hold: 0, pendingOnly: 17, pending: 17,
  });

  const rollbackRow = view.rows.find(row => row.id === "mv-conveyance-study");
  assert.equal(rollbackRow.repairOutcome, "rolled_back_to_A");
  assert.equal(repairOutcomeMeta(rollbackRow.repairOutcome).label, "Rolled Back to A");
  assert.equal(repairOutcomeMeta(rollbackRow.repairOutcome).tone, "amber");
  assert.equal(view.stagePipeline.atomicRollback, "rolled_back_to_A");

  const byDiscipline = new Map(view.disciplines.map(d => [d.discipline, d]));
  assert.equal(byDiscipline.get("Structural / Civil / Geotechnical").afterRepairMean, 0.9);
  assert.equal(byDiscipline.get("Structural / Civil / Geotechnical").netRepairDeltaMean, 0.2);
  assert.equal(byDiscipline.get("Mechanical / Thermal / CFD").afterRepairMean, 0.8);
  assert.equal(byDiscipline.get("Electrical / Power / Solar").afterRepairMean, 0.85);
  assert.equal(byDiscipline.get("Cross-Discipline / Specifications & Controls").afterRepairMean, 0.75);
  assert.equal(byDiscipline.get("Cross-Discipline / Specifications & Controls").netRepairDeltaMean, 0.1);
});

test("compactions > 0 flags Zero-Compaction violation badge and schema fails closed on unapproved scores or sealed tasks", () => {
  const at = "2026-12-15T13:00:00Z";
  const stages = HARNESS_STAGES.map((s, idx) => ({
    stage: s.stage,
    name: s.name,
    state: idx < 2 ? "completed" : idx === 2 ? "running" : "pending",
    seconds: null,
    compactions: idx === 1 ? 2 : idx < 2 ? 0 : null,
  }));
  const runningViolation = {
    id: "activity-cd0123456789abcd",
    kind: "open",
    wave: null,
    state: "running",
    at,
    trials: [{
      arm: "candidate", slot: 1, task: "roof-deck-design", release: "H8.3", state: "running",
      at, seconds: 95, dispatches: 1, tools: 9, checks: null, score: null, kb: "ready", toolkit: "observed",
    }],
    stageTelemetry: {
      currentStage: 2,
      compactions: 2,
      compactionViolation: true,
      zeroCompactionBadge: "zero_compaction_violation",
      atomicRollback: "standby",
      stages,
    },
    abBenchmarks: [{
      arm: "candidate", slot: 1, task: "roof-deck-design", state: "running",
      snapshotAScore: null, finalABScore: null, repairDelta: null,
      compactions: 2, compactionViolation: true, zeroCompactionBadge: "zero_compaction_violation",
      repairOutcome: "pending", stageTelemetry: null,
    }],
  };

  const refreshed = parseFeed({...book, activity: [...book.activity, runningViolation]});
  const view = computeOpen21Benchmarks(refreshed);
  assert.equal(view.summary.scoredCount, 0);
  assert.equal(view.summary.beforeRepairMean, null);
  assert.equal(view.summary.afterRepairMean, null);
  assert.equal(view.summary.zeroCompactionStatus, "violation");
  assert.equal(view.summary.totalCompactions, 2);
  assert.equal(view.summary.compactionViolationTasks, 1);
  assert.equal(compactionBadgeMeta(2, true).tone, "red");
  assert.match(compactionBadgeMeta(2, true).label, /^FAIL/);
  assert.equal(view.stagePipeline.compactionViolation, true);
  const roofRow = view.rows.find(row => row.id === "roof-deck-design");
  assert.equal(roofRow.compactions, 2);
  assert.equal(roofRow.compactionViolation, true);
  assert.equal(roofRow.snapshotAScore, null);

  assert.throws(() => validateActivity([{
    ...runningViolation,
    abBenchmarks: [{...runningViolation.abBenchmarks[0], snapshotAScore: 0.8}],
  }], book.rings), /expose scores/);
  assert.throws(() => validateActivity([{
    ...runningViolation,
    abBenchmarks: [{...runningViolation.abBenchmarks[0], repairOutcome: "repaired_verified"}],
  }], book.rings), /score-bearing/);
  assert.throws(() => validateActivity([{
    ...runningViolation,
    abBenchmarks: [{...runningViolation.abBenchmarks[0], task: book.rings.sealedHoldout[0]}],
  }], book.rings), /allowlist/);
  assert.throws(() => validateActivity([{
    ...runningViolation,
    state: "completed",
    trials: [{...runningViolation.trials[0], state: "completed", score: 0.9}],
    abBenchmarks: [{
      ...runningViolation.abBenchmarks[0],
      state: "completed",
      snapshotAScore: 0.7, finalABScore: 0.9, repairDelta: 0.05, repairOutcome: "repaired_verified",
    }],
  }], book.rings), /consistency/);
  assert.throws(() => validateActivity([{
    ...runningViolation,
    abBenchmarks: [{...runningViolation.abBenchmarks[0], zeroCompactionBadge: "verified_zero_compactions"}],
  }], book.rings), /compactionViolation mismatch/);
  assert.throws(() => validateActivity([{
    ...runningViolation,
    abBenchmarks: [{...runningViolation.abBenchmarks[0], rawStdout: "secret"}],
  }], book.rings), /fields/);
});

test("dataset room types partition Open-21 into 13 File Rooms + 8 MCP Rooms with stable cohort keys and explicit denominators", () => {
  assert.equal(STANDALONE_OPEN_TASKS.length, 13);
  assert.equal(LIVE_MCP_OPEN_TASKS.length, 8);
  const open21 = new Set([...book.rings.anchor, ...book.rings.openWave]);
  const union = new Set([...STANDALONE_OPEN_TASKS, ...LIVE_MCP_OPEN_TASKS]);
  assert.equal(open21.size, 21);
  assert.equal(union.size, 21);
  assert.deepEqual([...union].sort(), [...open21].sort());

  for (const sealedId of book.rings.sealedHoldout) {
    assert(!union.has(sealedId), `Sealed holdout leaked into cohort: ${sealedId}`);
  }
  for (const theme of INTERVIEW_TAKEAWAY_THEMES) {
    assert(theme.openTasks.length >= 2);
    for (const id of theme.openTasks) {
      assert(open21.has(id), `Non-open task in interview takeaways: ${id}`);
    }
  }

  assert.equal(cohortForTask("engineers-estimate-check"), "live-mcp");
  assert.equal(cohortForTask("solar-witness-test-package"), "live-mcp");
  assert.equal(cohortForTask("roof-deck-design"), "standalone");
  assert.equal(cohortForTask("heat-rejection-life-cycle-cost"), "standalone");

  const view = computeOpen21Benchmarks(book);
  assert.equal(view.summary.standaloneCount, 13);
  assert.equal(view.summary.liveMcpCount, 8);
  assert.equal(view.summary.denominatorLabel, "0 / 21 scored · 0 / 21 comparable");
  assert.equal(formatDenominator(3, 2, 8), "3 / 8 scored · 2 / 8 comparable");

  const byCohort = new Map(view.cohorts.map(c => [c.cohort, c]));
  assert.equal(byCohort.get("standalone").totalTasks, 13);
  assert.equal(byCohort.get("standalone").denominatorLabel, "0 / 13 scored · 0 / 13 comparable");
  assert.equal(byCohort.get("live-mcp").totalTasks, 8);
  assert.equal(byCohort.get("live-mcp").denominatorLabel, "0 / 8 scored · 0 / 8 comparable");
});

test("four-state benchmark cells distinguish measured_zero, reused_a, unmeasured_hold, and sealed_holdout", () => {
  assert.deepEqual(CELL_STATES, ["measured_zero", "reused_a", "unmeasured_hold", "sealed_holdout"]);
  assert.equal(cellStateMeta("sealed_holdout").label, "Sealed Holdout (8 blind, aggregate-only)");

  const digestA = "a".repeat(64);
  const digestB = "b".repeat(64);
  const at = "2026-12-15T14:00:00Z";
  const mkTrial = (slot, task, score) => ({
    arm: "candidate", slot, task, release: "H8.3", state: "completed",
    at, seconds: 120, dispatches: 1, tools: 8, checks: null, score, kb: "ready", toolkit: "observed",
  });

  const mixedRun = {
    id: "activity-ef0123456789abcd",
    kind: "open",
    wave: null,
    state: "completed",
    at,
    trials: [
      mkTrial(1, "roof-deck-design", 0),
      mkTrial(2, "engineers-estimate-check", 0.88),
      mkTrial(3, "mv-conveyance-study", 0.72),
    ],
    abBenchmarks: [
      {
        arm: "candidate", slot: 1, task: "roof-deck-design", state: "completed",
        snapshotAScore: 0, finalABScore: 0, repairDelta: 0,
        snapshotADigest: digestA, finalABDigest: digestB,
        compactions: 0, compactionViolation: false, zeroCompactionBadge: "verified_zero_compactions",
        repairOutcome: "repaired_verified", stageTelemetry: null,
      },
      {
        arm: "candidate", slot: 2, task: "engineers-estimate-check", state: "completed",
        snapshotAScore: 0.88, finalABScore: 0.88, repairDelta: 0,
        snapshotADigest: digestA, finalABDigest: digestA,
        compactions: 0, compactionViolation: false, zeroCompactionBadge: "verified_zero_compactions",
        repairOutcome: "clean_verified", stageTelemetry: null,
      },
      {
        arm: "candidate", slot: 3, task: "mv-conveyance-study", state: "completed",
        snapshotAScore: 0.72, finalABScore: 0.72, repairDelta: 0,
        snapshotADigest: digestA, finalABDigest: digestA,
        compactions: 0, compactionViolation: false, zeroCompactionBadge: "verified_zero_compactions",
        repairOutcome: "rolled_back_to_A", stageTelemetry: null,
      },
      {
        arm: "candidate", slot: 4, task: "wind-diaphragm-shear", state: "interrupted",
        snapshotAScore: null, finalABScore: null, repairDelta: null,
        compactions: 0, compactionViolation: false, zeroCompactionBadge: "verified_zero_compactions",
        repairOutcome: "hold", stageTelemetry: null,
      },
    ],
  };

  const refreshed = parseFeed({...book, activity: [...book.activity, mixedRun]});
  const view = computeOpen21Benchmarks(refreshed);
  assert.equal(view.summary.scoredCount, 3);
  assert.equal(view.summary.comparableCount, 3);
  assert.equal(view.summary.denominatorLabel, "3 / 21 scored · 3 / 21 comparable");
  assert.equal(view.summary.standaloneScoredCount, 2);
  assert.equal(view.summary.liveMcpScoredCount, 1);

  const zeroRow = view.rows.find(r => r.id === "roof-deck-design");
  assert.equal(zeroRow.cellStateA.state, "measured_zero");
  assert.equal(zeroRow.cellStateA.displayValue, "0.00%");
  assert.equal(zeroRow.cellStateAB.state, "measured_zero");
  assert.equal(zeroRow.cellStateAB.displayValue, "0.00%");
  assert.equal(zeroRow.cellStateAB.reusesSnapshotA, false);

  const cleanRow = view.rows.find(r => r.id === "engineers-estimate-check");
  assert.equal(cleanRow.cellStateAB.state, "reused_a");
  assert.equal(cleanRow.cellStateAB.reusesSnapshotA, true);
  assert.match(cleanRow.cellStateAB.shortLabel, /reuses A/);

  const rollbackRow = view.rows.find(r => r.id === "mv-conveyance-study");
  assert.equal(rollbackRow.cellStateAB.state, "reused_a");
  assert.equal(rollbackRow.cellStateAB.reusesSnapshotA, true);
  assert.match(rollbackRow.cellStateAB.shortLabel, /Rollback · reuses A/);

  const holdRow = view.rows.find(r => r.id === "wind-diaphragm-shear");
  assert.equal(holdRow.cellStateAB.state, "unmeasured_hold");
  assert.equal(holdRow.cellStateAB.displayValue, "Hold");

  assert.equal(view.sealedHoldout.state, "sealed_holdout");
  assert.equal(view.sealedHoldout.count, 8);
  assert.equal(classifyBenchmarkCell({isSealedHoldout: true}).state, "sealed_holdout");

  assert.throws(() => validateActivity([{
    ...mixedRun,
    abBenchmarks: [{
      ...mixedRun.abBenchmarks[1],
      snapshotADigest: digestA,
      finalABDigest: digestB,
    }],
  }], book.rings), /consistency/);
});

test("live history crosses the stripping relay, with native fields taking precedence and unknowns kept honest", () => {
  const payload = {
    schema_version: 1, status: "running",
    cycle: "F22(abc1234)·Open21-AB-v2(10)~2:tq4ug0:au",
    captured_at_utc: "2026-12-16T10:05:00Z",
    lanes: [{
      lane: "roof-deck-design", stage: 5, phase: "s1:0.500000:0.750000:v",
      discipline: "t2:AAAKAADwADz__wBQADz_AAHiQHsB",
    }],
    totals: {},
  };
  const projected = validateLiveTelemetryPayload(payload);
  assert.equal(projected.started_at_utc, "2026-12-16T10:00:00.000Z");
  assert.equal(projected.sweep_elapsed_sec, 300);
  assert.equal(projected.slot_429_signals, 390);
  assert.equal(projected.cycle, "F22 (abc1234) · Open21-AB-v2 (10-Lane LPT)");
  const lane = projected.lanes[0];
  assert.equal(lane.started_at_utc, "2026-12-16T10:00:10.000Z");
  assert.equal(lane.finished_at_utc, "2026-12-16T10:04:00.000Z");
  assert.equal(lane.cached_input_tokens, 123456);
  assert.equal(lane.score_ab, 0.75);
  assert.equal(lane.stage_states.s3, "skipped");
  assert.equal(lane.stage_states.s5, "modified");
  assert.equal(lane.s2_findings_count, 1);
  assert.equal(lane.stage_durations_sec.grade, 60);
  assert.equal(lane.stage_durations_sec.s3, null);
  assert.equal(lane.http_429s, null);
  assert.equal(lane.discipline, "Structural");
  const native = validateLiveTelemetryPayload({...payload, slot_429_signals: 0, sweep_elapsed_sec: 301,
    lanes: [{...payload.lanes[0], cached_input_tokens: 0, finished_at_utc: null, stage_states: {s5: "rolled_back"}}]});
  assert.equal(native.slot_429_signals, 0);
  assert.equal(native.sweep_elapsed_sec, 301);
  assert.equal(native.lanes[0].cached_input_tokens, 0);
  assert.equal(native.lanes[0].finished_at_utc, null);
  assert.equal(native.lanes[0].stage_states.s5, "rolled_back");
  const old = validateLiveTelemetryPayload({...payload, cycle: "Old sweep", lanes: [{lane: "roof-deck-design", phase: "queued"}]});
  assert.equal(old.started_at_utc, null);
  assert.equal(old.slot_429_signals, null);
  assert.equal(old.lanes[0].cached_input_tokens, null);
  const completed = validateLiveTelemetryPayload({...payload, status: "completed"});
  assert.equal(completed.sweep_elapsed_sec, 240);
  assert.doesNotThrow(() => validateLiveTelemetryPayload({...payload, cycle: `F22~2:${"z".repeat(100)}:1`}));
});

test("live ordering puts grading and late stages first, then newest finishes, with reversible history filters", () => {
  const raw = [
    {lane: "roof-deck-design", phase: "completed", finished_at_utc: "2026-12-16T10:01:00Z", total_wall_sec: 500},
    {lane: "foundation-strategy", phase: "queued", completed_calls: 0, total_wall_sec: 0},
    {lane: "data-center-site-model", phase: "review", stage: 5, total_wall_sec: 300},
    {lane: "engineers-estimate-check", phase: "completed", finished_at_utc: "2026-12-16T10:02:00Z", stages_activated: {s3: true}},
    {lane: "les-mesh-resolution", phase: "grading", stage: 5, total_wall_sec: 200},
    {lane: "wind-diaphragm-shear", phase: "build", stage: 1, total_wall_sec: 600},
    {lane: "mv-conveyance-study", phase: "review", stage: 5, total_wall_sec: 400},
    {lane: "solar-supplemental-review", phase: "held"},
  ];
  const lanes = validateLiveTelemetryPayload({
    schema_version: 1, status: "running", captured_at_utc: "2026-12-16T10:05:00Z", lanes: raw, totals: {},
  }).lanes;
  assert.deepEqual(orderLiveLanes(lanes).map(lane => lane.lane), [
    "les-mesh-resolution", "mv-conveyance-study", "data-center-site-model", "wind-diaphragm-shear",
    "engineers-estimate-check", "roof-deck-design", "solar-supplemental-review", "foundation-strategy",
  ]);
  assert.deepEqual(orderLiveLanes(lanes, "launch"), lanes);
  assert.equal(orderLiveLanes(lanes, "runtime")[0].lane, "wind-diaphragm-shear");
  assert.equal(liveLaneOccupancy(lanes[4]), "grade");
  assert.equal(lanes.filter(lane => liveLaneMatchesStage(lane, "s3")).length, 1);
  assert.equal(lanes.filter(lane => liveLaneMatchesStage(lane, "grade")).length, 1);
  assert.equal(lanes.filter(lane => liveLaneMatchesStage(lane, "")).length, lanes.length);
  assert.deepEqual(lanes.map(lane => lane.lane), raw.map(lane => lane.lane));
});

test("mergeLiveTelemetrySnapshot enforces anti-stale idle hiding and retains high-water sweep totals across lane exits", () => {
  assert.equal(LIVE_RUNNER_STAGES.length, 6);
  assert.deepEqual(LIVE_RUNNER_STAGES.map(s => s.shortLabel), [
    "0 Spec Compiler",
    "1 Clean Solve [A]",
    "2 Deterministic Audit",
    "3 Surgical Fix",
    "4 Spec Check",
    "5 Cold-Eyes Review",
  ]);

  const indexHtml = readFileSync(new URL("index.html", root), "utf8");
  assert.match(
    indexHtml,
    /<meta\s+name="ple-telemetry-url"\s+content="https:\/\/ple-live-telemetry\.redforest-895261f5\.northeurope\.azurecontainerapps\.io\/v1\/telemetry"\s*\/?>/,
  );

  const t0 = Date.parse("2026-12-15T12:34:35Z");
  const basePayload = {
    schema_version: 1,
    vm_size: "Standard_D48s_v5",
    vcpus: 48,
    ram_gib: 189,
    status: "running",
    cycle: "Benchmark 1 — F1.0 Open-21",
    model_name: "claude-opus-5-5",
    solve_effort: "high",
    fix_effort: "medium",
    captured_at_utc: "2026-12-15T12:34:31Z",
    lanes: [
      {
        lane: "roof-deck-design",
        discipline: "Structural",
        mode: "standalone",
        stage: 1,
        phase: "solve",
        completed_calls: 12,
        cumulative_input_tokens: 185000,
        cumulative_output_tokens: 6200,
        compactions: 0,
        stage_wall_sec: 84,
        total_wall_sec: 112,
        queue_sec: 3,
        model_sec: 74,
        tool_sec: 35,
        last_event_age_sec: 2,
        worker_cpu_pct: 42.5,
        worker_ram_mib: 612,
      },
      {
        lane: "engineers-estimate-check",
        discipline: "Controls",
        mode: "live-mcp",
        stage: 3,
        phase: "fix",
        completed_calls: 18,
        cumulative_input_tokens: 240000,
        cumulative_output_tokens: 9100,
        compactions: 0,
        stage_wall_sec: 45,
        total_wall_sec: 190,
        queue_sec: 4,
        model_sec: 140,
        tool_sec: 46,
        last_event_age_sec: 1,
        worker_cpu_pct: 31.0,
        worker_ram_mib: 540,
      },
    ],
    totals: {
      active_lanes: 2,
      completed_lanes: 0,
      completed_calls: 30,
      cumulative_input_tokens: 425000,
      cumulative_output_tokens: 15300,
      compactions: 0,
      host_cpu_pct: 38.2,
      host_ram_used_gib: 28.4,
    },
  };

  assert.equal(validateLiveTelemetryPayload(basePayload)?.lanes.length, 2);
  assert.equal(validateLiveTelemetryPayload({schema_version: 2}), null);
  assert.equal(validateLiveTelemetryPayload(null), null);

  const s1 = mergeLiveTelemetrySnapshot(null, basePayload, t0);
  assert.equal(s1.standby, false);
  assert.equal(s1.lanes.length, 2);
  assert.equal(s1.totals.completed_calls, 30);
  assert.equal(s1.totals.cumulative_input_tokens, 425000);
  assert.equal(s1.totals.cumulative_output_tokens, 15300);
  const costOfLane = lane => estimateOpusCostUsd({
    inputTokens: lane.cumulative_input_tokens, outputTokens: lane.cumulative_output_tokens, calls: lane.completed_calls,
  });
  assert.equal(s1.estCostUsd, Math.round(basePayload.lanes.reduce((sum, lane) => sum + costOfLane(lane), 0) * 100) / 100);

  // One lane exits its container; active-only payload totals drop transiently while status === "running".
  const exitedLanePayload = {
    ...basePayload,
    captured_at_utc: "2026-12-15T12:34:36Z",
    lanes: [
      {
        ...basePayload.lanes[0],
        stage: 2,
        completed_calls: 15,
        cumulative_input_tokens: 210000,
        cumulative_output_tokens: 7000,
      },
    ],
    totals: {
      active_lanes: 1,
      completed_lanes: 1,
      completed_calls: 15,
      cumulative_input_tokens: 210000,
      cumulative_output_tokens: 7000,
      compactions: 0,
      host_cpu_pct: 19.5,
      host_ram_used_gib: 18.0,
    },
  };
  const s2 = mergeLiveTelemetrySnapshot(s1, exitedLanePayload, t0 + 5000);
  assert.equal(s2.lanes.length, 1);
  assert.equal(s2.totals.completed_lanes, 1);
  assert.equal(s2.totals.completed_calls, 33);
  assert.equal(s2.totals.cumulative_input_tokens, 450000);
  assert.equal(s2.totals.cumulative_output_tokens, 16100);
  assert.equal(s2.estCostUsd, Math.round((costOfLane(exitedLanePayload.lanes[0]) + costOfLane(basePayload.lanes[1])) * 100) / 100);
  const allExited = mergeLiveTelemetrySnapshot(s2, {
    ...exitedLanePayload, lanes: [],
    totals: {...exitedLanePayload.totals, active_lanes: 0, completed_calls: 0, cumulative_input_tokens: 0, cumulative_output_tokens: 0},
  }, t0 + 6000);
  assert.equal(allExited.estCostUsd, s2.estCostUsd);

  // Idle with empty lanes hides rows and resets retained sweep counters.
  const idleEmptyPayload = {
    ...basePayload,
    status: "idle",
    captured_at_utc: "2026-12-15T12:35:00Z",
    lanes: [],
    totals: {
      active_lanes: 0,
      completed_lanes: 2,
      completed_calls: 0,
      cumulative_input_tokens: 0,
      cumulative_output_tokens: 0,
      compactions: 0,
      host_cpu_pct: 1.2,
      host_ram_used_gib: 4.1,
    },
  };
  const s3 = mergeLiveTelemetrySnapshot(s2, idleEmptyPayload, Date.parse("2026-12-15T12:35:02Z"));
  assert.equal(s3.standby, true);
  assert.deepEqual(s3.lanes, []);
  assert.equal(s3.retainedTotals, null);
  assert.equal(s3.estCostUsd, null);

  // Stale (> 180s) non-running snapshot hides fallback ghost lanes automatically.
  const staleIdleWithGhostLanes = {
    ...basePayload,
    status: "idle",
    captured_at_utc: "2026-12-15T12:30:00Z",
  };
  const s4 = mergeLiveTelemetrySnapshot(null, staleIdleWithGhostLanes, Date.parse("2026-12-15T12:35:00Z"));
  assert.equal(s4.isStale, true);
  assert.equal(s4.standby, true);
  assert.deepEqual(s4.lanes, []);

  // New cycle starts fresh without carrying prior cycle high-water marks.
  const nextCyclePayload = {
    ...basePayload,
    cycle: "Benchmark 2 — F1.1 Open-21",
    lanes: [{...basePayload.lanes[0], completed_calls: 4, cumulative_input_tokens: 50000, cumulative_output_tokens: 1500}],
    totals: {
      ...basePayload.totals,
      active_lanes: 1,
      completed_lanes: 0,
      completed_calls: 4,
      cumulative_input_tokens: 50000,
      cumulative_output_tokens: 1500,
    },
  };
  const s5 = mergeLiveTelemetrySnapshot(s2, nextCyclePayload, t0 + 10000);
  assert.equal(s5.totals.completed_calls, 4);
  assert.equal(s5.totals.cumulative_input_tokens, 50000);
  assert.equal(s5.estCostUsd, costOfLane(nextCyclePayload.lanes[0]));
});

test("computeScoreTrends strictly separates Full Open-21 Sweeps from Targeted Anchor-8 Probes with zero synthetic composites", () => {
  const trends = computeScoreTrends(book);
  assert.match(trends.compositePolicy, /never combined into synthetic[\s\S]*composites/i);

  assert.deepEqual(trends.open21Sweeps.map(s => s.code), ["F1.0", "F1.1", "F2.0"]);
  for (const sweep of trends.open21Sweeps) {
    assert.equal(sweep.scope, "open21");
    assert.equal(sweep.totalTasks, 21);
    assert.equal(sweep.scoredCount, 0);
    assert.equal(sweep.comparableCount, 0);
    assert.equal(sweep.denominatorLabel, "0 / 21 scored · 0 / 21 comparable");
    assert.equal(sweep.beforeMean, null);
    assert.equal(sweep.afterMean, null);
  }

  assert.equal(trends.anchorProbes.length, 4);
  assert(trends.anchorProbes.every(p => p.scope === "anchor_probe" && p.totalTasks === 8));
  assert.deepEqual(trends.anchorProbes.map(p => p.code), ["H6 Pilot", "H6 → H8.3", "H8.3 → H8.4", "H8.4 → H13"]);
  assert.deepEqual(trends.anchorProbes.map(p => p.denominatorLabel), [
    "2 / 8 scored · 0 / 8 comparable",
    "2 / 8 scored · 2 / 8 comparable",
    "1 / 8 scored · 1 / 8 comparable",
    "8 / 8 scored · 8 / 8 comparable",
  ]);
  const fullProbe = trends.anchorProbes.find(p => p.code === "H8.4 → H13");
  assert.equal(fullProbe.isFullAnchor8, true);
  assert.equal(formatBenchmarkScore(fullProbe.controlMean), "36.3%");
  assert.equal(formatBenchmarkScore(fullProbe.candidateMean), "35.0%");
  assert.equal(formatRepairDelta(fullProbe.deltaMean), "-1.3 pp");
});
