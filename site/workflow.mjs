export const domains = ["Civil engineering", "Electrical engineering", "Mechanical engineering", "Structural engineering"];

const taskGroups = [
  ["data-center-site-model", "engineers-estimate-check", "emergency-spillway-check", "fill-compaction-acceptance", "footing-settlement-verification", "foundation-strategy", "frame-extension-method", "landscape-sheet-revision", "shoring-design-verification"],
  ["backfeed-energization-reply", "data-hall-device-takeoff", "division-26-specifications", "lv-cable-sizing", "mv-conveyance-study", "permission-to-operate-memo", "pre-application-capacity-response", "solar-supplemental-review", "solar-witness-test-package"],
  ["cooling-water-flush-plan", "data-hall-mep-routing", "data-hall-mep-routing-offset", "fire-solve-convergence", "fire-test-validation-memo", "heat-rejection-life-cycle-cost", "les-mesh-resolution"],
  ["eor-review-corrections", "roof-deck-design", "seismic-diaphragm-shear", "wind-diaphragm-shear"],
];
export const tasks = taskGroups.flatMap((ids, i) => ids.map(id => ({id, domain: domains[i]})));

export const chapters = [
  {
    id: "research", title: "Research & admission", tag: "Decision loop",
    description: "Turn a score signal into one testable intervention and an explicit admission decision.",
    steps: [
      {id: "characterize-gate", title: "Characterize the 40/60 gate cliff", report: "unverified", needs: [], text: "Separate the eligibility gate from the normalized score. Record an independent verdict before interpreting a gain as admission."},
      {id: "freeze-paired-run", title: "Freeze the candidate and matched control", report: "planned", needs: ["characterize-gate", "h7-readiness"], text: "Pin the evaluation conditions before making any claim that a change improved the harness."},
      {id: "review-promotion", title: "Review before promoting", report: "planned", needs: ["freeze-paired-run", "record-gate-review", "pilot-coverage"], text: "A score, a package check, and a mentor verdict answer different questions. Review them independently before deciding."},
    ],
  },
  {
    id: "harness", title: "Harness development", tag: "Experiment loop",
    description: "Keep Stock Hermes and the ghcp Wind Tunnel comparable without mixing exploratory and matched claims.",
    steps: [
      {id: "stock-hermes", title: "Stock Hermes · H0–H7", report: "complete", needs: [], text: "The public ledger retains H0, H4, H5, and H6 tagged results. Untagged history is not used to fill H1–H3."},
      {id: "wind-tunnel", title: "ghcp Wind Tunnel · v1–v7", report: "complete", needs: [], text: "Published measurements are scoped to observed development tasks. Version tags are not promotion decisions."},
      {id: "h7-readiness", title: "Check the H7 package", report: "unverified", needs: ["stock-hermes"], text: "Package structure is checked separately from candidate freeze, evaluator admission, and an H7 score."},
    ],
  },
  {
    id: "mentor", title: "Principal Engineer Mentor", tag: "Review loop",
    description: "Use four independent professional verdicts instead of conflating delivery, method, margin, and authority.",
    steps: [
      {id: "mentor-fixtures", title: "Qualify the mentor fixtures", report: "complete", needs: [], text: "Fixture checks span Roof, Heat, Hall, Wind, MV, Site, and Capacity. This is validation of review tools, not benchmark credit."},
      {id: "record-gate-review", title: "Record the independent gate review", report: "planned", needs: ["mentor-fixtures", "characterize-gate"], text: "Keep report fidelity, method applicability, physical margin, and authority traceability independent."},
    ],
  },
  {
    id: "vault", title: "Knowledge Vault", tag: "Ten streams",
    description: "Index reusable engineering knowledge, and distinguish cataloging from release or runtime ingestion.",
    steps: [
      {id: "vault-inventory", title: "Reconcile the current inventory", report: "complete", needs: [], text: "The public inventory records documentary coverage, not runtime adoption or verified transfer."},
      {id: "vault-catalog", title: "Curate ten workstreams", report: "planned", needs: ["vault-inventory"], text: "Maintain the ten-track catalog without treating the presence of a directory as completion."},
    ],
  },
  {
    id: "coverage", title: "Development coverage", tag: "29-task register",
    description: "Start from the full dev set; distinguish pilot measurements, controls without a pilot, and no score.",
    steps: [
      {id: "dev-register", title: "Index all 29 development tasks", report: "complete", needs: [], text: "Only official public task slugs and disciplines are published. Use the register to find missing evidence."},
      {id: "pilot-coverage", title: "Choose the next uncovered discipline", report: "planned", needs: ["dev-register", "wind-tunnel"], text: "Prioritize a real coverage gap after a matched control and a gate question are defined."},
    ],
  },
];

export const streams = [
  "Reference tables & solvers", "Engineering judgment & curricula",
  "Structures, ground & water", "Thermal, HVAC & process", "Electrical, power & visual",
  "CAD, BIM & geometry", "CFD, FEA & numerical methods", "Documents & drawings",
  "Optimization & search", "Spreadsheets",
];
export const nodeIds = new Set(chapters.flatMap(chapter => chapter.steps.map(step => step.id)));
export const taskIds = new Set(tasks.map(task => task.id));
