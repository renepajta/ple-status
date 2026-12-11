import {nodeIds, retiredSteps, taskIds} from "./workflow.mjs";

export const models = ["Claude Opus 5.5", "GPT-6.2 Sol", "GPT-6.2 Sol (xhigh)", "GPT-6.2 Astra"];
export const reports = ["planned", "unverified", "complete", "blocked", "running"];
const modes = ["none", "chat", "detached-host"];
const tracks = ["hermes", "ghcp", "reference"];
const outcomes = ["graded", "harness-failure", "unmeasured", "measured-other"];
const gates = ["pass", "fail", "blocked", "unresolved", "not-applicable"];
const areas = ["baselines", "pilot-runs"];
const roles = ["control", "candidate", "experiment"];
const power = ["running", "stopped", "deallocated", "starting", "stopping", "unknown", "unavailable", "unchecked"];

export function exact(value, keys, label) {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      Object.keys(value).length !== keys.length || keys.some(key => !Object.hasOwn(value, key))) {
    throw new Error(`${label}: unexpected fields`);
  }
}

export function isInstant(value) {
  if (typeof value !== "string" || !/^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(value)) return false;
  const parsed = new Date(value);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().replace(".000Z", "Z") === value;
}

function bounded(value, max) {
  return Number.isFinite(value) && value >= 0 && value <= max;
}
function integer(value, max = 100_000_000) {
  return Number.isInteger(value) && value >= 0 && value <= max;
}
function nullable(value, check) {
  return value === null || check(value);
}

export function validUpdate(event, {allowRetired = false} = {}) {
  exact(event, ["node", "status", "execution", "verifiedAt"], "Workflow event");
  if (!(nodeIds.has(event.node) || allowRetired && retiredSteps.has(event.node)) ||
      !reports.includes(event.status) || !modes.includes(event.execution) ||
      (event.status === "running") !== (event.execution !== "none") || !isInstant(event.verifiedAt)) {
    throw new Error("Workflow event: invalid node, status, execution or timestamp");
  }
  return event;
}

export function validateState(state) {
  exact(state, ["schema", "revision", "updates"], "Workflow state");
  if (state.schema !== 1 || !integer(state.revision) || !state.updates ||
      typeof state.updates !== "object" || Array.isArray(state.updates) ||
      Object.keys(state.updates).length > state.revision) throw new Error("Invalid workflow state");
  for (const [node, update] of Object.entries(state.updates)) {
    validUpdate(update, {allowRetired: true});
    if (update.node !== node) throw new Error("Workflow update stored under the wrong node");
  }
  return state;
}

export function validateRuns(runs) {
  if (!Array.isArray(runs) || runs.length > 10_000) throw new Error("Run inventory is not a bounded array");
  const ids = new Set();
  for (const row of runs) {
    exact(row, ["id", "task", "area", "track", "version", "role", "model", "at", "score", "state",
      "seconds", "steps", "dispatches", "gate", "complete"], "Public run");
    const tag = row.version;
    const versionOK = tag === null || typeof tag === "string" && (
      row.track === "hermes" && /^H[0-7]$/.test(tag) || row.track === "ghcp" && /^v[1-7]$/.test(tag)
    );
    if (typeof row.id !== "string" || !/^run-[0-9a-f]{16}$/.test(row.id) || ids.has(row.id) ||
        !taskIds.has(row.task) || !areas.includes(row.area) || !tracks.includes(row.track) ||
        !roles.includes(row.role) || !versionOK || !nullable(row.model, v => models.includes(v)) ||
        !nullable(row.at, isInstant) || !nullable(row.score, v => bounded(v, 1)) ||
        !outcomes.includes(row.state) || (row.state === "unmeasured") !== (row.score === null) ||
        !nullable(row.seconds, v => bounded(v, 604_800)) ||
        !nullable(row.steps, integer) || !nullable(row.dispatches, integer) ||
        !nullable(row.gate, v => gates.includes(v)) || !nullable(row.complete, v => typeof v === "boolean")) {
      throw new Error("Public run failed field allowlist validation");
    }
    ids.add(row.id);
  }
  return runs;
}

export function validateEvidence(data) {
  exact(data, ["mentor", "submission", "vault", "runner"], "Operations");
  const {mentor, submission, vault, runner} = data;
  exact(mentor, ["passed", "total", "modules", "checkedAt"], "Mentor checks");
  exact(submission, ["present", "total"], "Package checks");
  exact(vault, ["cards", "markdownFiles", "streams"], "Vault inventory");
  exact(runner, ["power", "size", "checkedAt"], "Runner snapshot");
  if (!integer(mentor.passed, 5000) || !integer(mentor.total, 5000) || mentor.passed > mentor.total ||
      !integer(mentor.modules, 7) || !isInstant(mentor.checkedAt) ||
      !integer(submission.present, 6) || submission.total !== 6 ||
      !integer(vault.cards) || !integer(vault.markdownFiles) || !integer(vault.streams, 10) ||
      !power.includes(runner.power) || ![null, "D16s_v5"].includes(runner.size) ||
      !nullable(runner.checkedAt, isInstant)) throw new Error("Operations failed field allowlist validation");
  return data;
}

export function validateFactoryEvidence(data) {
  if (data === undefined) return null;
  exact(data, ["synthetic", "leakage"], "Factory evidence");
  const {synthetic, leakage} = data;
  exact(synthetic, ["clean", "mutant", "alternative", "verified", "total", "seconds", "testsPassed"], "Synthetic receipt");
  exact(leakage, ["checkedTaskIds", "checkedPrivateTerms", "matches"], "Leakage receipt");
  if (![synthetic.clean, synthetic.mutant, synthetic.alternative, synthetic.verified, synthetic.total].every(n => integer(n, 1000)) ||
      synthetic.clean + synthetic.mutant + synthetic.alternative !== synthetic.total ||
      synthetic.verified > synthetic.total || !bounded(synthetic.seconds, 3600) || !integer(synthetic.testsPassed, 1000) ||
      !integer(leakage.checkedTaskIds, 29) || !integer(leakage.checkedPrivateTerms, 1000) || !integer(leakage.matches)) {
    throw new Error("Invalid Factory receipt counters");
  }
  return data;
}
