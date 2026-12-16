import assert from "node:assert/strict";
import test from "node:test";
import {mergeLiveTelemetrySnapshot, validateLiveTelemetryPayload} from "../site/benchmarks.mjs";

const base = {
  schema_version: 1, status: "running", captured_at_utc: "2026-12-16T11:00:00Z",
  lanes: [], totals: {},
};
const cycles = [
  {
    cycle: "F22 (83386d9) · Open21-AB-v2 (10-Lane LPT)",
    label: "Pure 3-Phase FreeHand F2.2", commit: "83386d9",
    loop: "Open21-AB-v2 · Dual-Snapshot A→A+B · 10-Lane LPT",
  },
  {
    cycle: "F23 (abc1234) · All29-AB-v2 (14-Lane LPT)",
    label: "FreeHand Candidate F23", commit: "abc1234",
    loop: "All29-AB-v2 · Dual-Snapshot A→A+B · 14-Lane LPT",
  },
];

for (const {cycle, label, commit, loop} of cycles) {
  test(`relay-stripped provenance is derived from ${cycle}`, () => {
    const result = validateLiveTelemetryPayload({...base, cycle});
    assert.equal(result.factory_loop, loop);
    assert.equal(result.factoryLoop, loop);
    assert.deepEqual(result.harness_bundle, {name: label, commit, image: "Not recorded"});
    assert.deepEqual(result.harnessBundle, {label, commit, image: "Not recorded", packs: []});
  });
}

test("live merge replaces old provenance on cycle changes without retaining stale pins", () => {
  let state = mergeLiveTelemetrySnapshot(null, base, Date.parse(base.captured_at_utc));
  assert.equal(state.harnessBundle.commit, "1968399");
  for (const {cycle, label, commit, loop} of cycles) {
    state = mergeLiveTelemetrySnapshot(state, {...base, cycle}, Date.parse(base.captured_at_utc));
    assert.equal(state.cycle, cycle);
    assert.equal(state.factoryLoop, loop);
    assert.equal(state.harnessBundle.label, label);
    assert.equal(state.harnessBundle.commit, commit);
    assert.equal(state.harnessBundle.image, "Not recorded");
    assert.deepEqual(state.harnessBundle.packs, []);
  }
});

test("explicit provenance wins and partial bundles use cycle metadata only for missing fields", () => {
  const payload = {...base, cycle: cycles[0].cycle};
  const explicit = validateLiveTelemetryPayload({...payload, factory_loop: "Explicit loop",
    harness_bundle: {name: "Explicit candidate", commit: "def5678", image: "serve:explicit"}});
  assert.equal(explicit.factoryLoop, "Explicit loop");
  assert.deepEqual(explicit.harnessBundle, {
    label: "Explicit candidate", commit: "def5678", image: "serve:explicit", packs: [],
  });
  const partial = validateLiveTelemetryPayload({...payload, harness_bundle: {image: "serve:explicit"}});
  assert.deepEqual(partial.harnessBundle, {
    label: cycles[0].label, commit: cycles[0].commit, image: "serve:explicit", packs: [],
  });
});

test("incomplete or unknown cycles never invent legacy commits, images or lane counts", () => {
  const incomplete = validateLiveTelemetryPayload({...base, cycle: "F23 · All29-AB-v2"});
  assert.equal(incomplete.harnessBundle.label, "FreeHand Candidate F23");
  assert.equal(incomplete.harnessBundle.commit, "Not recorded");
  assert.equal(incomplete.factoryLoop, "Not recorded");
  const unknown = validateLiveTelemetryPayload({...base, cycle: "Unrecognized sweep"});
  assert.deepEqual(unknown.harnessBundle, {
    label: "Not recorded", commit: "Not recorded", image: "Not recorded", packs: [],
  });
  assert.equal(unknown.factoryLoop, "Not recorded");
});
