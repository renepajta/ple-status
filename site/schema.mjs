import {
  ATOMIC_ROLLBACK_STATES,
  HARNESS_STAGES,
  REPAIR_OUTCOMES,
  SCORE_BEARING_OUTCOMES,
  STAGE_STATES,
  ZERO_COMPACTION_BADGES,
  validateBlindInterview,
} from "./benchmarks.mjs";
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

export function exactOptional(value, requiredKeys, optionalKeys, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label}: unexpected fields`);
  }
  const allowed = new Set([...requiredKeys, ...optionalKeys]);
  const actual = Object.keys(value);
  if (requiredKeys.some(key => !Object.hasOwn(value, key)) || actual.some(key => !allowed.has(key))) {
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

function validateStageTelemetry(telemetry, approved) {
  exact(
    telemetry,
    ["currentStage", "compactions", "compactionViolation", "zeroCompactionBadge", "atomicRollback", "stages"],
    "Stage telemetry",
  );
  if (!nullable(telemetry.currentStage, v => integer(v, HARNESS_STAGES.length - 1)) ||
      !nullable(telemetry.compactions, v => integer(v, 1_000_000)) ||
      typeof telemetry.compactionViolation !== "boolean" ||
      !ZERO_COMPACTION_BADGES.includes(telemetry.zeroCompactionBadge) ||
      !ATOMIC_ROLLBACK_STATES.includes(telemetry.atomicRollback) ||
      (!approved && ["clean_locked", "rolled_back_to_A"].includes(telemetry.atomicRollback)) ||
      !Array.isArray(telemetry.stages) || telemetry.stages.length !== HARNESS_STAGES.length) {
    throw new Error("Stage telemetry failed field allowlist validation");
  }
  let stageSum = 0;
  let hasStageComp = false;
  for (let idx = 0; idx < HARNESS_STAGES.length; idx += 1) {
    const step = telemetry.stages[idx];
    exact(step, ["stage", "name", "state", "seconds", "compactions"], "Stage telemetry step");
    if (step.stage !== idx || step.name !== HARNESS_STAGES[idx].name ||
        !STAGE_STATES.includes(step.state) ||
        (!approved && (step.state === "rolled_back" || step.seconds !== null)) ||
        !nullable(step.seconds, v => bounded(v, 604_800)) ||
        !nullable(step.compactions, v => integer(v, 1_000_000))) {
      throw new Error("Stage telemetry step failed field allowlist validation");
    }
    if (step.compactions !== null) {
      hasStageComp = true;
      stageSum += step.compactions;
    }
  }
  if (telemetry.compactions !== null && hasStageComp && telemetry.compactions < stageSum) {
    throw new Error("Stage telemetry compactions inconsistent");
  }
  const expectedViolation = (telemetry.compactions ?? 0) > 0 || stageSum > 0;
  const expectedBadge = expectedViolation
    ? "zero_compaction_violation"
    : telemetry.compactions === 0
      ? "verified_zero_compactions"
      : "pending";
  if (telemetry.compactionViolation !== expectedViolation || telemetry.zeroCompactionBadge !== expectedBadge) {
    throw new Error("Stage telemetry compactionViolation mismatch");
  }
}

export function validateActivity(runs, rings) {
  if (!Array.isArray(runs) || runs.length > 1000) throw new Error("Invalid activity inventory");
  const seen = new Set();
  for (const run of runs) {
    exactOptional(run, ["id", "kind", "wave", "state", "at", "trials"],
      ["abBenchmarks", "stageTelemetry", "factoryLoop", "harnessBundle", "modelConfig", "benchmarkRunId", "wallSeconds", "workerWallSeconds"], "Activity run");
    for (const field of ["wallSeconds", "workerWallSeconds"]) {
      if (Object.hasOwn(run, field) && !nullable(run[field], v => bounded(v, field === "wallSeconds" ? 604_800 : 604_800 * 3000))) {
        throw new Error("Invalid benchmark wall-clock telemetry");
      }
    }
    const publicText = value => typeof value === "string" && value.trim().length > 0 && value.length <= 600 &&
      !/(?:\/(?:home|mnt|Users)\/|\b(?:\d{1,3}\.){3}\d{1,3}\b|-----BEGIN|gh[pousr]_|github_pat_|xox[baprs]-|stage_b_sealed_holdout|(?:test-stdout|reward)\.txt)/i.test(value) &&
      !rings.sealedHoldout.some(id => value.includes(id));
    if (Object.hasOwn(run, "benchmarkRunId") && !publicText(run.benchmarkRunId)) {
      throw new Error("Benchmark run ID failed provenance validation");
    }
    if (Object.hasOwn(run, "factoryLoop") && !publicText(run.factoryLoop)) {
      throw new Error("Invalid public Factory Loop provenance");
    }
    if (Object.hasOwn(run, "harnessBundle")) {
      exact(run.harnessBundle, ["label", "commit", "image", "packs"], "Harness Bundle");
      const {label, commit, image, packs} = run.harnessBundle;
      if (![label, commit, image].every(publicText) || !Array.isArray(packs) ||
          packs.length > 12 || !packs.every(publicText)) throw new Error("Invalid public Harness Bundle provenance");
    }
    if (Object.hasOwn(run, "modelConfig")) {
      exact(run.modelConfig, ["model", "solveEffort", "fixEffort"], "Model config");
      if (!Object.values(run.modelConfig).every(publicText)) throw new Error("Invalid public model provenance");
    }
    const arena = run.kind === "arena";
    const tasks = run.kind === "wave"
      ? rings.openWave
      : run.kind === "anchor"
        ? rings.anchor
        : [...rings.anchor, ...rings.openWave];
    if (!/^activity-[0-9a-f]{16}$/.test(run.id) || seen.has(run.id) ||
        !["arena", "anchor", "wave", "open"].includes(run.kind) ||
        (run.kind === "wave" ? !integer(run.wave, 99) || run.wave === 0 : run.wave !== null) ||
        !["running", "completed", "interrupted"].includes(run.state) || !isInstant(run.at) ||
        !Array.isArray(run.trials) || !run.trials.length || run.trials.length > 3000) {
      throw new Error("Activity run failed field allowlist validation");
    }
    seen.add(run.id);
    const trials = new Set();
    for (const trial of run.trials) {
      exact(trial, ["arm", "slot", "task", "release", "state", "at", "seconds", "dispatches", "tools",
        "checks", "score", "kb", "toolkit"], "Activity trial");
      const key = `${trial.task}/${trial.slot}/${trial.arm}`;
      if (trials.has(key) || !["control", "candidate"].includes(trial.arm) ||
          !integer(trial.slot, arena ? 5 : 99) || trial.slot === 0 ||
          (arena ? trial.task !== null || trial.score !== null :
            !tasks.includes(trial.task) || rings.sealedHoldout.includes(trial.task) || trial.checks !== null) ||
          ![null, "H6", "H8", "H8.3"].includes(trial.release) ||
          !["running", "queued", "interrupted", "completed", "failed"].includes(trial.state) ||
          (trial.score !== null && (run.state !== "completed" || trial.state !== "completed")) ||
          !isInstant(trial.at) || trial.at > run.at ||
          !nullable(trial.seconds, v => bounded(v, 604_800)) ||
          !nullable(trial.dispatches, v => integer(v, 1_000_000)) ||
          !nullable(trial.tools, v => integer(v, 1_000_000)) ||
          !nullable(trial.checks, v => integer(v, 4)) || !nullable(trial.score, v => bounded(v, 1)) ||
          ![null, "ready", "unavailable"].includes(trial.kb) ||
          ![null, "attempted", "observed"].includes(trial.toolkit)) {
        throw new Error("Activity trial failed field allowlist validation");
      }
      trials.add(key);
    }
    if (Object.hasOwn(run, "stageTelemetry") && run.stageTelemetry !== null) {
      validateStageTelemetry(run.stageTelemetry, run.state === "completed");
    }
    if (Object.hasOwn(run, "abBenchmarks")) {
      if (arena || !Array.isArray(run.abBenchmarks) || !run.abBenchmarks.length || run.abBenchmarks.length > 3000) {
        throw new Error("Activity abBenchmarks failed field allowlist validation");
      }
      const seenAb = new Set();
      for (const item of run.abBenchmarks) {
        exactOptional(
          item,
          [
            "arm", "slot", "task", "state", "snapshotAScore", "finalABScore",
            "repairDelta", "compactions", "compactionViolation", "zeroCompactionBadge",
            "repairOutcome", "stageTelemetry",
          ],
          ["snapshotADigest", "finalABDigest", "inputTokens", "outputTokens", "cachedInputTokens", "wallSeconds", "calls", "toolAudit", "comparable", "blindInterview"],
          "AB benchmark",
        );
        if (Object.hasOwn(item, "blindInterview")) validateBlindInterview(item.blindInterview, rings.sealedHoldout);
        if (Object.hasOwn(item, "toolAudit")) {
          exactOptional(item.toolAudit, [], ["mcp", "toolkit"], "Tool audit");
          if (!Object.values(item.toolAudit).every(value => ["observed", "attempted", "unavailable", "not_used"].includes(value))) {
            throw new Error("Invalid recorded tool audit status");
          }
        }
        const abKey = `${item.task}/${item.slot}/${item.arm}`;
        const stepCompleted = run.state === "completed" && item.state === "completed";
        if (Object.hasOwn(item, "comparable") && typeof item.comparable !== "boolean") {
          throw new Error("AB benchmark comparable must be a boolean");
        }
        for (const field of ["inputTokens", "outputTokens", "cachedInputTokens", "calls"]) {
          if (Object.hasOwn(item, field) && !nullable(item[field], v => Number.isSafeInteger(v) && v >= 0)) {
            throw new Error("AB benchmark token/call telemetry must contain non-negative integers");
          }
        }
        if (item.cachedInputTokens != null && (item.inputTokens == null || item.cachedInputTokens > item.inputTokens)) {
          throw new Error("AB benchmark cached input tokens exceed recorded input tokens");
        }
        if (Object.hasOwn(item, "wallSeconds") && !nullable(item.wallSeconds, v => bounded(v, 604_800))) {
          throw new Error("Invalid task wall-clock telemetry");
        }
        if (seenAb.has(abKey) || !["control", "candidate"].includes(item.arm) ||
            !integer(item.slot, 99) || item.slot === 0 ||
            !tasks.includes(item.task) || rings.sealedHoldout.includes(item.task) ||
            !["running", "queued", "interrupted", "completed", "failed"].includes(item.state) ||
            !REPAIR_OUTCOMES.includes(item.repairOutcome) ||
            !nullable(item.compactions, v => integer(v, 1_000_000)) ||
            typeof item.compactionViolation !== "boolean" ||
            !ZERO_COMPACTION_BADGES.includes(item.zeroCompactionBadge) ||
            (Object.hasOwn(item, "snapshotADigest") && !nullable(item.snapshotADigest, v => typeof v === "string" && v.length <= 256)) ||
            (Object.hasOwn(item, "finalABDigest") && !nullable(item.finalABDigest, v => typeof v === "string" && v.length <= 256))) {
          throw new Error("AB benchmark failed field allowlist validation");
        }
        if (item.stageTelemetry !== null) {
          validateStageTelemetry(item.stageTelemetry, stepCompleted);
        }
        const expectedCompViolation =
          (item.compactions ?? 0) > 0 || Boolean(item.stageTelemetry?.compactionViolation);
        const expectedCompBadge = expectedCompViolation
          ? "zero_compaction_violation"
          : item.compactions === 0
            ? "verified_zero_compactions"
            : "pending";
        if (item.compactionViolation !== expectedCompViolation || item.zeroCompactionBadge !== expectedCompBadge) {
          throw new Error("AB benchmark compactionViolation mismatch");
        }
        if (!stepCompleted || !SCORE_BEARING_OUTCOMES.has(item.repairOutcome)) {
          if (!stepCompleted && SCORE_BEARING_OUTCOMES.has(item.repairOutcome)) {
            throw new Error("Incomplete AB benchmark cannot carry score-bearing repairOutcome");
          }
          if (item.snapshotAScore !== null || item.finalABScore !== null || item.repairDelta !== null) {
            throw new Error("Unapproved or incomplete AB benchmark cannot expose scores");
          }
        } else {
          const reusesA = ["unchanged_clean", "clean_verified", "rolled_back_to_A"].includes(item.repairOutcome);
          const digestMismatch =
            reusesA &&
            typeof item.snapshotADigest === "string" &&
            typeof item.finalABDigest === "string" &&
            item.snapshotADigest !== item.finalABDigest;
          const validPair = item.comparable === false
            ? !reusesA && nullable(item.snapshotAScore, v => bounded(v, 1)) && item.repairDelta === null
            : bounded(item.snapshotAScore, 1) &&
              typeof item.repairDelta === "number" && Number.isFinite(item.repairDelta) &&
              item.repairDelta >= -1 && item.repairDelta <= 1 &&
              Math.round((item.finalABScore - item.snapshotAScore) * 1e6) === Math.round(item.repairDelta * 1e6);
          if (!validPair || !bounded(item.finalABScore, 1) ||
              (reusesA && Math.round(item.repairDelta * 1e6) !== 0) ||
              digestMismatch) {
            throw new Error("AB benchmark score/delta consistency check failed");
          }
        }
        seenAb.add(abKey);
      }
    }
  }
  return runs;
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
