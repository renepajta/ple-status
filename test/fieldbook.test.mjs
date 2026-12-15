import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {readFieldbook, readJson} from "../scripts/fieldbook-data.mjs";
import {applyEnvelope} from "../scripts/update.mjs";
import {assembleFieldbook, mergeActivity, mergeLocal, parseFeed, resolveStepId, reviewedProjection} from "../site/projection.mjs";
import {provisionalRings, validateRingPlan, validateRings} from "../site/rings.mjs";
import {validateActivity, validateEvidence, validateRuns} from "../site/schema.mjs";
import {retiredSteps} from "../site/workflow.mjs";

const root = new URL("../", import.meta.url);
const book = readFieldbook(root);
const evidence = readJson(new URL("site/evidence.json", root));
const initial = {schema: 1, revision: 0, updates: {}};
const event = {
  node: "eval-preflight", status: "running", execution: "chat", verifiedAt: "2026-12-11T00:00:00Z",
};
const line = data => `PLE_STATUS_V1 ${JSON.stringify(data)}`;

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
