import test from "node:test";
import assert from "node:assert/strict";
import {computeOpen21Benchmarks, estimateOpusCostUsd, mergeActivity, validateBenchmarkObservations} from "../site/projection.mjs";
import {benchmarkTakeaways} from "../site/benchmarks.mjs";
import {validateActivity} from "../site/schema.mjs";
import {readFieldbook, redactHoldoutIdentities} from "../scripts/fieldbook-data.mjs";

function fixture() {
  const domains = ["Civil", "Civil", "Electrical", "Mechanical", "Structural"];
  const ids = ["data-center-site-model", "foundation-strategy", "mv-conveyance-study", "les-mesh-resolution", "roof-deck-design"];
  const before = [0, 0, 0.2, 0.4, 0.8];
  const after = [0, 0, 0.4, 0.6, 1];
  const at = "2026-12-16T08:00:00Z";
  const run = {
    id: "activity-1234567890abcdef", kind: "open", wave: null, state: "completed", at,
    wallSeconds: 60, workerWallSeconds: 500,
    trials: ids.map((task, i) => ({
      arm: "candidate", slot: 1, task, release: null, state: "completed", at,
      seconds: 100, dispatches: 2, tools: null, checks: null, score: after[i], kb: null, toolkit: null,
    })),
    abBenchmarks: ids.map((task, i) => ({
      arm: "candidate", slot: 1, task, state: "completed",
      snapshotAScore: before[i], finalABScore: after[i], repairDelta: after[i] - before[i],
      compactions: 0, compactionViolation: false, zeroCompactionBadge: "verified_zero_compactions",
      repairOutcome: i < 2 ? "unchanged_clean" : "repaired_verified", stageTelemetry: null,
      inputTokens: 1_000_000, cachedInputTokens: 800_000, outputTokens: 100_000, wallSeconds: 100, calls: 2,
    })),
  };
  return {
    rings: {anchor: ids, openWave: [], sealedHoldout: []},
    tasks: ids.map((id, i) => ({id, domain: `${domains[i]} engineering`})),
    activity: [run],
  };
}

test("per-task interviews survive refresh and reject private, sealed and post-grade data", () => {
  const book = fixture();
  const run = book.activity[0];
  const blindInterview = {
    confidence: 0.12, hardestJudgment: "Choose the governing revision.",
    conflicts: ["The earlier memo conflicts with the addendum."], weakPoints: ["Verify cached formulas."],
    failureReason: "Model HTTP 500",
  };
  run.abBenchmarks[0].blindInterview = blindInterview;
  assert.doesNotThrow(() => validateActivity(book.activity, book.rings));
  const refreshed = structuredClone(run);
  delete refreshed.abBenchmarks[0].blindInterview;
  assert.deepEqual(mergeActivity([run], [refreshed])[0].abBenchmarks[0].blindInterview, blindInterview);
  const privatePath = ["", "filesystem", "private", "source.xlsx"].join("/");
  book.rings.sealedHoldout = ["sealed-example"];
  for (const patch of [
    {confidence: -0.1}, {confidence: true}, {confidence: Infinity},
    {score_ab: 0.9}, {hardestJudgment: "Actual score: 90%."},
    {hardestJudgment: privatePath}, {weakPoints: ["Sealed Example needs checking."]},
    {failureReason: ["192", "0", "2", "1"].join(".")},
    {conflicts: ["a", "b", "c"]}, {hardestJudgment: "x".repeat(221)},
    {weakPoints: ["{'raw': 12}"]},
  ]) {
    run.abBenchmarks[0].blindInterview = {...blindInterview, ...patch};
    assert.throws(() => validateActivity(book.activity, book.rings), /Score-blind interview/);
  }
});

test("executive takeaways are bounded, public-safe and selected by benchmark run ID", () => {
  const rings = {sealedHoldout: ["sealed-example"]};
  const makeRun = (id, title) => ({
    run_id: id, recipe: "Completed Open-21",
    takeaways: Array.from({length: 4}, () => ({tag: "Architecture", title, summary: "Preserve source evidence before applying a repair."})),
  });
  const report = {schema: "PLE_BENCHMARK_TAKEAWAYS_V2", runs: {
    first: makeRun("first", "First sweep finding"), second: makeRun("second", "Second sweep finding"),
  }};
  assert.deepEqual(validateBenchmarkObservations(report, rings), report);
  assert.equal(benchmarkTakeaways({benchmarkObservations: report}, "first")[0].title, "First sweep finding");
  assert.equal(benchmarkTakeaways({benchmarkObservations: report}, "second")[0].title, "Second sweep finding");
  assert.deepEqual(benchmarkTakeaways({benchmarkObservations: report}, "missing"), []);
  for (const patch of [
    {title: "x".repeat(91)}, {summary: "x".repeat(241)}, {summary: "| Cluster | --- |"},
    {summary: "{'noop_reuses_a': 12}"}, {summary: "Sealed Example"},
    {summary: ["", "tmp", "private", "source"].join("/")}, {tag: "Unproven"},
  ]) {
    const bad = structuredClone(report);
    bad.runs.first.takeaways[0] = {...bad.runs.first.takeaways[0], ...patch};
    assert.throws(() => validateBenchmarkObservations(bad, rings), /Benchmark observations/);
  }
});

test("population spread, median/IQR and official weighting use graded task denominators", () => {
  const book = fixture();
  validateActivity(book.activity, book.rings);
  const {summary, paperDisciplines} = computeOpen21Benchmarks(book);
  assert.equal(summary.afterRepairMean, 0.4);
  assert.equal(summary.afterRepairSd, 0.379473);
  assert.equal(summary.beforeRepairMean, 0.28);
  assert.equal(summary.beforeRepairSd, 0.299333);
  assert.equal(summary.afterRepairMedian, 0.4);
  assert.equal(summary.afterRepairQ1, 0);
  assert.equal(summary.afterRepairQ3, 0.6);
  assert.equal(summary.stage2BeforeMean, 0.314286);
  assert.equal(summary.stage2AfterMean, 0.482143);
  assert.deepEqual(paperDisciplines.map(group => [group.discipline, group.weight, group.scoredTasks]),
    [["Civil", 9, 2], ["Electrical", 18, 1], ["Mechanical", 23, 1], ["Structural", 6, 1]]);
  assert.equal(summary.appliedRepairCount, 3);
  assert.equal(summary.appliedRepairDeltaMean, 0.2);
});

test("holds and noncomparable A scores never become zeroes or a renormalized weighted estimate", () => {
  const book = fixture();
  book.activity[0].abBenchmarks[4].comparable = false;
  let view = computeOpen21Benchmarks(book);
  assert.equal(view.summary.beforeRepairMean, 0.15);
  assert.equal(view.summary.afterRepairMean, 0.4);
  assert.equal(view.summary.stage2BeforeMean, null);
  assert.equal(view.summary.stage2AfterMean, 0.482143);
  assert.equal(view.summary.appliedRepairCount, 3);
  assert.equal(view.summary.appliedRepairComparableCount, 2);
  book.activity[0].abBenchmarks[4].repairOutcome = "hold";
  view = computeOpen21Benchmarks(book);
  assert.equal(view.summary.stage2AfterMean, null);
  assert.equal(view.summary.afterRepairMean, 0.25);
  assert.equal(view.paperDisciplines[3].scoredTasks, 0);
  book.activity = [];
  view = computeOpen21Benchmarks(book);
  assert.equal(view.summary.afterRepairSd, null);
  assert.equal(view.summary.afterRepairMedian, null);
  assert.equal(view.summary.stage2AfterMean, null);
  book.activity = [fixture().activity[0]];
  book.rings.anchor = [book.rings.anchor[2]];
  view = computeOpen21Benchmarks(book);
  assert.equal(view.summary.afterRepairSd, 0);
  assert.equal(view.summary.afterRepairQ1, 0.4);
  assert.equal(view.summary.afterRepairQ3, 0.4);
});

test("elapsed sweep runtime is independent of summed parallel workers and survives refresh", () => {
  const book = fixture();
  let view = computeOpen21Benchmarks(book);
  assert.equal(view.summary.wallSeconds, 60);
  assert.equal(view.summary.workerWallSeconds, 500);
  assert.equal(view.rows[0].wallSeconds, 100);
  const {wallSeconds, workerWallSeconds, ...refresh} = book.activity[0];
  assert.equal(mergeActivity(book.activity, [refresh])[0].wallSeconds, 60);
  assert.equal(mergeActivity(book.activity, [refresh])[0].workerWallSeconds, 500);
  book.activity = [refresh];
  view = computeOpen21Benchmarks(book);
  assert.equal(view.summary.wallSeconds, null);
  assert.equal(view.summary.workerWallSeconds, 500);
  delete refresh.abBenchmarks[0].wallSeconds;
  view = computeOpen21Benchmarks(book);
  assert.equal(view.summary.workerWallSeconds, null);
});

test("recorded cache reads replace the cost heuristic and hit rate uses token totals", () => {
  assert.equal(estimateOpusCostUsd({inputTokens: 1e6, cachedInputTokens: 800_000, outputTokens: 100_000, calls: 20}), 3.9);
  assert.equal(estimateOpusCostUsd({inputTokens: 1e6, cachedInputTokens: 0}), 5);
  assert.equal(estimateOpusCostUsd({inputTokens: 1e6, cachedInputTokens: 1e6}), 0.5);
  for (const cachedInputTokens of [-1, NaN, Infinity, 1_000_001]) {
    assert.throws(() => estimateOpusCostUsd({inputTokens: 1e6, cachedInputTokens}), RangeError);
  }
  assert.throws(() => estimateOpusCostUsd({cachedInputTokens: 1}), RangeError);
  const book = fixture();
  book.activity[0].abBenchmarks[0].inputTokens = 2e6;
  const view = computeOpen21Benchmarks(book);
  assert.equal(view.summary.promptCacheHitRate, 4e6 / 6e6);
  assert.equal(view.summary.averageCostPerTask, 4.9);
  assert.equal(view.rows[0].cachedInputTokens, 800_000);
  delete book.activity[0].abBenchmarks[0].cachedInputTokens;
  assert.equal(computeOpen21Benchmarks(book).summary.promptCacheHitRate, null);
});

test("public validation rejects invalid cache and wall-clock telemetry", () => {
  const book = fixture();
  for (const [field, value] of [["cachedInputTokens", -1], ["cachedInputTokens", 1_000_001], ["wallSeconds", -1]]) {
    const run = structuredClone(book.activity[0]);
    run.abBenchmarks[0][field] = value;
    assert.throws(() => validateActivity([run], book.rings), /telemetry|tokens/);
  }
  for (const field of ["wallSeconds", "workerWallSeconds"]) {
    assert.throws(() => validateActivity([{...book.activity[0], [field]: -1}], book.rings), /wall-clock/);
  }
});

test("public build identity projection keeps all open IDs and anonymizes all sealed names", () => {
  const book = readFieldbook(new URL("../", import.meta.url));
  const text = JSON.stringify(book);
  const projected = redactHoldoutIdentities(text, book.rings);
  for (const id of book.rings.sealedHoldout) {
    const words = id.replaceAll("-", " ");
    const title = words.replace(/\b\w/g, char => char.toUpperCase());
    for (const identity of [id, words, title]) {
      assert(!projected.includes(identity));
      assert.notEqual(redactHoldoutIdentities(identity, book.rings), identity);
    }
  }
  assert.deepEqual(JSON.parse(projected).rings.sealedHoldout,
    Array.from({length: 8}, (_, i) => `sealed-holdout-${i + 1}`));
  assert.deepEqual(JSON.parse(projected).activity, book.activity);
  for (const id of [...book.rings.anchor, ...book.rings.openWave]) assert(projected.includes(id));
  assert.equal(redactHoldoutIdentities(projected, book.rings), projected);
});
