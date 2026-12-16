import {tasks} from "./workflow.mjs";

const LIVE_DISCIPLINES = new Map(tasks.map(task => [task.id, task.domain.replace(/ engineering$/, "")]));

export const REPAIR_OUTCOMES = [
  "unchanged_clean",
  "clean_verified",
  "repaired_verified",
  "rolled_back_to_A",
  "pending",
  "hold",
];

export const SCORE_BEARING_OUTCOMES = new Set([
  "unchanged_clean",
  "clean_verified",
  "repaired_verified",
  "rolled_back_to_A",
]);

export const REUSED_A_OUTCOMES = new Set([
  "unchanged_clean",
  "clean_verified",
  "rolled_back_to_A",
]);

export const CELL_STATES = [
  "measured_zero",
  "reused_a",
  "unmeasured_hold",
  "sealed_holdout",
];

export const BENCHMARK_COHORTS = [
  "standalone",
  "live-mcp",
];

export const LIVE_MCP_OPEN_TASKS = [
  "engineers-estimate-check",
  "footing-settlement-verification",
  "les-mesh-resolution",
  "permission-to-operate-memo",
  "pre-application-capacity-response",
  "shoring-design-verification",
  "solar-supplemental-review",
  "solar-witness-test-package",
];

export const STANDALONE_OPEN_TASKS = [
  "roof-deck-design",
  "wind-diaphragm-shear",
  "eor-review-corrections",
  "data-center-site-model",
  "foundation-strategy",
  "frame-extension-method",
  "landscape-sheet-revision",
  "data-hall-device-takeoff",
  "mv-conveyance-study",
  "data-hall-mep-routing",
  "data-hall-mep-routing-offset",
  "fire-test-validation-memo",
  "heat-rejection-life-cycle-cost",
];

const LIVE_MCP_SET = new Set(LIVE_MCP_OPEN_TASKS);
const STANDALONE_SET = new Set(STANDALONE_OPEN_TASKS);

export const LIVE_TELEMETRY_STALE_SEC = 180;

export const CURRENT_PROVENANCE = {
  factoryLoop: "Open21-AB-v2 · Dual-Snapshot A→A+B · ReplayAgent · 14-Lane LPT",
  harnessBundle: {
    label: "FreeHand-5Stage F2.0",
    commit: "1968399",
    image: "plebench-serve:481fd8f9dde4213c",
    packs: ["Modalities v2", "Stage-0 DSL Fallback", "Physics/3D Pack"],
  },
  modelConfig: {model: "claude-opus-5-5", solveEffort: "high", fixEffort: "medium"},
};

export function runProvenance(run = {}, legacyLabel = null) {
  if (legacyLabel) return {
    factoryLoop: "Hermes-Harbor-v1 (Single-Snapshot · 8 Anchors)",
    harnessBundle: {
      label: legacyLabel === "H13" ? "H13-ZeroProse (-72.8% static prose)" : legacyLabel,
      commit: ({"H8.3": "c77b48c", "H13": "4967508"})[legacyLabel] ?? "Not recorded",
      image: "Not recorded", packs: [],
    },
    modelConfig: {model: "Claude Opus 5.5", solveEffort: "Not recorded", fixEffort: "Single-snapshot"},
  };
  const candidate = run.candidate ?? {};
  return {
    factoryLoop: run.factoryLoop ?? run.factory_loop ?? "Open21-AB-v2 (Dual-Snapshot A→A+B · ReplayAgent)",
    harnessBundle: run.harnessBundle ?? {
      label: candidate.name ?? "Unrecorded Open-21 candidate",
      commit: candidate.commit ?? "Not recorded",
      image: candidate.serve_image_tag ?? "Not recorded",
      packs: candidate.packs ?? [],
    },
    modelConfig: run.modelConfig ?? {
      model: run.model_name ?? "Not recorded",
      solveEffort: run.solve_effort ?? "Not recorded",
      fixEffort: run.fix_effort ?? "Not recorded",
    },
  };
}

export const LIVE_RUNNER_STAGES = [
  {stage: 0, shortLabel: "0 Spec Compiler", label: "Spec Compiler", tone: "stone", pillClass: "stage-pill-0"},
  {stage: 1, shortLabel: "1 Clean Solve [A]", label: "Clean Solve [A]", tone: "blue", pillClass: "stage-pill-1"},
  {stage: 2, shortLabel: "2 Deterministic Audit", label: "Deterministic Audit", tone: "purple", pillClass: "stage-pill-2"},
  {stage: 3, shortLabel: "3 Surgical Fix", label: "Surgical Fix", tone: "amber", pillClass: "stage-pill-3"},
  {stage: 4, shortLabel: "4 Spec Check", label: "Spec Check", tone: "blue", pillClass: "stage-pill-4"},
  {stage: 5, shortLabel: "5 Cold-Eyes Review", label: "Cold-Eyes Review", tone: "green", pillClass: "stage-pill-5"},
];

export const INTERVIEW_TAKEAWAY_THEMES = [
  {
    id: "authority-eml-precedence",
    title: "Authority & .eml Revision Precedence",
    summary:
      "Reconcile late correspondence, addenda, and authority-having-jurisdiction amendments before locking governing criteria; record a formal authority hold when primary authority inputs are missing or superseded rather than extrapolating.",
    guardrail: "Stage 0 Spec Compiler indexes dated .eml / addendum supersedes chains before any calculation begins.",
    confidence: "Guarded until supersedes chain verified",
    suspectedWeakPoints: [
      "Late .eml or addendum overriding earlier sheet notes",
      "Implicit jurisdiction threshold assumed without stamped authority",
    ],
    missingInputs: [
      "Signed authority-having-jurisdiction determination when correspondence conflicts",
    ],
    openTasks: [
      "eor-review-corrections",
      "permission-to-operate-memo",
      "pre-application-capacity-response",
      "solar-supplemental-review",
      "landscape-sheet-revision",
    ],
  },
  {
    id: "multi-case-envelope",
    title: "Multi-Case Envelope Coverage",
    summary:
      "Evaluate calculated and prescriptive limits across the full bounded load, thermal, and operating envelope—keeping chord, collector, geotechnical, and transient actions distinct instead of collapsing to one assumed governing case.",
    guardrail: "Stage 2 Deterministic Audit verifies separate demand/capacity rows for every required load and operating combination.",
    confidence: "High when full load-case matrix audited",
    suspectedWeakPoints: [
      "Single assumed governing load case masking uplift or collector demand",
      "Prescriptive minimum floor omitted alongside calculated demand",
    ],
    missingInputs: [
      "Explicit load-combination or seasonal operating boundary confirmation",
    ],
    openTasks: [
      "roof-deck-design",
      "wind-diaphragm-shear",
      "shoring-design-verification",
      "footing-settlement-verification",
      "foundation-strategy",
      "frame-extension-method",
      "heat-rejection-life-cycle-cost",
      "fire-test-validation-memo",
    ],
  },
  {
    id: "solid-touchdown-clearance",
    title: "3D Solid Touchdown & Clearance",
    summary:
      "Reopen exported IFC and mesh deliverables in world coordinates to verify physical port-to-solid contact, mapped-item transforms, shared-entry routing clearance, and non-oscillatory mesh refinement before closure.",
    guardrail: "Stage 2 reopens saved IFC/mesh bytes in world coordinates and rejects floating ports or solid-clearance collisions.",
    confidence: "Moderate until world-coordinate solid check passes",
    suspectedWeakPoints: [
      "Nested IFC mapped-item transform offset leaving floating ports",
      "Shared-corridor clearance collision or coarse boundary mesh",
    ],
    missingInputs: [
      "Post-export world-coordinate bounding-box and clash verification",
    ],
    openTasks: [
      "data-center-site-model",
      "data-hall-mep-routing",
      "data-hall-mep-routing-offset",
      "les-mesh-resolution",
      "mv-conveyance-study",
    ],
  },
  {
    id: "workbook-cache-parity",
    title: "Workbook Cache & Report Parity",
    summary:
      "Recompute saved formula caches, audit full referenced cell ranges and flagged rows, and verify byte-exact parity between calculation workbooks, quantity takeoffs, and narrative engineering reports.",
    guardrail: "Stage 2 & Stage 5 recompute workbook formula caches and cross-check summary tables against report prose.",
    confidence: "High after headless formula-cache recalculation",
    suspectedWeakPoints: [
      "Stale cached .xlsx formula values diverging from edited cell formulas",
      "Summary table rounding drift between workbook tabs and .docx narrative",
    ],
    missingInputs: [
      "Recalculated workbook cache values and cross-sheet parity check",
    ],
    openTasks: [
      "data-hall-device-takeoff",
      "engineers-estimate-check",
      "solar-witness-test-package",
    ],
  },
];

export const STAGE_STATES = [
  "pending",
  "running",
  "completed",
  "skipped",
  "failed",
  "rolled_back",
];

export const ATOMIC_ROLLBACK_STATES = [
  "standby",
  "clean_locked",
  "rolled_back_to_A",
  "not_recorded",
];

export const ZERO_COMPACTION_BADGES = [
  "zero_compaction_violation",
  "verified_zero_compactions",
  "pending",
];

export const HARNESS_STAGES = [
  {
    stage: 0,
    name: "Compile",
    label: "Spec Compile",
    detail: "Pre-solve deliverable & rubric contract synthesis",
  },
  {
    stage: 1,
    name: "Solve (Snapshot A)",
    label: "Clean Solve [A]",
    detail: "Fresh-context primary solve; freezes immutable Snapshot A",
  },
  {
    stage: 2,
    name: "Mechanical Check",
    label: "Deterministic Audit",
    detail: "Zero-token geometry, workbook, unit & schema audit",
  },
  {
    stage: 3,
    name: "Surgical Repair",
    label: "Surgical Fix",
    detail: "Delta-only defect repair; skipped when audit is clean",
  },
  {
    stage: 4,
    name: "Source-Arbitrated Review",
    label: "Source Arbitration",
    detail: "Fresh-context primary-source & task-check arbitration",
  },
  {
    stage: 5,
    name: "Regression Lock (Final A+B)",
    label: "Regression Lock [A+B]",
    detail: "Joint audit + review lock; atomic rollback to A on regression",
  },
];

export const BENCHMARK_DISCIPLINES = [
  "Structural / Civil / Geotechnical",
  "Mechanical / Thermal / CFD",
  "Electrical / Power / Solar",
  "Cross-Discipline / Specifications & Controls",
];

export const PAPER_DISCIPLINE_WEIGHTS = {Civil: 9, Electrical: 18, Mechanical: 23, Structural: 6};

const CROSS_DISCIPLINE_OPEN_TASKS = new Set([
  "data-center-site-model",
  "pre-application-capacity-response",
  "engineers-estimate-check",
  "eor-review-corrections",
]);

export const OPEN_WAVE_ASSIGNMENTS = new Map([
  ["data-hall-device-takeoff", {ringGroup: "wave_1", ringLabel: "Wave 1", waveNumber: 1}],
  ["fire-test-validation-memo", {ringGroup: "wave_1", ringLabel: "Wave 1", waveNumber: 1}],
  ["landscape-sheet-revision", {ringGroup: "wave_1", ringLabel: "Wave 1", waveNumber: 1}],
  ["frame-extension-method", {ringGroup: "wave_2", ringLabel: "Wave 2", waveNumber: 2}],
  ["solar-supplemental-review", {ringGroup: "wave_2", ringLabel: "Wave 2", waveNumber: 2}],
  ["engineers-estimate-check", {ringGroup: "wave_2", ringLabel: "Wave 2", waveNumber: 2}],
  ["eor-review-corrections", {ringGroup: "wave_3", ringLabel: "Wave 3", waveNumber: 3}],
  ["permission-to-operate-memo", {ringGroup: "wave_3", ringLabel: "Wave 3", waveNumber: 3}],
  ["shoring-design-verification", {ringGroup: "wave_3", ringLabel: "Wave 3", waveNumber: 3}],
  ["foundation-strategy", {ringGroup: "wave_4", ringLabel: "Wave 4", waveNumber: 4}],
  ["footing-settlement-verification", {ringGroup: "wave_4", ringLabel: "Wave 4", waveNumber: 4}],
  ["solar-witness-test-package", {ringGroup: "wave_4", ringLabel: "Wave 4", waveNumber: 4}],
  ["les-mesh-resolution", {ringGroup: "wave_4", ringLabel: "Wave 4", waveNumber: 4}],
]);

function round6(value) {
  const rounded = Math.round(value * 1e6) / 1e6;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function meanOf(values) {
  if (!values.length) return null;
  return round6(values.reduce((sum, v) => sum + v, 0) / values.length);
}

function medianOf(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const raw = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return round6(raw);
}

function populationSd(values) {
  if (!values.length) return null;
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  return round6(Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length));
}

function quantileOf(values, probability) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const position = (sorted.length - 1) * probability;
  const lower = Math.floor(position);
  return round6(sorted[lower] + (sorted[Math.ceil(position)] - sorted[lower]) * (position - lower));
}

function completeSum(values) {
  return values.length && values.every(value => value != null)
    ? values.reduce((sum, value) => sum + value, 0) : null;
}

export function disciplineForTask(taskId, domain) {
  if (BENCHMARK_DISCIPLINES.includes(domain)) return domain;
  if (CROSS_DISCIPLINE_OPEN_TASKS.has(taskId)) {
    return "Cross-Discipline / Specifications & Controls";
  }
  if (domain === "Civil engineering" || domain === "Structural engineering") {
    return "Structural / Civil / Geotechnical";
  }
  if (domain === "Mechanical engineering") {
    return "Mechanical / Thermal / CFD";
  }
  if (domain === "Electrical engineering") {
    return "Electrical / Power / Solar";
  }
  return "Cross-Discipline / Specifications & Controls";
}

export function waveInfoForOpenTask(taskId, openWaveIndex = 0) {
  const known = OPEN_WAVE_ASSIGNMENTS.get(taskId);
  if (known) return known;
  const waveNumber = openWaveIndex < 3 ? 1 : openWaveIndex < 6 ? 2 : openWaveIndex < 9 ? 3 : 4;
  return {
    ringGroup: `wave_${waveNumber}`,
    ringLabel: `Wave ${waveNumber}`,
    waveNumber,
  };
}

export function cohortForTask(taskId) {
  if (LIVE_MCP_SET.has(taskId)) return "live-mcp";
  return "standalone";
}

export function cohortMeta(cohort) {
  if (cohort === "live-mcp") {
    return {
      cohort: "live-mcp",
      label: "MCP Room",
      shortLabel: "MCP Room",
      filterLabel: `MCP Room (${LIVE_MCP_OPEN_TASKS.length})`,
      title: "Official PLE dataset simulated app/MCP workspace (8 open tasks). Runs under the exact same harness, model, and effort as all 21 tasks.",
      tone: "purple",
    };
  }
  return {
    cohort: "standalone",
    label: "File Room",
    shortLabel: "File Room",
    filterLabel: `File Room (${STANDALONE_OPEN_TASKS.length})`,
    title: "Official PLE dataset static-file workspace (13 open tasks). Runs under the exact same harness, model, and effort as all 21 tasks.",
    tone: "stone",
  };
}

export function formatDenominator(scored, comparable, total) {
  return `${scored} / ${total} scored · ${comparable} / ${total} comparable`;
}

export function estimateOpusCostUsd({inputTokens, outputTokens, cachedInputTokens, calls = 1} = {}) {
  for (const value of [inputTokens, outputTokens, cachedInputTokens, calls]) {
    if (value != null && (!Number.isFinite(value) || value < 0)) {
      throw new RangeError("Cost telemetry must contain finite, non-negative counts");
    }
  }
  if (cachedInputTokens != null && (inputTokens == null || cachedInputTokens > inputTokens)) {
    throw new RangeError("Cached input tokens exceed recorded input tokens");
  }
  if (inputTokens == null && outputTokens == null) return null;
  const turns = calls ?? 1;
  if ((inputTokens ?? 0) === 0 && (outputTokens ?? 0) === 0) {
    return calls === 0 && inputTokens === 0 && outputTokens === 0 ? 0 : null;
  }
  const freshShare = turns <= 1 ? 1 : Math.min(1, 1 / turns + 0.15 * (1 - 1 / turns));
  const inputCost = cachedInputTokens == null
    ? (inputTokens ?? 0) * (freshShare * 5.5 + (1 - freshShare) * 0.5)
    : (inputTokens - cachedInputTokens) * 5 + cachedInputTokens * 0.5;
  const cost = (inputCost +
    (outputTokens ?? 0) * 25) / 1e6;
  return Math.round(cost * 100) / 100;
}

export function formatUsdCost(cost) {
  return cost == null ? "—" : `$${cost.toFixed(2)}`;
}

function sumEstimatedCosts(costs) {
  const measured = costs.filter(cost => cost !== null);
  if (!measured.length || (measured.every(cost => cost === 0) && measured.length < costs.length)) return null;
  return Math.round(measured.reduce((sum, cost) => sum + cost, 0) * 100) / 100;
}

export function formatBenchmarkScore(value, digits = 1) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "N/E";
  if (value === 0) return "0.00%";
  return `${(value * 100).toFixed(digits)}%`;
}

export function formatRepairDelta(value, digits = 1) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "N/E";
  const pp = value * 100;
  if (Math.abs(pp) < 0.005) return `${(0).toFixed(digits)} pp`;
  return `${pp > 0 ? "+" : ""}${pp.toFixed(digits)} pp`;
}

export function cellStateMeta(state) {
  switch (state) {
    case "measured_zero":
      return {
        state: "measured_zero",
        label: "0.00% (Measured Zero)",
        shortLabel: "Measured Zero",
        description: "Verifier executed and scored 0.00%—never conflated with an unrun cell.",
        tone: "red",
      };
    case "reused_a":
      return {
        state: "reused_a",
        label: "No-op / Rollback (reuses A)",
        shortLabel: "Reuses A",
        description: "Post-repair deliverable digests match Snapshot A (clean no-op or rollback); reuses A rather than a second independent grade.",
        tone: "blue",
      };
    case "sealed_holdout":
      return {
        state: "sealed_holdout",
        label: "Sealed Holdout (8 blind, aggregate-only)",
        shortLabel: "Sealed Holdout",
        description: "8 blind holdouts · Aggregate-only at Stage-2 Tournament · Zero task-level scores.",
        tone: "purple",
      };
    case "unmeasured_hold":
      return {
        state: "unmeasured_hold",
        label: "Unmeasured / Hold",
        shortLabel: "Unmeasured / Hold",
        description: "Pending evaluation or held at preflight/authority gate—never shown as 0.00%.",
        tone: "stone",
      };
    default:
      return {
        state: "measured_score",
        label: "Measured Score",
        shortLabel: "Measured",
        description: "Independently graded release-approved evaluation score.",
        tone: "green",
      };
  }
}

export function classifyBenchmarkCell({
  ring = "anchor",
  isSealedHoldout = false,
  checkpoint = "AB",
  score = null,
  repairOutcome = "pending",
  snapshotADigest = null,
  finalABDigest = null,
} = {}) {
  if (isSealedHoldout || ring === "sealedHoldout") {
    return {
      ...cellStateMeta("sealed_holdout"),
      displayValue: "Aggregate-only",
      reusesSnapshotA: false,
    };
  }
  if (
    score === null ||
    score === undefined ||
    !Number.isFinite(score) ||
    repairOutcome === "pending" ||
    repairOutcome === "hold"
  ) {
    const base = cellStateMeta("unmeasured_hold");
    return {
      ...base,
      shortLabel: repairOutcome === "hold" ? "Authority / Gate Hold" : "Unmeasured / Hold",
      displayValue: repairOutcome === "hold" ? "Hold" : "Unmeasured",
      tone: repairOutcome === "hold" ? "purple" : "stone",
      reusesSnapshotA: false,
    };
  }

  const hasBothDigests =
    typeof snapshotADigest === "string" &&
    snapshotADigest.length > 0 &&
    typeof finalABDigest === "string" &&
    finalABDigest.length > 0;
  const digestsMatch = hasBothDigests
    ? snapshotADigest === finalABDigest
    : REUSED_A_OUTCOMES.has(repairOutcome);

  if (checkpoint === "AB" && REUSED_A_OUTCOMES.has(repairOutcome) && digestsMatch) {
    const base = cellStateMeta("reused_a");
    return {
      ...base,
      shortLabel: repairOutcome === "rolled_back_to_A" ? "Rollback · reuses A" : "No-op · reuses A",
      displayValue: formatBenchmarkScore(score),
      tone: repairOutcome === "rolled_back_to_A" ? "amber" : "blue",
      reusesSnapshotA: true,
    };
  }

  if (score === 0) {
    return {
      ...cellStateMeta("measured_zero"),
      displayValue: "0.00%",
      reusesSnapshotA: false,
    };
  }

  return {
    ...cellStateMeta("measured_score"),
    shortLabel: checkpoint === "AB" ? "Verified [A+B]" : "Measured [A]",
    displayValue: formatBenchmarkScore(score),
    reusesSnapshotA: false,
  };
}

export function repairOutcomeMeta(outcome) {
  switch (outcome) {
    case "repaired_verified":
      return {label: "Repaired · Verified", shortLabel: "Repaired", tone: "green"};
    case "clean_verified":
      return {label: "No-op · Clean (reuses A)", shortLabel: "Clean (reuses A)", tone: "blue"};
    case "unchanged_clean":
      return {label: "Unchanged · Clean", shortLabel: "Unchanged", tone: "blue"};
    case "rolled_back_to_A":
      return {label: "Rolled Back to A", shortLabel: "Rolled Back to A", tone: "amber"};
    case "hold":
      return {label: "Authority / Gate Hold", shortLabel: "Hold", tone: "purple"};
    default:
      return {label: "Pending Gate", shortLabel: "Pending", tone: "stone"};
  }
}

export function compactionBadgeMeta(compactions, violation = false) {
  if (violation || (compactions !== null && compactions !== undefined && compactions > 0)) {
    return {
      status: "violation",
      label: `FAIL · ${compactions ?? ">0"} compaction${compactions === 1 ? "" : "s"}`,
      bannerLabel: "Zero-Compaction Violation",
      tone: "red",
    };
  }
  if (compactions === 0) {
    return {
      status: "verified",
      label: "0 · Verified",
      bannerLabel: "Compactions = 0 Verified",
      tone: "green",
    };
  }
  return {
    status: "standby",
    label: "N/E",
    bannerLabel: "Compactions = 0 Guard Armed",
    tone: "stone",
  };
}

export function computeOpen21Benchmarks(book, {arm = "candidate"} = {}) {
  const rings = book?.rings ?? {anchor: [], openWave: [], sealedHoldout: []};
  const sealedSet = new Set(rings.sealedHoldout ?? []);
  const taskMap = new Map((book?.tasks ?? []).map(task => [task.id, task]));

  const openDescriptors = [
    ...(rings.anchor ?? [])
      .filter(id => !sealedSet.has(id))
      .map((id, idx) => ({
        id,
        order: idx,
        ring: "anchor",
        ringGroup: "anchor",
        ringLabel: "Anchor",
        waveNumber: null,
      })),
    ...(rings.openWave ?? [])
      .filter(id => !sealedSet.has(id))
      .map((id, idx) => {
        const wave = waveInfoForOpenTask(id, idx);
        return {
          id,
          order: (rings.anchor?.length ?? 0) + idx,
          ring: "openWave",
          ringGroup: wave.ringGroup,
          ringLabel: wave.ringLabel,
          waveNumber: wave.waveNumber,
        };
      }),
  ];

  const sortedRuns = [...(book?.activity ?? [])].sort(
    (a, b) => String(b.at ?? "").localeCompare(String(a.at ?? "")) || String(a.id ?? "").localeCompare(String(b.id ?? "")),
  );

  // Latest run per open task containing abBenchmarks for the requested arm.
  const latestByTask = new Map();
  let latestTelemetryRun = null;

  for (const run of sortedRuns) {
    if (!run || typeof run !== "object") continue;
    if (!latestTelemetryRun && (run.stageTelemetry || (Array.isArray(run.abBenchmarks) && run.abBenchmarks.length > 0))) {
      latestTelemetryRun = run;
    }
    if (!Array.isArray(run.abBenchmarks) || run.kind === "arena") continue;
    const grouped = new Map();
    for (const entry of run.abBenchmarks) {
      if (!entry || entry.arm !== arm || !entry.task || sealedSet.has(entry.task)) continue;
      if (!grouped.has(entry.task)) grouped.set(entry.task, []);
      grouped.get(entry.task).push(entry);
    }
    for (const [taskId, entries] of grouped.entries()) {
      if (!latestByTask.has(taskId)) {
        latestByTask.set(taskId, {run, entries});
      }
    }
  }

  const rows = openDescriptors.map(desc => {
    const taskMeta = taskMap.get(desc.id);
    const domain = taskMeta?.domain ?? "Cross-Discipline / Specifications & Controls";
    const discipline = disciplineForTask(desc.id, domain);
    const cohort = cohortForTask(desc.id);
    const cohortBadge = cohortMeta(cohort);
    const match = latestByTask.get(desc.id);

    let snapshotAScore = null;
    let finalABScore = null;
    let repairDelta = null;
    let compactions = null;
    let compactionViolation = false;
    let repairOutcome = "pending";
    let runState = null;
    let stageTelemetry = null;
    let snapshotADigest = null;
    let finalABDigest = null;
    let estCostUsd = null;

    if (match) {
      const {run, entries} = match;
      estCostUsd = sumEstimatedCosts(entries.map(estimateOpusCostUsd));
      runState = run.state;
      const runApproved = run.state === "completed";

      const compValues = entries
        .map(e => (Number.isInteger(e.compactions) && e.compactions >= 0 ? e.compactions : null))
        .filter(v => v !== null);
      if (compValues.length > 0) {
        compactions = compValues.reduce((sum, v) => sum + v, 0);
      }
      compactionViolation = entries.some(
        e =>
          Boolean(e.compactionViolation) ||
          (Number.isInteger(e.compactions) && e.compactions > 0) ||
          Boolean(e.stageTelemetry?.compactionViolation) ||
          (Number.isInteger(e.stageTelemetry?.compactions) && e.stageTelemetry.compactions > 0),
      );
      stageTelemetry = entries.find(e => e.stageTelemetry)?.stageTelemetry ?? null;

      if (entries.length === 1) {
        snapshotADigest = typeof entries[0].snapshotADigest === "string" ? entries[0].snapshotADigest : null;
        finalABDigest = typeof entries[0].finalABDigest === "string" ? entries[0].finalABDigest : null;
      } else if (
        entries.length > 1 &&
        entries.every(e => typeof e.snapshotADigest === "string" && typeof e.finalABDigest === "string")
      ) {
        snapshotADigest = entries.map(e => e.snapshotADigest).join("|");
        finalABDigest = entries.map(e => e.finalABDigest).join("|");
      }

      const allCompletedAndABScored =
        runApproved &&
        entries.length > 0 &&
        entries.every(
          e =>
            e.state === "completed" &&
            SCORE_BEARING_OUTCOMES.has(e.repairOutcome) &&
            typeof e.finalABScore === "number" &&
            Number.isFinite(e.finalABScore),
        );

      if (allCompletedAndABScored) {
        snapshotAScore = entries.every(e => typeof e.snapshotAScore === "number" && Number.isFinite(e.snapshotAScore))
          ? meanOf(entries.map(e => e.snapshotAScore)) : null;
        finalABScore = meanOf(entries.map(e => e.finalABScore));
        repairDelta = snapshotAScore === null || entries.some(e => e.comparable === false)
          ? null : round6(finalABScore - snapshotAScore);
        if (entries.some(e => e.repairOutcome === "rolled_back_to_A")) {
          repairOutcome = "rolled_back_to_A";
        } else if (entries.some(e => e.repairOutcome === "repaired_verified")) {
          repairOutcome = "repaired_verified";
        } else if (entries.every(e => e.repairOutcome === "clean_verified")) {
          repairOutcome = "clean_verified";
        } else {
          repairOutcome = "unchanged_clean";
        }
      } else if (entries.some(e => e.repairOutcome === "hold")) {
        repairOutcome = "hold";
      } else {
        repairOutcome = "pending";
      }
    }

    const compactionMeta = compactionBadgeMeta(compactions, compactionViolation);
    const outcomeMeta = repairOutcomeMeta(repairOutcome);
    const cellStateA = classifyBenchmarkCell({
      ring: desc.ring,
      checkpoint: "A",
      score: snapshotAScore,
      repairOutcome,
      snapshotADigest,
      finalABDigest,
    });
    const cellStateAB = classifyBenchmarkCell({
      ring: desc.ring,
      checkpoint: "AB",
      score: finalABScore,
      repairOutcome,
      snapshotADigest,
      finalABDigest,
    });

    return {
      ...runProvenance(match?.run ?? CURRENT_PROVENANCE),
      runId: match?.run.id ?? null,
      id: desc.id,
      order: desc.order,
      ring: desc.ring,
      ringGroup: desc.ringGroup,
      ringLabel: desc.ringLabel,
      waveNumber: desc.waveNumber,
      cohort,
      cohortBadge,
      domain,
      discipline,
      paperDiscipline: Object.keys(PAPER_DISCIPLINE_WEIGHTS).find(name => domain === `${name} engineering`) ?? null,
      runState,
      snapshotAScore,
      finalABScore,
      repairDelta,
      snapshotADigest,
      finalABDigest,
      cellState: cellStateAB.state,
      cellStateA,
      cellStateAB,
      compactions,
      compactionViolation,
      compactionBadge: compactionMeta,
      repairOutcome,
      outcomeBadge: outcomeMeta,
      stageTelemetry,
      estCostUsd,
      wallSeconds: match ? completeSum(match.entries.map(entry => entry.wallSeconds)) : null,
      inputTokens: match ? completeSum(match.entries.map(entry => entry.inputTokens)) : null,
      outputTokens: match ? completeSum(match.entries.map(entry => entry.outputTokens)) : null,
      cachedInputTokens: match ? completeSum(match.entries.map(entry => entry.cachedInputTokens)) : null,
    };
  });

  // Aggregate Stage 0-5 Pipeline Telemetry
  const stagePipeline = buildStagePipeline(rows, latestTelemetryRun);

  const scoredRows = rows.filter(r => r.finalABScore !== null);
  const comparableRows = rows.filter(
    r => r.snapshotAScore !== null && r.finalABScore !== null && r.repairDelta !== null,
  );
  const measuredCompactionRows = rows.filter(r => r.compactions !== null);
  const violationRows = rows.filter(r => r.compactionViolation);
  const zeroCompactionRows = rows.filter(r => r.compactions === 0 && !r.compactionViolation);

  const rowCompactionSum = measuredCompactionRows.length
    ? measuredCompactionRows.reduce((sum, r) => sum + r.compactions, 0)
    : null;
  const totalCompactions =
    rowCompactionSum !== null && stagePipeline.compactions !== null
      ? Math.max(rowCompactionSum, stagePipeline.compactions)
      : rowCompactionSum ?? stagePipeline.compactions;

  const zeroCompactionViolation = Boolean(
    violationRows.length > 0 ||
      stagePipeline.compactionViolation ||
      (totalCompactions !== null && totalCompactions > 0),
  );
  const zeroCompactionStatus = zeroCompactionViolation
    ? "violation"
    : measuredCompactionRows.length > 0 || stagePipeline.compactions === 0
      ? "verified"
      : "standby";

  const outcomes = {
    repaired: rows.filter(r => r.repairOutcome === "repaired_verified").length,
    unchanged: rows.filter(r => r.repairOutcome === "unchanged_clean" || r.repairOutcome === "clean_verified").length,
    rolledBackToA: rows.filter(r => r.repairOutcome === "rolled_back_to_A").length,
    hold: rows.filter(r => r.repairOutcome === "hold").length,
    pendingOnly: rows.filter(r => r.repairOutcome === "pending").length,
    pending: rows.filter(r => r.repairOutcome === "pending" || r.repairOutcome === "hold").length,
  };

  const cellStates = {
    measuredZero: rows.filter(r => r.cellStateAB.state === "measured_zero" || r.cellStateA.state === "measured_zero").length,
    reusedA: rows.filter(r => r.cellStateAB.state === "reused_a").length,
    unmeasuredHold: rows.filter(r => r.cellStateAB.state === "unmeasured_hold").length,
    measuredScore: rows.filter(r => r.cellStateAB.state === "measured_score").length,
    sealedHoldout: sealedSet.size,
  };

  const cohorts = BENCHMARK_COHORTS.map(cohort => {
    const meta = cohortMeta(cohort);
    const subset = rows.filter(r => r.cohort === cohort);
    const scoredSubset = subset.filter(r => r.finalABScore !== null);
    const comparableSubset = subset.filter(
      r => r.snapshotAScore !== null && r.finalABScore !== null && r.repairDelta !== null,
    );
    return {
      cohort,
      label: meta.label,
      shortLabel: meta.shortLabel,
      filterLabel: meta.filterLabel,
      tone: meta.tone,
      totalTasks: subset.length,
      anchorTasks: subset.filter(r => r.ring === "anchor").length,
      waveTasks: subset.filter(r => r.ring === "openWave").length,
      scoredTasks: scoredSubset.length,
      comparableTasks: comparableSubset.length,
      denominatorLabel: formatDenominator(scoredSubset.length, comparableSubset.length, subset.length),
      beforeRepairMean: meanOf(comparableSubset.map(r => r.snapshotAScore)),
      beforeRepairMedian: medianOf(comparableSubset.map(r => r.snapshotAScore)),
      afterRepairMean: meanOf(scoredSubset.map(r => r.finalABScore)),
      afterRepairMedian: medianOf(scoredSubset.map(r => r.finalABScore)),
      netRepairDeltaMean: meanOf(comparableSubset.map(r => r.repairDelta)),
      netRepairDeltaMedian: medianOf(comparableSubset.map(r => r.repairDelta)),
      compactionViolations: subset.filter(r => r.compactionViolation).length,
      reusedACount: subset.filter(r => r.cellStateAB.state === "reused_a").length,
      measuredZeroCount: subset.filter(r => r.cellStateAB.state === "measured_zero" || r.cellStateA.state === "measured_zero").length,
      unmeasuredHoldCount: subset.filter(r => r.cellStateAB.state === "unmeasured_hold").length,
      outcomes: {
        repaired: subset.filter(r => r.repairOutcome === "repaired_verified").length,
        unchanged: subset.filter(r => r.repairOutcome === "unchanged_clean" || r.repairOutcome === "clean_verified").length,
        rolledBackToA: subset.filter(r => r.repairOutcome === "rolled_back_to_A").length,
        pending: subset.filter(r => r.repairOutcome === "pending" || r.repairOutcome === "hold").length,
      },
    };
  });

  const standaloneCohort = cohorts.find(c => c.cohort === "standalone");
  const liveMcpCohort = cohorts.find(c => c.cohort === "live-mcp");
  const inputTokens = completeSum(rows.map(row => row.inputTokens));
  const cachedInputTokens = completeSum(rows.map(row => row.cachedInputTokens));
  const singleRun = latestTelemetryRun && rows.every(row => row.runId === latestTelemetryRun.id);
  const repairedRows = rows.filter(row => row.repairOutcome === "repaired_verified");
  const repairedPairs = repairedRows.filter(row => row.repairDelta !== null);
  const paperDisciplines = Object.entries(PAPER_DISCIPLINE_WEIGHTS).map(([discipline, weight]) => {
    const subset = rows.filter(row => row.paperDiscipline === discipline);
    const scored = subset.filter(row => row.finalABScore !== null);
    const comparable = subset.filter(row => row.repairDelta !== null);
    return {
      discipline, weight, totalTasks: subset.length, scoredTasks: scored.length, comparableTasks: comparable.length,
      beforeRepairMean: meanOf(comparable.map(row => row.snapshotAScore)),
      afterRepairMean: meanOf(scored.map(row => row.finalABScore)),
    };
  });
  const weightedMean = field => paperDisciplines.every(group => group[field] !== null)
    ? round6(paperDisciplines.reduce((sum, group) => sum + group[field] * group.weight, 0) / 56) : null;

  const summary = {
    openTaskCount: rows.length,
    anchorCount: rows.filter(r => r.ring === "anchor").length,
    openWaveCount: rows.filter(r => r.ring === "openWave").length,
    sealedHoldoutCount: sealedSet.size,
    standaloneCount: standaloneCohort?.totalTasks ?? 0,
    liveMcpCount: liveMcpCohort?.totalTasks ?? 0,
    scoredCount: scoredRows.length,
    comparableCount: comparableRows.length,
    standaloneScoredCount: standaloneCohort?.scoredTasks ?? 0,
    standaloneComparableCount: standaloneCohort?.comparableTasks ?? 0,
    liveMcpScoredCount: liveMcpCohort?.scoredTasks ?? 0,
    liveMcpComparableCount: liveMcpCohort?.comparableTasks ?? 0,
    independentSecondGradeCount: scoredRows.filter(r => !r.cellStateAB.reusesSnapshotA).length,
    denominatorLabel: formatDenominator(scoredRows.length, comparableRows.length, rows.length),
    pendingGate: scoredRows.length === 0,
    gateStatusLabel:
      scoredRows.length === 0
        ? "Pending Pre-Spend Gate"
        : scoredRows.length === rows.length
          ? "Open-21 Release-Approved"
          : `Partial Open Projection (${scoredRows.length}/${rows.length})`,
    beforeRepairMean: meanOf(comparableRows.map(r => r.snapshotAScore)),
    beforeRepairMedian: medianOf(comparableRows.map(r => r.snapshotAScore)),
    afterRepairMean: meanOf(scoredRows.map(r => r.finalABScore)),
    afterRepairMedian: medianOf(scoredRows.map(r => r.finalABScore)),
    beforeRepairSd: populationSd(comparableRows.map(row => row.snapshotAScore)),
    afterRepairSd: populationSd(scoredRows.map(row => row.finalABScore)),
    afterRepairQ1: quantileOf(scoredRows.map(row => row.finalABScore), 0.25),
    afterRepairQ3: quantileOf(scoredRows.map(row => row.finalABScore), 0.75),
    stage2BeforeMean: weightedMean("beforeRepairMean"),
    stage2AfterMean: weightedMean("afterRepairMean"),
    wallSeconds: singleRun ? latestTelemetryRun.wallSeconds ?? null : null,
    workerWallSeconds: singleRun
      ? latestTelemetryRun.workerWallSeconds ?? completeSum(rows.map(row => row.wallSeconds)) : null,
    inputTokens,
    cachedInputTokens,
    promptCacheHitRate: inputTokens > 0 && cachedInputTokens !== null ? cachedInputTokens / inputTokens : null,
    averageCostPerTask: rows.every(row => row.estCostUsd !== null) && rows.length
      ? sumEstimatedCosts(rows.map(row => row.estCostUsd)) / rows.length : null,
    appliedRepairCount: repairedRows.length,
    appliedRepairComparableCount: repairedPairs.length,
    appliedRepairDeltaMean: meanOf(repairedPairs.map(row => row.repairDelta)),
    netRepairDeltaMean: meanOf(comparableRows.map(r => r.repairDelta)),
    netRepairDeltaMedian: medianOf(comparableRows.map(r => r.repairDelta)),
    netRepairPointGain: comparableRows.length
      ? round6(comparableRows.reduce((sum, r) => sum + r.repairDelta, 0))
      : null,
    measuredCompactionTasks: measuredCompactionRows.length,
    zeroCompactionTasks: zeroCompactionRows.length,
    compactionViolationTasks: violationRows.length,
    totalCompactions,
    estCostUsd: sumEstimatedCosts(rows.map(row => row.estCostUsd)),
    costMeasuredTasks: rows.filter(row => row.estCostUsd !== null).length,
    zeroCompactionViolation,
    zeroCompactionStatus,
    zeroCompactionBadge: compactionBadgeMeta(totalCompactions, zeroCompactionViolation),
    outcomes,
    cellStates,
  };

  const disciplines = BENCHMARK_DISCIPLINES.map(discipline => {
    const subset = rows.filter(r => r.discipline === discipline);
    const scoredSubset = subset.filter(r => r.finalABScore !== null);
    const comparableSubset = subset.filter(
      r => r.snapshotAScore !== null && r.finalABScore !== null && r.repairDelta !== null,
    );
    return {
      discipline,
      totalTasks: subset.length,
      anchorTasks: subset.filter(r => r.ring === "anchor").length,
      waveTasks: subset.filter(r => r.ring === "openWave").length,
      standaloneTasks: subset.filter(r => r.cohort === "standalone").length,
      liveMcpTasks: subset.filter(r => r.cohort === "live-mcp").length,
      scoredTasks: scoredSubset.length,
      comparableTasks: comparableSubset.length,
      denominatorLabel: formatDenominator(scoredSubset.length, comparableSubset.length, subset.length),
      beforeRepairMean: meanOf(comparableSubset.map(r => r.snapshotAScore)),
      afterRepairMean: meanOf(scoredSubset.map(r => r.finalABScore)),
      netRepairDeltaMean: meanOf(comparableSubset.map(r => r.repairDelta)),
      compactionViolations: subset.filter(r => r.compactionViolation).length,
      outcomes: {
        repaired: subset.filter(r => r.repairOutcome === "repaired_verified").length,
        unchanged: subset.filter(r => r.repairOutcome === "unchanged_clean" || r.repairOutcome === "clean_verified").length,
        rolledBackToA: subset.filter(r => r.repairOutcome === "rolled_back_to_A").length,
        pending: subset.filter(r => r.repairOutcome === "pending" || r.repairOutcome === "hold").length,
      },
    };
  });

  const openIdSet = new Set(rows.map(r => r.id));
  const takeaways = INTERVIEW_TAKEAWAY_THEMES.map(theme => ({
    ...theme,
    openTasks: theme.openTasks.filter(id => openIdSet.has(id) && !sealedSet.has(id)),
  }));

  return {
    ...runProvenance(latestTelemetryRun ?? CURRENT_PROVENANCE),
    arm,
    summary,
    cohorts,
    disciplines,
    paperDisciplines,
    rows,
    stagePipeline,
    sealedHoldout: {
      state: "sealed_holdout",
      count: sealedSet.size,
      label: "Sealed Holdout (8 blind, aggregate-only)",
      detail: `${sealedSet.size} blind holdouts · Aggregate-only at Stage-2 Tournament · Zero task-level scores`,
    },
    takeaways,
  };
}

function buildStagePipeline(rows, latestRun) {
  const runTelemetry = latestRun?.stageTelemetry ?? null;
  const runApproved = latestRun?.state === "completed";
  const rowTelemetries = rows.map(r => r.stageTelemetry).filter(Boolean);

  const stages = HARNESS_STAGES.map(spec => {
    const runStep = runTelemetry?.stages?.find(s => s.stage === spec.stage) ?? null;
    const stepItems = rowTelemetries
      .map(st => st.stages?.find(s => s.stage === spec.stage))
      .filter(Boolean);

    const completedCount = stepItems.filter(s => s.state === "completed").length;
    const runningCount = stepItems.filter(s => s.state === "running").length;
    const skippedCount = stepItems.filter(s => s.state === "skipped").length;
    const rolledBackCount = stepItems.filter(s => s.state === "rolled_back").length;
    const failedCount = stepItems.filter(s => s.state === "failed").length;

    let state = runStep?.state ?? "pending";
    if (!runStep && stepItems.length > 0) {
      if (failedCount > 0) state = "failed";
      else if (runningCount > 0) state = "running";
      else if (rolledBackCount > 0) state = "rolled_back";
      else if (completedCount + skippedCount === stepItems.length) {
        state = completedCount > 0 ? "completed" : "skipped";
      }
    }
    if (!runApproved && state === "rolled_back") {
      state = "pending";
    }

    const compVals = [
      ...(runStep?.compactions !== null && runStep?.compactions !== undefined ? [runStep.compactions] : []),
      ...stepItems.map(s => s.compactions).filter(v => v !== null && v !== undefined),
    ];
    const compactions = compVals.length ? Math.max(...compVals) : null;
    const seconds = runApproved ? (runStep?.seconds ?? null) : null;

    return {
      stage: spec.stage,
      name: spec.name,
      label: spec.label,
      detail: spec.detail,
      state,
      seconds,
      compactions,
      compactionViolation: compactions !== null && compactions > 0,
      completedCount,
      runningCount,
      skippedCount,
      rolledBackCount,
      failedCount,
    };
  });

  const stageCompVals = stages.map(s => s.compactions).filter(v => v !== null);
  const stageSum = stageCompVals.length ? stageCompVals.reduce((a, b) => a + b, 0) : null;
  const runComp = runTelemetry?.compactions ?? null;
  const compactions =
    runComp !== null && stageSum !== null ? Math.max(runComp, stageSum) : runComp ?? stageSum;
  const compactionViolation = Boolean(
    runTelemetry?.compactionViolation ||
      (compactions !== null && compactions > 0) ||
      stages.some(s => s.compactionViolation) ||
      rows.some(r => r.compactionViolation),
  );

  const anyRolledBack =
    runApproved &&
    (rows.some(r => r.repairOutcome === "rolled_back_to_A") ||
      runTelemetry?.atomicRollback === "rolled_back_to_A");
  const anyCleanLocked =
    runApproved &&
    !anyRolledBack &&
    (rows.some(r => SCORE_BEARING_OUTCOMES.has(r.repairOutcome)) ||
      runTelemetry?.atomicRollback === "clean_locked");

  const atomicRollback = anyRolledBack
    ? "rolled_back_to_A"
    : anyCleanLocked
      ? "clean_locked"
      : "standby";

  const hasAnyActive = Boolean(
    latestRun &&
      (runTelemetry || rows.some(r => r.runState !== null)),
  );
  const state = !hasAnyActive
    ? "pending_gate"
    : latestRun?.state === "running"
      ? "running"
      : anyRolledBack
        ? "rolled_back"
        : latestRun?.state === "completed"
          ? "completed"
          : "pending_gate";

  return {
    state,
    currentStage: runTelemetry?.currentStage ?? null,
    compactions,
    compactionViolation,
    zeroCompactionStatus: compactionViolation
      ? "violation"
      : compactions === 0
        ? "verified"
        : "standby",
    atomicRollback,
    stages,
  };
}

export const OBSERVATION_FORBIDDEN_RE = new RegExp(
  "(?:[a-z]:[\\\\/](?:Users|Windows)[\\\\/]|\\/(?:home|mnt|Users|tmp|filesystem|workspace)\\/)[^\"' ]+|\\b(?:\\d{1,3}\\.){3}\\d{1,3}\\b|-----BEGIN [A-Z ]*PRIVATE KEY-----|\\b(?:gh[pousr]_[a-z0-9]{20,}|github_pat_[a-z0-9_]{20,}|xox[baprs]-[a-z0-9-]{20,})|(?:test-stdout|reward)[.]txt|stage_b_sealed_holdout|\\b(?:password|passwd|secret|token|api[_-]?key|authorization)\\s*[:=]|\\bBearer\\s+\\S+",
  "i",
);

export const POST_GRADE_INTERVIEW_RE = /\b(?:post[-_ ]?grad\w*|(?:final|graded|actual|benchmark)[ _-]?scores?|score[_ ]?(?:a|ab)|reward|verdict|brier[_ ]?loss)\b|\b(?:score[sd]?|grading result)\s*(?:[:=]|\d)/i;

const publicBenchmarkText = (value, limit, sealedIds) => typeof value === "string" &&
  value.length > 0 && value.length <= limit && value.trim() === value &&
  !/[|{}]/.test(value) && !OBSERVATION_FORBIDDEN_RE.test(value) &&
  !sealedIds.some(id => [id, id.replaceAll("-", " ")].some(alias => value.toLowerCase().includes(alias.toLowerCase())));

export function validateBlindInterview(interview, sealedIds) {
  const required = ["confidence", "hardestJudgment", "conflicts", "weakPoints"];
  if (!interview || typeof interview !== "object" || Array.isArray(interview) ||
      required.some(key => !Object.hasOwn(interview, key)) ||
      Object.keys(interview).some(key => ![...required, "failureReason"].includes(key))) {
    throw new Error("Score-blind interview: unexpected fields");
  }
  const safe = (value, limit) => publicBenchmarkText(value, limit, sealedIds) && !POST_GRADE_INTERVIEW_RE.test(value);
  if (!(interview.confidence === null || typeof interview.confidence === "number" &&
        Number.isFinite(interview.confidence) && interview.confidence >= 0 && interview.confidence <= 1) ||
      !safe(interview.hardestJudgment, 220) ||
      ["conflicts", "weakPoints"].some(key => !Array.isArray(interview[key]) || interview[key].length > 2 ||
        !interview[key].every(value => safe(value, 160))) ||
      Object.hasOwn(interview, "failureReason") && !safe(interview.failureReason, 160)) {
    throw new Error("Score-blind interview: unsafe text or invalid confidence/signals");
  }
  return interview;
}

export function validateTakeawayRuns(report, sealedIds) {
  const fail = () => { throw new Error("Benchmark observations: invalid per-run executive takeaways"); };
  if (!report || Object.keys(report).sort().join() !== "runs,schema" ||
      report.schema !== "PLE_BENCHMARK_TAKEAWAYS_V2" || !report.runs ||
      typeof report.runs !== "object" || Array.isArray(report.runs) || Object.keys(report.runs).length > 100) fail();
  for (const [id, run] of Object.entries(report.runs)) {
    if (!run || Object.keys(run).sort().join() !== "recipe,run_id,takeaways" || run.run_id !== id ||
        !publicBenchmarkText(id, 240, sealedIds) || !publicBenchmarkText(run.recipe, 240, sealedIds) ||
        !Array.isArray(run.takeaways) || run.takeaways.length < 4 || run.takeaways.length > 5) fail();
    for (const item of run.takeaways) {
      if (!item || Object.keys(item).sort().join() !== "summary,tag,title" ||
          !["Win", "Root Cause", "Fix Shipped", "Architecture"].includes(item.tag) ||
          !publicBenchmarkText(item.title, 90, sealedIds) || !publicBenchmarkText(item.summary, 240, sealedIds)) fail();
    }
  }
  return report;
}

export function benchmarkTakeaways(book, runId) {
  const report = book.benchmarkObservations;
  return report?.schema === "PLE_BENCHMARK_TAKEAWAYS_V2" ? report.runs[runId]?.takeaways ?? [] : [];
}

export function validateCommandGraph(graph, sealedIds = []) {
  const record = value => value !== null && typeof value === "object" && !Array.isArray(value);
  const safe = (value, depth = 0) => {
    if (depth > 8) return false;
    if (typeof value === "string") return value.length <= 2000 &&
      !OBSERVATION_FORBIDDEN_RE.test(value) &&
      !sealedIds.some(id => value.toLowerCase().includes(id.toLowerCase()));
    if (typeof value === "number") return Number.isFinite(value);
    if (value === null || typeof value === "boolean") return true;
    if (Array.isArray(value)) return value.length <= 1000 && value.every(item => safe(item, depth + 1));
    return record(value) && Object.entries(value).every(([key, item]) =>
      safe(key, depth + 1) && safe(item, depth + 1));
  };
  if (!record(graph) || !safe(graph) || graph.schema !== "PLE_COMMAND_GRAPH_V1" ||
      typeof graph.updated_at_utc !== "string" || Number.isNaN(Date.parse(graph.updated_at_utc)) ||
      !Array.isArray(graph.nodes) || !Array.isArray(graph.edges) || !Array.isArray(graph.collisions) ||
      graph.nodes.length > 300 || graph.edges.length > 1000) return null;
  const ids = new Set();
  const textFields = ["label", "lane", "topic", "repo_scope", "status", "state", "session_id", "commit",
    "run_id", "started_at", "finished_at", "flock", "machine", "service_status", "role", "reports_to",
    "area", "current_action", "commit_sha"];
  const numericFields = ["heartbeat_age_sec", "runtime_sec", "active_lanes", "completed_lanes",
    "effective_llm_limit", "slot_429_signals", "epoch"];
  for (const node of graph.nodes) {
    if (!record(node) || typeof node.id !== "string" || !node.id.trim() || ids.has(node.id) ||
        !["strategy", "collaborator", "coordinator", "session", "worker", "benchmark"].includes(node.kind) ||
        Object.keys(node).some(key => !["id", "kind", "depends_on", "exit_code", "recent_steps", ...textFields, ...numericFields].includes(key))) return null;
    ids.add(node.id);
    if (textFields.some(key => node[key] != null && typeof node[key] !== "string")) return null;
    if (node.commit_sha != null && node.commit_sha !== "" && !/^[a-f0-9]{7,40}$/i.test(node.commit_sha)) return null;
    if (node.recent_steps !== undefined && (!Array.isArray(node.recent_steps) ||
        node.recent_steps.length > 5 || !node.recent_steps.every(step => typeof step === "string" && step.trim()))) return null;
    if (node.status !== undefined && node.state !== undefined && node.status !== node.state) return null;
    if (node.exit_code != null && !Number.isInteger(node.exit_code)) return null;
    if (node.depends_on !== undefined &&
        (!Array.isArray(node.depends_on) || !node.depends_on.every(id => typeof id === "string"))) return null;
    for (const field of numericFields) {
      if (node[field] !== undefined && node[field] !== null &&
          (typeof node[field] !== "number" || !Number.isFinite(node[field]) || node[field] < 0)) return null;
    }
  }
  if (!graph.edges.every(edge => record(edge) && ids.has(edge.source) && ids.has(edge.target) &&
      Object.keys(edge).every(key => ["source", "target", "kind", "label"].includes(key)) &&
      [edge.kind, edge.label].every(value => value === undefined || typeof value === "string"))) return null;
  if (!graph.collisions.every(row => record(row) && typeof row.repo_scope === "string" &&
      Array.isArray(row.lanes) && row.lanes.length >= 2 && row.lanes.every(lane => typeof lane === "string"))) return null;
  if (graph.source_errors !== undefined && (!Array.isArray(graph.source_errors) ||
      !graph.source_errors.every(error => typeof error === "string"))) return null;
  if (Object.keys(graph).some(key => !["schema", "nodes", "edges", "collisions", "updated_at_utc", "source_errors"].includes(key))) return null;
  return structuredClone(graph);
}

export function commandGraphHealth(graph) {
  const workers = graph.nodes.filter(node => node.kind === "worker");
  const state = node => node.status ?? node.state;
  const running = workers.filter(node => state(node) === "running");
  const byRepo = new Map();
  for (const worker of running) {
    if (!worker.repo_scope) continue;
    const lanes = byRepo.get(worker.repo_scope) ?? [];
    lanes.push(worker.lane ?? worker.id);
    byRepo.set(worker.repo_scope, lanes);
  }
  const collisions = new Map(graph.collisions.map(row => [row.repo_scope, row]));
  for (const [repo_scope, lanes] of byRepo) {
    if (lanes.length > 1) collisions.set(repo_scope, {repo_scope, lanes});
  }
  return {
    activeSessions: graph.nodes.filter(node => ["session", "coordinator"].includes(node.kind) &&
      ["active", "running", "blocked_steering"].includes(state(node))).length,
    runningWorkers: running.length,
    completedWorkers: workers.filter(node => ["completed", "exited", "done"].includes(state(node)) && node.exit_code === 0).length,
    blockedSteering: graph.nodes.filter(node => state(node) === "blocked_steering"),
    collisions: [...collisions.values()],
  };
}

export function liveStageMeta(stage, lane = {}) {
  const idx = Number.isInteger(stage) && stage >= 0 && stage <= 5 ? stage : 0;
  const meta = LIVE_RUNNER_STAGES[idx];
  if (lane.phase === "held" || lane.repair_outcome === "hold") {
    return {...meta, shortLabel: "Held", label: "Held", tone: "amber", pillClass: "stage-pill-held"};
  }
  if (lane.phase === "completed" ||
      (lane.score_ab != null && SCORE_BEARING_OUTCOMES.has(lane.repair_outcome))) {
    return {...meta, shortLabel: "Finished", label: "Finished", tone: "green", pillClass: "stage-pill-finished"};
  }
  if (lane.phase === "grading") {
    return {...meta, shortLabel: "Grading", label: "Grading", tone: "purple", pillClass: "stage-pill-grading"};
  }
  if (lane.phase === "queued" && lane.completed_calls === 0 && lane.total_wall_sec === 0) {
    return {...meta, shortLabel: "Queued", label: "Queued", tone: "stone", pillClass: "stage-pill-queued"};
  }
  return meta;
}

function nonNegNum(val, fallback = 0) {
  return typeof val === "number" && Number.isFinite(val) && val >= 0 ? val : fallback;
}

function nonNegInt(val, fallback = 0) {
  return Number.isInteger(val) && val >= 0 ? val : Math.max(0, Math.floor(nonNegNum(val, fallback)));
}

const HISTORY_STAGES = ["s1", "s2", "s3", "s5", "grade"];
const timestamp = value => typeof value === "string" && Number.isFinite(Date.parse(value)) ? value : null;
const optionalNumber = value => nonNegNum(value, null);
const HISTORY_STATES = ["unknown", "running", "completed", "skipped", "modified", "unchanged", "rolled_back"];

function decodeHistory(value, startedAt) {
  if (typeof value !== "string" || !/^t2:[A-Za-z0-9_-]{28}$/.test(value) || !startedAt) return null;
  const bytes = Uint8Array.from(atob(value.slice(3).replaceAll("-", "+").replaceAll("_", "/")), ch => ch.charCodeAt(0));
  let offset = 0;
  const read = width => {
    let result = 0;
    for (let i = 0; i < width; i++) result = result * 256 + bytes[offset++];
    return result === 2 ** (width * 8) - 1 ? null : result;
  };
  const date = seconds => seconds === null ? null : new Date(Date.parse(startedAt) + seconds * 1000).toISOString();
  const started = date(read(3)), finished = date(read(3));
  const durations = Object.fromEntries(["s1", "s3", "s5", "grade"].map(key => [key, read(2)]));
  durations.s2 = read(1);
  const cached = read(4), flags = read(1) ?? 0, findings = read(1);
  const activated = Object.fromEntries(HISTORY_STAGES.map((key, bit) => [key, Boolean(flags & (1 << bit))]));
  return {
    started_at_utc: started, finished_at_utc: finished, cached_input_tokens: cached,
    stage_durations_sec: durations, stages_activated: activated, s2_findings_count: findings,
    stage_states: {
      s1: activated.s1 ? "completed" : "unknown",
      s2: activated.s2 ? "completed" : "unknown",
      s3: flags & 32 ? "skipped" : activated.s3 ? "completed" : "unknown",
      s5: flags & 128 ? "rolled_back" : flags & 64 ? "modified" : finished && activated.s5 ? "unchanged" : "unknown",
      grade: activated.grade ? finished ? "completed" : "running" : "unknown",
    },
  };
}

export const LIVE_PIPELINE = [
  {id: "queued", label: "Queued"}, {id: "s1", label: "1 Solve [A]"},
  {id: "s2", label: "2 Check"}, {id: "s3", label: "3 Repair"},
  {id: "s5", label: "5 Review [A+B]"}, {id: "grade", label: "Grading"},
  {id: "finished", label: "Finished"}, {id: "held", label: "Held"},
];

export function liveLaneOccupancy(lane) {
  const label = liveStageMeta(lane.stage, lane).label;
  if (label === "Held") return "held";
  if (label === "Finished") return "finished";
  if (label === "Queued") return "queued";
  if (label === "Grading") return "grade";
  return ({0: "s1", 1: "s1", 2: "s2", 3: "s3", 4: "s5", 5: "s5"})[lane.stage];
}

export function liveLaneMatchesStage(lane, stage) {
  return !stage || liveLaneOccupancy(lane) === stage || lane.stages_activated?.[stage] === true;
}

export function orderLiveLanes(lanes, order = "latest") {
  if (order === "launch") return [...lanes];
  if (order === "runtime") return [...lanes].sort((a, b) => b.total_wall_sec - a.total_wall_sec);
  const rank = lane => ({finished: 1, held: 2, queued: 3})[liveLaneOccupancy(lane)] ?? 0;
  const priority = lane => liveLaneOccupancy(lane) === "grade" ? 6 : lane.stage;
  return [...lanes].sort((a, b) => rank(a) - rank(b) ||
    (rank(a) === 0 ? priority(b) - priority(a) || b.total_wall_sec - a.total_wall_sec :
      rank(a) === 1 ? (Date.parse(b.finished_at_utc) || 0) - (Date.parse(a.finished_at_utc) || 0) : 0));
}

function normalizedScore(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100
    ? value > 1 ? value / 100 : value : null;
}

function normalizedRepairOutcome(outcome) {
  if (["noop_reuses_a", "rollback_reuses_a"].includes(outcome)) {
    return outcome === "noop_reuses_a" ? "clean_verified" : "rolled_back_to_A";
  }
  if (["repaired_gain", "repaired_regression", "repaired_unchanged", "repaired_regressed",
    "repaired_neutral", "repaired_unmeasured_a"].includes(outcome)) return "repaired_verified";
  if (outcome === "unmeasured_hold") return "hold";
  return REPAIR_OUTCOMES.includes(outcome) ? outcome : "pending";
}

export function completedBenchmarkRuns(book) {
  const openIds = new Set([...(book.rings?.anchor ?? []), ...(book.rings?.openWave ?? [])]);
  return (book.activity ?? []).filter(run => {
    if (openIds.size !== 21 || run.kind !== "open" || run.state !== "completed" ||
        /canary/i.test(`${run.benchmarkRunId ?? ""} ${run.factoryLoop ?? ""}`)) return false;
    const entries = (run.abBenchmarks ?? []).filter(entry => entry.arm === "candidate");
    return entries.length === 21 && new Set(entries.map(entry => entry.task)).size === 21 &&
      entries.every(entry => openIds.has(entry.task) &&
        (entry.state === "completed" || (entry.repairOutcome === "hold" && ["interrupted", "failed"].includes(entry.state))));
  }).sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
}

export function benchmarkRelease(run) {
  const text = `${run.benchmarkRunId ?? ""} ${run.harnessBundle?.label ?? ""}`;
  const match = text.match(/f(\d+)[.-](\d+)/i) ?? text.match(/f(\d)(\d)(?:\D|$)/i);
  return match ? `F${match[1]}.${match[2]}` : run.harnessBundle?.label ?? "Open-21";
}

export function withLiveBenchmarkScores(book, telemetry) {
  if (!telemetry || telemetry.standby || telemetry.isStale ||
      telemetry.ageSec > LIVE_TELEMETRY_STALE_SEC ||
      !/f20|f2\.0/i.test(telemetry.cycle ?? "") ||
      !/f20|f2\.0/i.test(telemetry.harnessBundle?.label ?? "")) return book;
  const allowed = new Set([...(book.rings.anchor ?? []), ...(book.rings.openWave ?? [])]);
  const sealed = new Set(book.rings.sealedHoldout ?? []);
  const entries = telemetry.lanes.filter(lane => allowed.has(lane.lane) && !sealed.has(lane.lane) &&
    lane.score_ab != null && SCORE_BEARING_OUTCOMES.has(lane.repair_outcome))
    .map(lane => ({
      task: lane.lane, arm: "candidate", state: "completed",
      snapshotAScore: lane.score_a, finalABScore: lane.score_ab,
      repairOutcome: lane.repair_outcome, compactions: lane.compactions,
      inputTokens: lane.cumulative_input_tokens, outputTokens: lane.cumulative_output_tokens,
      calls: lane.completed_calls,
    }));
  if (!entries.length) return book;
  return {...book, activity: [...book.activity, {
    ...runProvenance(telemetry), id: "live-f20", kind: "open", state: "completed",
    at: telemetry.captured_at_utc, trials: [], abBenchmarks: entries,
  }]};
}

export function validateLiveTelemetryPayload(payload, sealedIds = []) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return null;
  }
  if (payload.schema_version !== 1) {
    return null;
  }
  if (!["running", "idle", "completed"].includes(payload.status)) {
    return null;
  }
  if (typeof payload.captured_at_utc !== "string" || Number.isNaN(Date.parse(payload.captured_at_utc))) {
    return null;
  }
  if (!Array.isArray(payload.lanes) || !payload.totals || typeof payload.totals !== "object") {
    return null;
  }
  const commandGraph = payload.command_graph == null ? null : validateCommandGraph(payload.command_graph, sealedIds);
  if (payload.command_graph != null && !commandGraph) return null;

  const sealedSet = new Set(sealedIds);
  const cycleEnvelope = typeof payload.cycle === "string" ? payload.cycle.match(/~2:([a-z0-9]{1,8}):([a-z0-9]{1,8}|-)$/) : null;
  const fallbackStart = cycleEnvelope ? new Date(parseInt(cycleEnvelope[1], 36) * 1000).toISOString() : null;
  const startedAt = timestamp(Object.hasOwn(payload, "started_at_utc") ? payload.started_at_utc : fallbackStart);
  const poolSignals = optionalNumber(Object.hasOwn(payload, "slot_429_signals") ? payload.slot_429_signals
    : payload.totals.slot_429_signals ?? (cycleEnvelope && cycleEnvelope[2] !== "-" ? parseInt(cycleEnvelope[2], 36) : null));
  const lanes = [];
  for (const raw of payload.lanes) {
    if (!raw || typeof raw !== "object" || typeof raw.lane !== "string" || !raw.lane.trim()) {
      continue;
    }
    const laneId = raw.lane.trim();
    if (sealedSet.has(laneId)) {
      continue;
    }
    if (!LIVE_MCP_SET.has(laneId) && !STANDALONE_SET.has(laneId)) continue;
    if (lanes.some(lane => lane.lane === laneId)) return null;
    const mode =
      raw.mode === "live-mcp" || raw.mode === "standalone"
        ? raw.mode
        : cohortForTask(laneId);
    const stageNum = Number.isInteger(raw.stage) && raw.stage >= 0 && raw.stage <= 5 ? raw.stage : 0;
    const compactions = nonNegInt(raw.compactions, 0);
    // Relay-v1 compatibility envelope; direct score keys take precedence.
    const encoded = typeof raw.phase === "string"
      ? raw.phase.match(/^s1:(0\.\d{6}|1\.000000|x):(0\.\d{6}|1\.000000):([vnr])$/) : null;
    const repairOutcome = normalizedRepairOutcome(raw.repair_outcome ??
      (encoded ? {v: "repaired_verified", n: "clean_verified", r: "rolled_back_to_A"}[encoded[3]] : null));
    const phase = encoded ? "completed" : typeof raw.phase === "string" && raw.phase ? raw.phase : "solve";
    const completedCalls = nonNegInt(raw.turns, nonNegInt(raw.completed_calls, 0));
    const totalWallSec = nonNegNum(raw.total_wall_sec, 0);
    const scoreAB = raw.ab_measured === false || repairOutcome === "hold" ? null
      : normalizedScore(Object.hasOwn(raw, "score_ab") ? raw.score_ab : encoded ? Number(encoded[2]) : null);
    const history = decodeHistory(raw.discipline, startedAt);
    const field = key => Object.hasOwn(raw, key) ? raw[key] : history?.[key];
    const stagesActivated = Object.fromEntries(HISTORY_STAGES.map(key => [key, field("stages_activated")?.[key] === true]));
    const stageStates = Object.fromEntries(HISTORY_STAGES.map(key => [key,
      HISTORY_STATES.includes(field("stage_states")?.[key]) ? field("stage_states")[key] : "unknown"]));
    if (!["completed", "queued", "held"].includes(phase)) {
      const current = phase === "grading" ? "grade" : ({1: "s1", 2: "s2", 3: "s3", 5: "s5"})[stageNum];
      if (current) {stagesActivated[current] = true; stageStates[current] = "running";}
    }
    lanes.push({
      started_at_utc: timestamp(field("started_at_utc")),
      finished_at_utc: timestamp(field("finished_at_utc")),
      cached_input_tokens: optionalNumber(field("cached_input_tokens")),
      stages_activated: stagesActivated,
      stage_durations_sec: Object.fromEntries(HISTORY_STAGES.map(key => [key, optionalNumber(field("stage_durations_sec")?.[key])])),
      stage_states: stageStates,
      s2_findings_count: optionalNumber(field("s2_findings_count")),
      score_a: raw.a_measured === false ? null : normalizedScore(Object.hasOwn(raw, "score_a") ? raw.score_a
        : encoded && encoded[1] !== "x" ? Number(encoded[1]) : null),
      score_ab: scoreAB,
      repair_outcome: repairOutcome,
      lane: laneId,
      discipline: typeof raw.discipline === "string" && raw.discipline && !raw.discipline.startsWith("t2:")
        ? raw.discipline : LIVE_DISCIPLINES.get(laneId),
      mode,
      modeBadge: cohortMeta(mode),
      stage: stageNum,
      stageMeta: liveStageMeta(stageNum, {
        phase, completed_calls: completedCalls, total_wall_sec: totalWallSec,
        score_ab: scoreAB, repair_outcome: repairOutcome,
      }),
      phase,
      completed_calls: completedCalls,
      turns: completedCalls,
      http_429s: optionalNumber(raw.http_429s),
      cumulative_input_tokens: nonNegInt(raw.cumulative_input_tokens, 0),
      cumulative_output_tokens: nonNegInt(raw.cumulative_output_tokens, 0),
      compactions,
      compactionViolation: compactions > 0,
      stage_wall_sec: nonNegNum(raw.stage_wall_sec, 0),
      total_wall_sec: totalWallSec,
      queue_sec: nonNegNum(raw.queue_sec, 0),
      model_sec: nonNegNum(raw.model_sec, 0),
      tool_sec: nonNegNum(raw.tool_sec, 0),
      last_event_age_sec: nonNegNum(raw.last_event_age_sec, 0),
      worker_cpu_pct: nonNegNum(raw.worker_cpu_pct, 0),
      worker_ram_mib: nonNegNum(raw.worker_ram_mib, 0),
    });
  }

  const rawTotals = payload.totals;
  const scored = lanes.filter(lane => lane.score_ab !== null);
  const totalCompactions = nonNegInt(rawTotals.compactions, 0);
  const text = value => typeof value === "string" && value.trim() ? value.trim() : null;
  const wireCycle = (text(payload.cycle) ?? "").replace(/~2:[a-z0-9]+:(?:[a-z0-9]+|-)$/, "");
  const cycle = cycleEnvelope ? wireCycle.replace(/^(F\d+(?:\.\d+)?)\(/i, "$1 (")
    .replace(/\s*·\s*/g, " · ").replace(/(-AB-v\d+)\((\d+)\)/, "$1 ($2-Lane LPT)") : wireCycle;
  const candidate = cycle.match(/\b(F\d+(?:\.\d+)?)\b(?:\s*\(([a-f0-9]{7,40})\))?/i);
  const tag = candidate?.[1].toUpperCase();
  const cycleLabel = tag === "F22" ? "Pure 3-Phase FreeHand F2.2"
    : tag === "F20" ? CURRENT_PROVENANCE.harnessBundle.label
    : tag ? `FreeHand Candidate ${tag}` : null;
  const loop = cycle.match(/(?:^|·)\s*([\w-]+-AB-v\d+)\s*\((\d+-Lane LPT)\)/i);
  const factoryLoop = text(payload.factory_loop) ??
    (loop ? `${loop[1]} · Dual-Snapshot A→A+B · ${loop[2]}`
      : cycle ? "Not recorded" : "Open21-AB-v2 · Dual-Snapshot A→A+B · 14-Lane LPT");
  const bundle = payload.harness_bundle;
  const harnessBundle = {
    name: text(bundle?.name) ?? cycleLabel ?? (cycle ? "Not recorded" : "freehand-opus-candidate-f20"),
    commit: text(bundle?.commit) ?? candidate?.[2] ?? (cycle ? "Not recorded" : "1968399"),
    image: text(bundle?.image) ?? (cycle ? "Not recorded" : "plebench-serve:481fd8f9dde4213c"),
  };

  return {
    factory_loop: factoryLoop,
    harness_bundle: harnessBundle,
    factoryLoop,
    harnessBundle: {label: bundle || cycle ? harnessBundle.name : CURRENT_PROVENANCE.harnessBundle.label, commit: harnessBundle.commit, image: harnessBundle.image,
      packs: harnessBundle.commit === CURRENT_PROVENANCE.harnessBundle.commit ? CURRENT_PROVENANCE.harnessBundle.packs : []},
    modelConfig: {
      model: text(payload.model_name) ?? "Not recorded",
      solveEffort: text(payload.solve_effort) ?? "Not recorded",
      fixEffort: text(payload.fix_effort) ?? "Not recorded",
    },
    schema_version: 1,
    vm_size: typeof payload.vm_size === "string" && payload.vm_size ? payload.vm_size : "Standard_D48s_v5",
    vcpus: nonNegInt(payload.vcpus, 48),
    ram_gib: nonNegNum(payload.ram_gib, 188),
    status: payload.status,
    cycle,
    model_name: typeof payload.model_name === "string" ? payload.model_name : "",
    solve_effort: typeof payload.solve_effort === "string" ? payload.solve_effort : "",
    fix_effort: typeof payload.fix_effort === "string" ? payload.fix_effort : "",
    captured_at_utc: payload.captured_at_utc,
    started_at_utc: startedAt,
    sweep_elapsed_sec: optionalNumber(Object.hasOwn(payload, "sweep_elapsed_sec") ? payload.sweep_elapsed_sec
      : startedAt ? Math.max(0, ((payload.status === "completed"
        ? Math.max(...lanes.map(lane => Date.parse(lane.finished_at_utc) || Date.parse(startedAt)))
        : Date.parse(payload.captured_at_utc)) - Date.parse(startedAt)) / 1000) : null),
    slot_429_signals: poolSignals,
    command_graph: commandGraph,
    lanes,
    totals: {
      slot_429_signals: poolSignals,
      active_lanes: nonNegInt(rawTotals.active_lanes, lanes.length),
      completed_lanes: nonNegInt(rawTotals.completed_lanes, 0),
      completed_calls: nonNegInt(rawTotals.turns, nonNegInt(rawTotals.completed_calls, 0)),
      cumulative_input_tokens: nonNegInt(rawTotals.cumulative_input_tokens, 0),
      cumulative_output_tokens: nonNegInt(rawTotals.cumulative_output_tokens, 0),
      compactions: totalCompactions,
      host_cpu_pct: nonNegNum(rawTotals.host_cpu_pct, 0),
      host_ram_used_gib: nonNegNum(rawTotals.host_ram_used_gib, 0),
      scored_count: scored.length,
      scored_mean_ab: meanOf(scored.map(lane => lane.score_ab)),
    },
  };
}

/**
 * Pure deterministic reducer for 5-second live telemetry snapshots.
 * - Hides stale/ghost lane rows when status === "idle" && lanes.length === 0,
 *   or when captured_at_utc is > 180s old with status !== "running".
 * - Retains cumulative sweep high-water marks (completed_calls,
 *   cumulative_input_tokens, cumulative_output_tokens, completed_lanes, compactions)
 *   keyed by cycle while status === "running", resetting cleanly when cycle changes
 *   or after an idle transition.
 */
export function mergeLiveTelemetrySnapshot(prevState, nextPayload, nowMs = Date.now(), options = {}) {
  const normalized = validateLiveTelemetryPayload(nextPayload, options.sealedIds ?? []);
  if (!normalized) {
    return prevState ?? null;
  }

  const capturedMs = Date.parse(normalized.captured_at_utc);
  const ageSec = Number.isFinite(capturedMs)
    ? Math.max(0, Math.round((nowMs - capturedMs) / 1000))
    : Number.POSITIVE_INFINITY;

  const isStaleNonRunning = normalized.status !== "running" && ageSec > LIVE_TELEMETRY_STALE_SEC;
  const isIdleEmpty = normalized.status === "idle" && normalized.lanes.length === 0;
  const hideLanes = isIdleEmpty || isStaleNonRunning;
  const visibleLanes = hideLanes ? [] : normalized.lanes;

  const cycleKey = normalized.cycle || "__default_cycle__";
  const continuingRunningSweep = Boolean(
    normalized.status === "running" &&
      prevState &&
      prevState.status === "running" &&
      prevState.cycleKey === cycleKey,
  );

  if (normalized.status === "running") {
    const prevLedger = continuingRunningSweep && prevState.laneHighWater ? prevState.laneHighWater : {};
    const nextLedger = {};
    for (const [laneId, entry] of Object.entries(prevLedger)) {
      nextLedger[laneId] = {...entry, active: false};
    }
    for (const lane of normalized.lanes) {
      const prior = nextLedger[lane.lane];
      nextLedger[lane.lane] = {
        completed_calls: Math.max(prior?.completed_calls ?? 0, lane.completed_calls),
        cumulative_input_tokens: Math.max(prior?.cumulative_input_tokens ?? 0, lane.cumulative_input_tokens),
        cumulative_output_tokens: Math.max(prior?.cumulative_output_tokens ?? 0, lane.cumulative_output_tokens),
        compactions: Math.max(prior?.compactions ?? 0, lane.compactions),
        active: true,
      };
    }

    const ledgerEntries = Object.values(nextLedger);
    const ledgerCalls = ledgerEntries.reduce((sum, item) => sum + item.completed_calls, 0);
    const ledgerInput = ledgerEntries.reduce((sum, item) => sum + item.cumulative_input_tokens, 0);
    const ledgerOutput = ledgerEntries.reduce((sum, item) => sum + item.cumulative_output_tokens, 0);
    const ledgerCompactions = ledgerEntries.reduce((sum, item) => sum + item.compactions, 0);
    const exitedLanes = ledgerEntries.filter(item => !item.active).length;

    const prevRetained = continuingRunningSweep && prevState.retainedTotals ? prevState.retainedTotals : null;
    const retainedTotals = {
      slot_429_signals: normalized.totals.slot_429_signals,
      active_lanes: normalized.totals.active_lanes,
      completed_lanes: Math.max(
        prevRetained?.completed_lanes ?? 0,
        normalized.totals.completed_lanes,
        exitedLanes,
      ),
      completed_calls: Math.max(
        prevRetained?.completed_calls ?? 0,
        normalized.totals.completed_calls,
        ledgerCalls,
      ),
      cumulative_input_tokens: Math.max(
        prevRetained?.cumulative_input_tokens ?? 0,
        normalized.totals.cumulative_input_tokens,
        ledgerInput,
      ),
      cumulative_output_tokens: Math.max(
        prevRetained?.cumulative_output_tokens ?? 0,
        normalized.totals.cumulative_output_tokens,
        ledgerOutput,
      ),
      compactions: Math.max(
        prevRetained?.compactions ?? 0,
        normalized.totals.compactions,
        ledgerCompactions,
      ),
      host_cpu_pct: normalized.totals.host_cpu_pct,
      host_ram_used_gib: normalized.totals.host_ram_used_gib,
      scored_count: normalized.totals.scored_count,
      scored_mean_ab: normalized.totals.scored_mean_ab,
    };

    return {
      ...normalized,
      cycleKey,
      ageSec,
      isStale: ageSec > LIVE_TELEMETRY_STALE_SEC,
      standby: false,
      lanes: visibleLanes,
      totals: retainedTotals,
      retainedTotals,
      laneHighWater: nextLedger,
      estCostUsd: sumEstimatedCosts([
        ...ledgerEntries.map(item => estimateOpusCostUsd({
          inputTokens: item.cumulative_input_tokens,
          outputTokens: item.cumulative_output_tokens,
          calls: item.completed_calls,
        })),
        // Totals can include workers not yet observed in the per-task ledger.
        estimateOpusCostUsd({
          inputTokens: Math.max(0, retainedTotals.cumulative_input_tokens - ledgerInput),
          outputTokens: Math.max(0, retainedTotals.cumulative_output_tokens - ledgerOutput),
          calls: Math.max(0, retainedTotals.completed_calls - ledgerCalls),
        }),
      ]),
      compactionViolation:
        retainedTotals.compactions > 0 || visibleLanes.some(lane => lane.compactionViolation),
    };
  }

  // Idle / non-running state: clear sweep high-water marks so the next running sweep resets cleanly,
  // and suppress stale or empty fallback rows.
  const idleTotals = hideLanes
    ? {
        ...normalized.totals,
        active_lanes: 0,
      }
    : normalized.totals;

  return {
    ...normalized,
    cycleKey: null,
    ageSec,
    isStale: isStaleNonRunning,
    standby: hideLanes || normalized.status === "idle",
    lanes: visibleLanes,
    totals: idleTotals,
    retainedTotals: null,
    laneHighWater: {},
    estCostUsd: hideLanes ? null : sumEstimatedCosts(visibleLanes.map(lane => estimateOpusCostUsd({
      inputTokens: lane.cumulative_input_tokens,
      outputTokens: lane.cumulative_output_tokens,
      calls: lane.completed_calls,
    }))),
    compactionViolation:
      idleTotals.compactions > 0 || visibleLanes.some(lane => lane.compactionViolation),
  };
}

/**
 * Computes Score Trends separated strictly by evaluation scope:
 * 1) Full Open-21 Sweeps (F1.0 -> F1.1 -> F2.0): paired Before (A) vs After (A+B) across all 21 open tasks.
 * 2) Targeted R&D / Anchor-8 Probes (H6, H8.3, H8.4, H13): real single-run records from book.runs + book.activity,
 *    never merged into synthetic "best-of-campaign" composites.
 */
export function computeScoreTrends(book = {}) {
  const rings = book?.rings ?? {anchor: [], openWave: [], sealedHoldout: []};
  const sealedSet = new Set(rings.sealedHoldout ?? []);
  const anchorIds = (rings.anchor ?? []).filter(id => !sealedSet.has(id));
  const openWaveIds = (rings.openWave ?? []).filter(id => !sealedSet.has(id));
  const openCount = anchorIds.length + openWaveIds.length || 21;
  const anchorTotal = anchorIds.length || 8;
  const tasks = Array.isArray(book?.tasks) ? book.tasks : [];
  const activityList = Array.isArray(book?.activity) ? book.activity : [];
  const runInventory = Array.isArray(book?.runs) ? book.runs : [];

  const openRuns = activityList
    .filter(run => run && run.kind === "open" && run.state === "completed" &&
      !/canary/i.test(run.factoryLoop ?? ""))
    .slice()
    .sort((a, b) => String(a.at ?? "").localeCompare(String(b.at ?? "")) || String(a.id ?? "").localeCompare(String(b.id ?? "")));

  const plannedSweeps = [
    {
      id: "sweep-f1-0",
      code: "F1.0",
      label: "F1.0 Baseline Open-21 Sweep",
      subtitle: "Initial 6-stage uniform harness across 13 File Rooms + 8 MCP Rooms",
    },
    {
      id: "sweep-f1-1",
      code: "F1.1",
      label: "F1.1 Post-Takeaway Refinement",
      subtitle: "Deterministic audit & spec-compiler refinements under zero-compaction lock",
    },
    {
      id: "sweep-f2-0",
      code: "F2.0",
      label: "F2.0 Stage-2 Release Candidate",
      subtitle: "Final open-21 verification sweep prior to blind 8-holdout tournament",
    },
  ];

  const sweepCode = run => {
    const text = `${run.benchmarkRunId ?? ""} ${run.harnessBundle?.label ?? ""} ${run.candidate?.name ?? ""}`;
    const match = text.match(/f(\d+)[.-](\d+)/i) ?? text.match(/f(\d)(\d)(?:\D|$)/i);
    return match ? `F${match[1]}.${match[2]}` : null;
  };
  const unlabelledRuns = openRuns.filter(run => !sweepCode(run));
  const assigned = new Set();
  const scheduled = plannedSweeps.map(slot => {
    const run = openRuns.filter(run => sweepCode(run) === slot.code).at(-1) ?? unlabelledRuns.shift() ?? null;
    if (run) assigned.add(run.id);
    return {...slot, run};
  });
  for (const run of openRuns.filter(run => !assigned.has(run.id))) scheduled.push({
    id: run.id, code: sweepCode(run) ?? `Open #${scheduled.length + 1}`,
    label: run.harnessBundle?.label ?? "Open-21 Sweep", subtitle: "Additional recorded Open-21 evaluation", run,
  });
  const slotCount = scheduled.length;
  const open21Sweeps = [];
  for (let idx = 0; idx < slotCount; idx += 1) {
    const slot = scheduled[idx];
    const matchedRun = slot.run;
    if (!matchedRun) {
      open21Sweeps.push({
        ...runProvenance({...CURRENT_PROVENANCE, harnessBundle: {
          ...CURRENT_PROVENANCE.harnessBundle, label: slot.code === "F2.0" ? CURRENT_PROVENANCE.harnessBundle.label : `${slot.code} (planned; bundle not pinned)`,
          ...(slot.code === "F2.0" ? {} : {commit: "Not pinned", image: "Not pinned", packs: []}),
        }}),
        id: slot.id,
        code: slot.code,
        label: slot.label,
        subtitle: slot.subtitle,
        scope: "open21",
        state: "pending_gate",
        timestamp: null,
        beforeMean: null,
        afterMean: null,
        deltaMean: null,
        scoredCount: 0,
        comparableCount: 0,
        totalTasks: openCount,
        standaloneScored: 0,
        standaloneTotal: STANDALONE_OPEN_TASKS.length,
        liveMcpScored: 0,
        liveMcpTotal: LIVE_MCP_OPEN_TASKS.length,
        denominatorLabel: formatDenominator(0, 0, openCount),
        note: "Pending Pre-Spend Gate — awaiting full Open-21 authorization",
      });
      continue;
    }

    const singleRunBench = computeOpen21Benchmarks({
      rings,
      tasks,
      activity: [matchedRun],
    });
    let beforeMean = singleRunBench.summary.beforeRepairMean;
    let afterMean = singleRunBench.summary.afterRepairMean;
    let deltaMean = singleRunBench.summary.netRepairDeltaMean;
    let scoredCount = singleRunBench.summary.scoredCount;
    let comparableCount = singleRunBench.summary.comparableCount;

    // Historical candidate/control arms are not draft/repair checkpoints.
    if (scoredCount === 0 && Array.isArray(matchedRun.trials) && matchedRun.trials.length > 0) {
      const candByTask = new Map();
      for (const t of matchedRun.trials) {
        if (!t || !t.task || sealedSet.has(t.task) || t.state !== "completed" || typeof t.score !== "number") continue;
        if (t.arm !== "candidate") continue;
        if (!candByTask.has(t.task)) candByTask.set(t.task, []);
        candByTask.get(t.task).push(t.score);
      }
      const candTasks = [...candByTask.keys()];
      scoredCount = candTasks.length;
      comparableCount = 0;
      beforeMean = null;
      afterMean = null;
      deltaMean = null;
    }

    open21Sweeps.push({
      ...runProvenance(matchedRun),
      id: matchedRun.id,
      code: slot.code,
      label: slot.label,
      subtitle: slot.subtitle,
      scope: "open21",
      state: scoredCount > 0 ? matchedRun.id === "live-f20" && scoredCount < openCount ? "partial" : "completed" : "pending_gate",
      timestamp: matchedRun.at ?? null,
      beforeMean,
      afterMean,
      deltaMean,
      scoredCount,
      comparableCount,
      totalTasks: openCount,
      standaloneScored: singleRunBench.summary.standaloneScoredCount,
      standaloneTotal: singleRunBench.summary.standaloneCount,
      liveMcpScored: singleRunBench.summary.liveMcpScoredCount,
      liveMcpTotal: singleRunBench.summary.liveMcpCount,
      denominatorLabel: formatDenominator(scoredCount, comparableCount, openCount),
      note: beforeMean === null ? "No paired A→A+B snapshots recorded; candidate/control scores are not repair evidence."
        : singleRunBench.summary.gateStatusLabel,
    });
  }

  const anchorProbes = [];
  const anchorSet = new Set(anchorIds);

  // 1) Exploratory H6 single-arm anchor pilot from historical run inventory
  const h6AnchorRuns = runInventory.filter(
    r =>
      r &&
      r.track === "hermes" &&
      r.version === "H6" &&
      anchorSet.has(r.task) &&
      !sealedSet.has(r.task) &&
      typeof r.score === "number" &&
      Number.isFinite(r.score),
  );
  if (h6AnchorRuns.length > 0) {
    const byTask = new Map();
    for (const r of h6AnchorRuns) {
      if (!byTask.has(r.task)) byTask.set(r.task, []);
      byTask.get(r.task).push(r.score);
    }
    const taskMeans = [...byTask.values()].map(scores => meanOf(scores));
    const uniqueTasks = [...byTask.keys()];
    const latestAt = h6AnchorRuns.map(r => r.at).filter(Boolean).sort().at(-1) ?? null;
    anchorProbes.push({
      ...runProvenance({}, "H6"),
      id: "probe-h6-pilot",
      code: "H6 Pilot",
      label: "H6 Exploratory Anchor Subset",
      controlLabel: null,
      candidateLabel: "H6",
      scope: "anchor_probe",
      state: "completed",
      isPaired: false,
      isFullAnchor8: uniqueTasks.length === anchorTotal,
      replicates: 1,
      timestamp: latestAt,
      controlMean: null,
      candidateMean: meanOf(taskMeans),
      deltaMean: null,
      scoredCount: uniqueTasks.length,
      comparableCount: 0,
      totalTasks: anchorTotal,
      denominatorLabel: formatDenominator(uniqueTasks.length, 0, anchorTotal),
      tasksCovered: uniqueTasks,
      verdict: "exploratory_single_arm",
      note: `Single-arm H6 pilot on ${uniqueTasks.length}-of-${anchorTotal} anchor tasks; non-comparable with paired full-anchor runs.`,
    });
  }

  // 2) Completed matched anchor probes from activity.json (chronological)
  const completedAnchorRuns = activityList
    .filter(run => run && run.kind === "anchor" && run.state === "completed")
    .slice()
    .sort((a, b) => String(a.at ?? "").localeCompare(String(b.at ?? "")) || String(a.id ?? "").localeCompare(String(b.id ?? "")));

  const KNOWN_ANCHOR_LINEAGE = {
    "activity-eec082e718c765f7": {
      code: "H6 → H8.3",
      label: "H8.3 vs H6 · 2-Anchor Subset (k=3)",
      controlLabel: "H6",
      candidateLabel: "H8.3",
    },
    "activity-0915673b6076054d": {
      code: "H8.3 → H8.4",
      label: "H8.4 vs H8.3 · 1-Anchor Routing Probe (k=3)",
      controlLabel: "H8.3",
      candidateLabel: "H8.4",
    },
    "activity-1bc4a19a2350c62b": {
      code: "H8.4 → H13",
      label: "H13 vs H8.4 · Full Anchor-8 Head-to-Head",
      controlLabel: "H8.4",
      candidateLabel: "H13",
    },
  };

  completedAnchorRuns.forEach((run, index) => {
    const ctrlByTask = new Map();
    const candByTask = new Map();
    let maxSlot = 1;
    let ctrlRelease = null;
    let candRelease = null;

    for (const trial of run.trials ?? []) {
      if (!trial || !trial.task || sealedSet.has(trial.task)) continue;
      if (Number.isInteger(trial.slot) && trial.slot > maxSlot) maxSlot = trial.slot;
      if (trial.arm === "control" && trial.release) ctrlRelease = trial.release;
      if (trial.arm === "candidate" && trial.release) candRelease = trial.release;
      if (trial.state !== "completed" || typeof trial.score !== "number" || !Number.isFinite(trial.score)) {
        continue;
      }
      const target = trial.arm === "control" ? ctrlByTask : candByTask;
      if (!target.has(trial.task)) target.set(trial.task, []);
      target.get(trial.task).push(trial.score);
    }

    const allScoredTasks = [...new Set([...ctrlByTask.keys(), ...candByTask.keys()])];
    const pairedTasks = allScoredTasks.filter(id => ctrlByTask.has(id) && candByTask.has(id));
    const controlMean = pairedTasks.length
      ? meanOf(pairedTasks.map(id => meanOf(ctrlByTask.get(id))))
      : ctrlByTask.size
        ? meanOf([...ctrlByTask.values()].map(s => meanOf(s)))
        : null;
    const candidateMean = pairedTasks.length
      ? meanOf(pairedTasks.map(id => meanOf(candByTask.get(id))))
      : candByTask.size
        ? meanOf([...candByTask.values()].map(s => meanOf(s)))
        : null;
    const deltaMean =
      controlMean !== null && candidateMean !== null && pairedTasks.length > 0
        ? round6(candidateMean - controlMean)
        : null;
    const isFullAnchor8 = pairedTasks.length === anchorTotal;

    const lineage = KNOWN_ANCHOR_LINEAGE[run.id];
    const controlLabel = lineage?.controlLabel ?? ctrlRelease ?? "Control";
    const candidateLabel = lineage?.candidateLabel ?? candRelease ?? "Candidate";
    const code = lineage?.code ?? (ctrlRelease || candRelease ? `${controlLabel} → ${candidateLabel}` : `Anchor #${index + 1}`);
    const label =
      lineage?.label ??
      (isFullAnchor8
        ? `${candidateLabel} vs ${controlLabel} · Full Anchor-${anchorTotal}`
        : `${candidateLabel} vs ${controlLabel} · ${allScoredTasks.length}-Anchor Probe (k=${maxSlot})`);

    let verdict = "subset_probe";
    if (isFullAnchor8 && deltaMean !== null) {
      verdict = deltaMean > 0 ? "candidate_ahead" : "keep_incumbent";
    }

    anchorProbes.push({
      ...runProvenance(run, candidateLabel),
      id: run.id,
      code,
      label,
      controlLabel,
      candidateLabel,
      scope: "anchor_probe",
      state: "completed",
      isPaired: pairedTasks.length > 0,
      isFullAnchor8,
      replicates: maxSlot,
      timestamp: run.at ?? null,
      controlMean,
      candidateMean,
      deltaMean,
      scoredCount: allScoredTasks.length,
      comparableCount: pairedTasks.length,
      totalTasks: anchorTotal,
      denominatorLabel: formatDenominator(allScoredTasks.length, pairedTasks.length, anchorTotal),
      tasksCovered: allScoredTasks,
      verdict,
      note: isFullAnchor8
        ? `Full ${anchorTotal}-anchor matched evaluation (k=${maxSlot}): ${controlLabel} (${formatBenchmarkScore(controlMean)}) vs ${candidateLabel} (${formatBenchmarkScore(candidateMean)})${deltaMean !== null && deltaMean <= 0 ? ` — ratchet holds ${controlLabel}` : ""}.`
        : `Targeted ${allScoredTasks.length}-of-${anchorTotal} anchor subset probe (k=${maxSlot}); excluded from full-ring composites.`,
    });
  });

  const canaryRun = activityList.filter(run => run.kind === "open" && /canary/i.test(run.factoryLoop ?? ""))
    .sort((a, b) => String(a.at).localeCompare(String(b.at))).at(-1);
  const canaryScores = canaryRun ? computeOpen21Benchmarks({...book, activity: [canaryRun]}).summary : null;
  const canary = {
    ...CURRENT_PROVENANCE,
    factoryLoop: "Open21-AB-v2 (Dual-Snapshot A→A+B · ReplayAgent)",
    harnessBundle: {...CURRENT_PROVENANCE.harnessBundle,
      label: "FreeHand-5Stage F2.0 (1968399 · Modalities v2 + Physics Stage-0)"},
    id: "canary-f20-20261215", code: "Canary F2.0", scope: "2/2 canary · not Open-21",
    timestamp: "2026-12-15T17:09:00Z", state: "completed",
    beforeMean: canaryScores?.beforeRepairMean ?? 0.1154,
    afterMean: canaryScores?.afterRepairMean ?? 0.6154, deltaMean: canaryScores?.netRepairDeltaMean ?? 0.5,
    estCostUsd: 6.08, compactions: 0,
    note: "data-center-site-model 0% → 100% · $6.08 est. · Compactions = 0; probe, not full-ring evidence.",
  };
  const milestones = [
    ...anchorProbes.filter(probe => probe.isFullAnchor8 && probe.controlMean !== null).map(probe => ({
      ...probe, id: `${probe.id}-control`, code: probe.controlLabel,
      ...runProvenance({}, probe.controlLabel),
      scope: `${probe.comparableCount}/${probe.totalTasks} anchors · single-snapshot H2H control`,
      beforeMean: null, afterMean: probe.controlMean, deltaMean: null,
      note: `Measured ${probe.controlLabel} control arm from ${probe.label}; not a repair checkpoint.`,
    })),
    ...anchorProbes.map(probe => ({
      ...probe, scope: `${probe.scoredCount}/${probe.totalTasks} anchors · single-snapshot${probe.isPaired ? " H2H" : ""}`,
      beforeMean: null, afterMean: probe.candidateMean, deltaMean: null,
    })),
    canary,
    ...open21Sweeps.map(sweep => ({...sweep, scope: `${sweep.scoredCount}/${sweep.totalTasks} open tasks`})),
  ].sort((a, b) => a.timestamp && b.timestamp ? a.timestamp.localeCompare(b.timestamp)
    : a.timestamp ? -1 : b.timestamp ? 1 : 0).map((point, index, list) => {
    const previous = list.slice(0, index).filter(item => item.state === "completed").at(-1);
    return {...point, deltaType: point.state !== "completed" ? "Planned / unmeasured" : !previous ? "Baseline"
      : previous.factoryLoop !== point.factoryLoop ? "Loop + Harness changed"
      : JSON.stringify(previous.harnessBundle) !== JSON.stringify(point.harnessBundle) ? "Harness-only delta" : "Same bundle"};
  });
  return {
    compositePolicy:
      "Strict single-run denominators only: targeted R&D and subset anchor probes are never combined into synthetic 'best-of-campaign' composites, and Open-21 sweeps stay strictly separated from Anchor-8 development probes.",
    open21Sweeps,
    anchorProbes,
    milestones,
  };
}
