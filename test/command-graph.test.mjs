import assert from "node:assert/strict";
import test from "node:test";
import {commandGraphHealth, mergeLiveTelemetrySnapshot, validateCommandGraph, validateLiveTelemetryPayload} from "../site/benchmarks.mjs";
import {parseFeed} from "../site/projection.mjs";
import {readFieldbook} from "../scripts/fieldbook-data.mjs";

const fixture = () => ({
  schema: "PLE_COMMAND_GRAPH_V1", updated_at_utc: "2026-12-15T18:00:00Z",
  nodes: [
    {id: "session:master", kind: "session", topic: "Master Session", status: "blocked_steering", session_id: "master", role: "Coordinator", reports_to: "PLE Strategy"},
    {id: "worker:a", kind: "worker", lane: "a", topic: "Graph UI", repo_scope: "ple-status", status: "running", depends_on: [], exit_code: null},
    {id: "worker:b", kind: "worker", lane: "b", topic: "Graph data", repo_scope: "ple-status", state: "running", depends_on: ["a"], exit_code: null},
    {id: "worker:done", kind: "worker", lane: "done", repo_scope: "solver-factory", state: "completed", exit_code: 0},
    {id: "benchmark:sweep", kind: "benchmark", run_id: "open21-f20-bench1-aimd", status: "running", active_lanes: 14, effective_llm_limit: 6},
  ],
  edges: [{source: "worker:a", target: "worker:b", kind: "depends_on"}],
  collisions: [], source_errors: [],
});

test("command graph accepts producer fields, clones data, and detects collisions and blocked steering", () => {
  const raw = fixture();
  const graph = validateCommandGraph(raw);
  assert.deepEqual(graph, raw);
  graph.nodes[0].topic = "Edited";
  assert.equal(raw.nodes[0].topic, "Master Session");
  const health = commandGraphHealth(graph);
  assert.equal(health.runningWorkers, 2);
  assert.equal(health.completedWorkers, 1);
  assert.equal(health.activeSessions, 1);
  assert.equal(health.blockedSteering.length, 1);
  assert.deepEqual(health.collisions, [{repo_scope: "ple-status", lanes: ["a", "b"]}]);
  raw.nodes[2].state = "completed";
  assert.equal(commandGraphHealth(validateCommandGraph(raw)).collisions.length, 0);
});

test("workstream actions, commits and up to five session steps survive public validation", () => {
  const raw = fixture();
  Object.assign(raw.nodes[1], {
    area: "ui", current_action: "Rendering the flat workstream feed", commit_sha: "abcdef1234567",
    recent_steps: ["Tool: inspect renderer", "Edit: flatten workstreams", "Test: graph validation",
      "Test: Chromium compact state", "Commit: publish workstream feed"],
  });
  const graph = validateCommandGraph(raw);
  assert.deepEqual(graph, raw);
  graph.nodes[1].recent_steps.push("Only the cloned data changes");
  assert.equal(raw.nodes[1].recent_steps.length, 5);
  assert.deepEqual(validateCommandGraph({...raw, nodes: [{...raw.nodes[1], recent_steps: []}], edges: []}).nodes[0].recent_steps, []);
  raw.nodes[1].commit_sha = "";
  assert.equal(validateCommandGraph(raw).nodes[1].commit_sha, "");
});

test("workstream metadata fails closed for unsafe actions and steps, sealed IDs and malformed values", () => {
  for (const text of [
    "/ho" + "me/private/project", "192.0." + "2.1", "token=" + "private",
    "Bearer " + "credential", "stage_b_" + "sealed_holdout", "SEALED-PRIVATE-TASK",
  ]) {
    for (const field of ["area", "current_action", "commit_sha", "recent_steps"]) {
      const graph = fixture();
      graph.nodes[1][field] = field === "recent_steps" ? [`Tool: ${text}`] : text;
      assert.equal(validateCommandGraph(graph, ["sealed-private-task"]), null, `${field} must reject unsafe text`);
    }
  }
  for (const fields of [
    {area: {}}, {current_action: 1}, {commit_sha: "not-a-commit"}, {commit_sha: "a".repeat(41)},
    {recent_steps: "not-an-array"}, {recent_steps: [""]}, {recent_steps: ["   "]},
    {recent_steps: [null]}, {recent_steps: [{tool: "edit"}]}, {recent_steps: Array(6).fill("Tool: inspect")},
  ]) {
    const graph = fixture();
    Object.assign(graph.nodes[1], fields);
    assert.equal(validateCommandGraph(graph), null);
  }
});

test("command graph rejects unsafe nested strings, unknown fields, malformed nodes and dangling edges", () => {
  const forbidden = [
    "/ho" + "me/private/project", "192.0." + "2.1",
    "password=" + "private", "Bearer " + "credential",
    "ghp_" + "a".repeat(30), "private-holdout",
  ];
  for (const text of forbidden) {
    const graph = fixture();
    graph.nodes[1].topic = text;
    assert.equal(validateCommandGraph(graph, ["private-holdout"]), null);
    graph.nodes[1].topic = "Safe";
    graph.source_errors = [text];
    assert.equal(validateCommandGraph(graph, ["private-holdout"]), null);
  }
  for (const mutate of [
    graph => {graph.nodes[0].topic = {unexpected: "object"};},
    graph => {graph.nodes.push({...graph.nodes[0]});},
    graph => {graph.edges[0].target = "missing";},
    graph => {graph.nodes[1].heartbeat_age_sec = -1;},
    graph => {graph.nodes[1].credentials = "hidden";},
    graph => {graph.updated_at_utc = "not-a-date";},
    graph => {graph.collisions = [{repo_scope: "ple-status", lanes: ["a"]}];},
  ]) {
    const graph = fixture();
    mutate(graph);
    assert.equal(validateCommandGraph(graph), null);
  }
});

test("fieldbook static parsing retains only validated command graphs", () => {
  const book = readFieldbook(new URL("../", import.meta.url));
  assert.deepEqual(parseFeed({...book, command_graph: fixture()}).command_graph, fixture());
  const bad = fixture();
  bad.nodes[0].topic = book.rings.sealedHoldout[0];
  assert.throws(() => parseFeed({...book, command_graph: bad}), /Command graph rejected/);
});

test("live graph updates replace snapshots, reject unsafe graphs and do not reset runner counters", () => {
  const payload = {
    schema_version: 1, status: "running", captured_at_utc: "2026-12-15T18:00:00Z", cycle: "graph-test",
    lanes: [], totals: {completed_calls: 5}, command_graph: fixture(),
  };
  const first = mergeLiveTelemetrySnapshot(null, payload);
  const next = structuredClone(payload);
  next.totals.completed_calls = 2;
  next.command_graph.nodes[0].status = "idle";
  const updated = mergeLiveTelemetrySnapshot(first, next);
  assert.equal(updated.command_graph.nodes[0].status, "idle");
  assert.equal(updated.totals.completed_calls, 5);
  next.command_graph.nodes[0].topic = "token=" + "private";
  assert.equal(validateLiveTelemetryPayload(next), null);
  assert.equal(mergeLiveTelemetrySnapshot(updated, next), updated);
});
