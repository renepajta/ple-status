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
  headline: "Expose real engineering failure modes, turn them into synthetic Mentor gates, and distill only general capabilities into a calm Stock Hermes solver.",
  detail: "Open tasks across all four disciplines reveal physical and native-file bottlenecks; the Mentor converts them into $0 synthetic tests; only scalable mindset, model-selection grammar, and mechanical verifiers advance to matched A/B runs—while an 8-task blind holdout stays sealed.",
};

const overview = [
  {
    id: "harness", title: "Wind-Tunnel Discovery", tag: "Loop 1",
    description: "Probe open tasks, audit saved bytes, and turn repeatable engineering misses into a case-free failure mechanism.",
    steps: [
      {id: "wind-tunnel", title: "Probe an open task", report: "planned", needs: [], text: "Use ghcp xhigh or Stock Hermes H6 on eligible open tasks across Civil, Electrical, Mechanical, and Structural. Read only official evaluator summaries; do not inspect evaluator tests, verifiers, or sealed cases."},
      {id: "audit-saved-bytes", title: "Audit the saved deliverable bytes", report: "planned", needs: ["wind-tunnel"], text: "Review the delivered file, not just its narrative. Record report fidelity, method applicability, physical margin, and authority traceability as four independent verdicts."},
      {id: "generalize-mechanism", title: "Generalize the failure mechanism", report: "planned", needs: ["audit-saved-bytes"], text: "Strip case-specific nouns, values, and file specifics. Discard one-off quirks. Hand Loop 2 a case-free Failure-Mechanism Brief that describes a reusable engineering miss."},
    ],
  },
  {
    id: "mentor", title: "Mentor & $0 Synthetic Gate", tag: "Loop 2",
    description: "Turn a general failure class into a fast fictional regression that catches the miss without rejecting valid alternatives.",
    steps: [
      {id: "synthetic-failure-class", title: "Frame the failure class", report: "planned", needs: ["generalize-mechanism"], text: "Specify the invariant and its acceptable alternatives from the case-free brief. Use fictional inputs, never benchmark prompt text, artifacts, or evaluator logic."},
      {id: "fictional-fixture-suite", title: "Build clean, mutant, and valid-alternative fixtures", report: "planned", needs: ["synthetic-failure-class"], text: "The clean example and valid alternative must pass; a seeded mutant that reproduces the failure class must fail. Keep the fixture self-contained."},
      {id: "record-gate-review", title: "Require 100% sensitivity and 0% false positives", report: "planned", needs: ["fictional-fixture-suite", "mentor-fixtures"], text: "Meet both targets on the fictional fixtures and keep the offline regression under 60 seconds with no model spend. Only then hand Loop 3 the harder fictional benchmark. Targets are not measured results."},
      {id: "mentor-fixtures", title: "Existing Mentor fixture baseline", report: "complete", needs: [], reference: true, text: "The existing Mentor checks span Roof, Heat, Hall, Wind, MV, Site, and Capacity. Their pass count is not clearance of the new factory gate."},
    ],
  },
  {
    id: "vault", title: "Candidate Distillation & Pruning", tag: "Loop 3",
    description: "Change one transferable lever on Stock Hermes H6, compare it with H6 on fictional tasks, and delete changes that do not help.",
    steps: [
      {id: "single-lever-h6", title: "Pin one lever on Stock Hermes H6", report: "planned", needs: ["record-gate-review", "stock-hermes"], text: "Pin one candidate commit and digest. Keep the 600-second H6 base calm. Limit changes to a PE mindset of at most 300 words, about 35 deduplicated kb-v2 cards plus a universal constants sheet, or five mechanical pe_toolkit verifiers: extract, workbook, checkprint, optimize, and vv."},
      {id: "fictional-ab", title: "Check tool ergonomics and run fictional A/B", report: "planned", needs: ["single-lever-h6"], text: "Compare the candidate to H6 on the Loop 2 fixtures. Require at least 90% Top-3 retrieval on 30 queries, zero leaks, and no tool-call misuse."},
      {id: "keep-or-delete", title: "Keep or delete the candidate", report: "planned", needs: ["fictional-ab"], text: "Delete ties and candidates that increase turns or timeouts. Hand Station 4 only a git-pinned candidate with a clear fictional gain and no ergonomics regression."},
      {id: "stock-hermes", title: "Stock Hermes release history", report: "complete", needs: [], reference: true, text: "The public ledger retains H0, H4, H5, and H6 tagged results. Untagged history is not used to fill H1–H3."},
      {id: "vault-inventory", title: "Reconcile the current inventory", report: "complete", needs: [], reference: true, text: "Vault inventory counts documentary coverage, not runtime adoption or verified transfer."},
      {id: "vault-catalog", title: "Curate ten workstreams", report: "planned", needs: ["vault-inventory"], reference: true, text: "Curate the broader catalog separately from the pruned candidate package."},
    ],
  },
  {
    id: "research", title: "Staged Evaluation & Sealed Holdout", tag: "Station 4 · Separate",
    description: "Match candidates against H6 on anchors and fresh waves, keep the holdout score-only, and then freeze the submission.",
    steps: [
      {id: "stage-a1", title: "Stage A1: 8 Cliff Anchors", report: "planned", needs: ["freeze-paired-run"], text: "Run matched candidate-versus-H6 comparisons on a targeted subset of the eight scored anchors. Diagnose recorded gate cliffs and check for regressions without treating a score as a gate verdict."},
      {id: "stage-a2", title: "Stage A2: Fresh Calibration Waves (13 Tasks)", report: "planned", needs: ["freeze-paired-run", "pilot-coverage"], text: "Run tasks in waves of three or four, scoring blind first. Only after scoring may one or two open-wave misses feed Loop 1 for the next candidate generation."},
      {id: "stage-b", title: "Stage B: 8 Sealed Blind Holdouts", report: "planned", needs: ["review-promotion"], text: "Evaluate major release candidates on the pinned holdout roster. Aggregate scores inform go/no-go only. No prompts, workspaces, trajectories, per-task diagnostics, or feedback into Loops 1–3."},
      {id: "stage-c", title: "Stage C: 29-Task Submission Freeze", report: "planned", needs: ["stage-b"], text: "After review, validate the kit, pin the container image, verify the manifest SHA-256, and archive the immutable 29-task submission package."},
      {id: "dev-register", title: "Index all 29 development tasks", report: "complete", needs: [], reference: true, text: "The register lists only reviewed task slugs, disciplines, ring tags, and allowed open-task evidence."},
      {id: "pilot-coverage", title: "Choose the next open calibration wave", report: "planned", needs: ["dev-register"], reference: true, text: "Use open-wave assignments across disciplines. Provisional ring tags are not an execution manifest."},
      {id: "characterize-gate", title: "Characterize the 40/60 gate cliff", report: "unverified", needs: [], reference: true, text: "Separate the eligibility gate from the normalized score; do not infer a gate flip from a score."},
      {id: "h7-readiness", title: "Historical H7 package check", report: "unverified", needs: ["stock-hermes"], reference: true, text: "H7 package structure is not candidate freeze, evaluator admission, or a score."},
      {id: "freeze-paired-run", title: "Freeze the candidate and matched control", report: "planned", needs: ["keep-or-delete", "characterize-gate"], reference: true, text: "Pin H6, the candidate, evaluator parameters, and the task ring and wave before comparing results."},
      {id: "review-promotion", title: "Review before promoting", report: "planned", needs: ["stage-a1", "stage-a2"], reference: true, text: "Only candidates that improve anchors and fresh waves without regression enter major-release holdout review."},
    ],
  },
];

export const chapters = overview.map(chapter => {
  const {lanes, feedback} = factory[chapter.id];
  return {
    ...chapter, feedback,
    title: chapter.id === "harness" ? "Wind-Tunnel Discovery & Forensics" :
      chapter.id === "research" ? "Staged 3-Ring Evaluation & Submission Freeze" : chapter.title,
    lanes: lanes.map(({label, steps}) => ({label, ids: steps.map(step => step.id)})),
    steps: [...lanes.flatMap(lane => lane.steps), ...chapter.steps.map(step => ({...step, reference: true}))],
  };
});

export const streams = [
  "Reference tables & solvers", "Engineering judgment & curricula",
  "Structures, ground & water", "Thermal, HVAC & process", "Electrical, power & visual",
  "CAD, BIM & geometry", "CFD, FEA & numerical methods", "Documents & drawings",
  "Optimization & search", "Spreadsheets",
];
export const nodeIds = new Set(chapters.flatMap(chapter => chapter.steps.map(step => step.id)));
export const taskIds = new Set(tasks.map(task => task.id));
