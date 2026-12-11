import test from "node:test";
import assert from "node:assert/strict";
import {readFieldbook, readJson} from "../scripts/fieldbook-data.mjs";
import {applyEnvelope} from "../scripts/update.mjs";
import {assembleFieldbook, parseFeed, reviewedProjection} from "../site/projection.mjs";
import {validateEvidence, validateRuns} from "../site/schema.mjs";

const root = new URL("../", import.meta.url);
const book = readFieldbook(root);
const evidence = readJson(new URL("site/evidence.json", root));
const initial = {schema: 1, revision: 0, updates: {}};
const event = {
  node: "freeze-paired-run", status: "running", execution: "chat", verifiedAt: "2026-12-11T00:00:00Z",
};
const line = data => `PLE_STATUS_V1 ${JSON.stringify(data)}`;

test("the complete development register and highlighted signals are grounded in the inventory", () => {
  assert.equal(book.tasks.length, 29);
  assert.equal(new Set(book.tasks.map(task => task.id)).size, 29);
  assert.equal(book.streams.length, 10);
  assert.deepEqual(book.chapters.map(chapter => chapter.id), ["mentor", "harness", "vault", "research"]);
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
