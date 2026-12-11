import {factory} from "./factory.mjs";

export const domains = ["Civil engineering", "Electrical engineering", "Mechanical engineering", "Structural engineering"];

const taskGroups = [
  ["data-center-site-model", "engineers-estimate-check", "emergency-spillway-check", "fill-compaction-acceptance", "footing-settlement-verification", "foundation-strategy", "frame-extension-method", "landscape-sheet-revision", "shoring-design-verification"],
  ["backfeed-energization-reply", "data-hall-device-takeoff", "division-26-specifications", "lv-cable-sizing", "mv-conveyance-study", "permission-to-operate-memo", "pre-application-capacity-response", "solar-supplemental-review", "solar-witness-test-package"],
  ["cooling-water-flush-plan", "data-hall-mep-routing", "data-hall-mep-routing-offset", "fire-solve-convergence", "fire-test-validation-memo", "heat-rejection-life-cycle-cost", "les-mesh-resolution"],
  ["eor-review-corrections", "roof-deck-design", "seismic-diaphragm-shear", "wind-diaphragm-shear"],
];
export const tasks = taskGroups.flatMap((ids, i) => ids.map(id => ({id, domain: domains[i]})));

export const goal = {
  headline: "Expose real engineering failure modes, turn them into synthetic verification gates, and distill only general capabilities into a calm solver.",
  detail: "Exploration across engineering disciplines reveals physical and native-artifact bottlenecks; the Mentor converts them into fast synthetic benchmarks; only scalable mindset, model-selection grammar, and mechanical verifiers advance to matched comparisons—while a sealed holdout ring stays untouched.",
};

const overview = [
  {
    id: "harness", title: "Wind-Tunnel Discovery & Forensics", tag: "Loop 1",
    description: "Probe eligible open cases, audit native deliverables, and turn repeatable engineering misses into case-free failure mechanisms.",
  },
  {
    id: "mentor", title: "Mentor & Synthetic Verification", tag: "Loop 2",
    description: "Turn a general failure class into a fast fictional regression that catches the miss without rejecting valid alternatives.",
  },
  {
    id: "vault", title: "Candidate Distillation & Pruning", tag: "Loop 3",
    description: "Change one transferable capability, compare it with the incumbent on synthetic cases, and discard changes that do not help.",
  },
  {
    id: "research", title: "Staged Evaluation & Release Freeze", tag: "Station 4 · Separate",
    description: "Compare on anchors and fresh waves. Use the sealed holdout only for an aggregate release decision, never to improve the solver.",
    references: [
      {id: "dev-register", title: "Maintain the stratified task register", report: "complete", needs: [], reference: true,
        text: "Maintain a reviewed roster across engineering disciplines. Record only task slugs, disciplines, ring assignments, and permitted open-case evidence. Pin the roster before evaluation."},
    ],
  },
];

export const chapters = overview.map(({references = [], ...chapter}) => {
  const {lanes, feedback} = factory[chapter.id];
  return {
    ...chapter, feedback,
    lanes: lanes.map(({label, steps}) => ({label, ids: steps.map(step => step.id)})),
    steps: [...lanes.flatMap(lane => lane.steps), ...references],
  };
});

export const retiredSteps = new Map([
  ["wind-tunnel", "wt-probe-solve"],
  ["audit-saved-bytes", "wt-saved-byte-audit"],
  ["generalize-mechanism", "wt-bitter-lesson-filter"],
  ["synthetic-failure-class", "syn-intake"],
  ["fictional-fixture-suite", "syn-verifier-export"],
  ["record-gate-review", "syn-discrimination-gate"],
  ["mentor-fixtures", "syn-discrimination-gate"],
  ["single-lever-h6", "distill-hypothesis"],
  ["fictional-ab", "distill-fictional-ab"],
  ["keep-or-delete", "distill-prune-gate"],
  ["stock-hermes", "distill-hypothesis"],
  ["vault-inventory", "distill-kb-v2"],
  ["vault-catalog", "distill-kb-v2"],
  ["stage-a1", "eval-stage-a1-anchors"],
  ["stage-a2", "eval-stage-a2-waves"],
  ["stage-b", "eval-stage-b-holdout"],
  ["stage-c", "eval-stage-c-freeze"],
  ["pilot-coverage", "eval-stage-a2-waves"],
  ["characterize-gate", "wt-cliff-reconcile"],
  ["h7-readiness", "distill-package-build"],
  ["freeze-paired-run", "eval-preflight"],
  ["review-promotion", "eval-rc-gate"],
]);

export function resolveStepId(id) {
  return retiredSteps.get(id) ?? id;
}

export const streams = [
  "Reference tables & solvers", "Engineering judgment & curricula",
  "Structures, ground & water", "Thermal, HVAC & process", "Electrical, power & visual",
  "CAD, BIM & geometry", "CFD, FEA & numerical methods", "Documents & drawings",
  "Optimization & search", "Spreadsheets",
];
export const nodeIds = new Set(chapters.flatMap(chapter => chapter.steps.map(step => step.id)));
export const taskIds = new Set(tasks.map(task => task.id));
