function step(id, title, role, needs, input, output, text, source, options = {}) {
  return {id, title, needs, text, report: "planned", session: {role, input, output, source}, ...options};
}

export const factory = {
  harness: {
    lanes: [
      {label: "Intake", steps: [
        step("wt-intake", "Select an open probe slice", "Coordinator", [], "Approved anchor and open-wave roster", "Cross-discipline probe brief and blind-intake lock",
          "Choose an anchor or eligible open-wave case, state the hypothesis, and lock score-blind pre-score self-interview artifacts before diagnostic intake. Fresh waves must complete blind scoring and station taint accounting first; never route a sealed holdout into discovery.", "Task ring matrix"),
      ]},
      {label: "Isolated execution", steps: [
        step("wt-probe-solve", "Run an isolated solver probe", "Isolated Solver", ["wt-intake"], "Probe brief and pinned runner configuration", "Score-stripped safe bundle and blind pre-score self-interview",
          "Execute from a clean task environment, capture a score-blind pre-score self-interview before score reveal, and export only a station-approved score-stripped safe bundle. Never inspect raw trial directories, evaluator tests, verifiers, canaries, or protected traces.", "Run inventory"),
      ]},
      {label: "Parallel forensic sessions", steps: [
        step("wt-saved-byte-audit", "Reopen the saved deliverables", "Artifact Forensics", ["wt-probe-solve"], "Score-stripped safe bundle and saved native files", "Trajectory, attention-drift, and byte-level forensic audit",
          "Audit score-stripped safe bundles for trajectory and attention-drift forensics—unread static prose, error-loop onset, context bloat, and late unverified writes—while reopening workbooks, world-frame geometry, and rendered drawings to verify saved bytes rather than solver claims.", "Open-run artifacts stay local"),
        step("wt-4verdict-redpen", "Review the engineering claim independently", "Cold-Eyes Mentor", ["wt-probe-solve"], "Open deliverable, primary-source contract, and blind self-interview", "Independent Mentor verdicts and calibration gap",
          "Audit report fidelity, method applicability, physical margin across bounded multi-case code envelopes, and formal authority holds on missing or corrupted primary inputs—comparing cold-eyes verdicts against the solver's blind pre-score self-interview.", "Factory workflow"),
      ]},
      {label: "Synthesis", steps: [
        step("wt-cliff-reconcile", "Reconcile the score and gate", "Synthesis", ["wt-saved-byte-audit", "wt-4verdict-redpen"], "Frozen pre-score interview, forensic notes, and station-gated score summary", "Calibrated gate blocker or explicit unknown",
          "After freezing pre-score assessments, calibrate trajectory drift and byte defects against the station-gated official outcome. Keep gate verdicts separate from scores and record unverified gate states as unknown rather than inferring them.", "Run inventory"),
      ]},
      {label: "Transfer filter", steps: [
        step("wt-bitter-lesson-filter", "Filter for transferable mechanisms", "Architect Gate", ["wt-cliff-reconcile"], "Calibrated trajectory and byte-forensic findings", "Reusable thinking or verification mechanism with case details removed",
          "Strip case-specific nouns, numeric values, and file paths. Keep only domain-general context-hygiene, contract-handoff, or deterministic verification mechanisms; drop one-off patches and static lookup tables.", "Factory workflow"),
      ]},
      {label: "Cycle decision", steps: [
        step("wt-next-probe", "Hand off the failure brief", "Cycle Decision", ["wt-bitter-lesson-filter"], "Transferable failure mechanism", "Case-Free Failure Brief",
          "Deliver the case-free trajectory and artifact failure brief to Loop 2 for synthetic stress design, then return to intake for the next eligible open probe.", "Factory workflow"),
      ]},
    ],
    feedback: {from: "wt-next-probe", to: "wt-intake", label: "Inner Loop · Next eligible probe"},
  },
  mentor: {
    lanes: [
      {label: "Intake", steps: [
        step("syn-intake", "Specify a synthetic engineering case", "Mentor Lead", ["wt-next-probe"], "Case-Free Failure Brief", "Cost-gated synthetic spec and context-rot stress design",
          "Design standalone problems across a cost-gated diagnostic funnel—from fast intake and micro-solve checks to multi-document context-rot and cold-handoff stress rooms with high-distractor packets, late addenda, non-governing case flips, and formal authority holds on missing or corrupted primary inputs. Exclude all benchmark prompts, identifiers, and evaluator logic.", "Fictional suite receipt"),
      ]},
      {label: "Parallel fixture authors", steps: [
        step("syn-build-clean", "Build the clean reference", "Fixture Author A", ["syn-intake"], "Cost-gated synthetic spec", "Compliant multi-case reference package",
          "Build a clean reference package that closes every active addendum across the bounded multi-case code envelope, records required formal authority holds when primary inputs are missing or corrupted, and passes deterministic byte and geometry checks.", "Fictional suite receipt"),
        step("syn-build-mutant", "Seed one failure", "Fixture Author B", ["syn-intake"], "Cost-gated synthetic spec", "Single-defect drift or byte mutant",
          "Seed a single target failure—such as superseded-sheet anchoring, a missed non-governing flip, silent guessing across a corrupted authority input, a broken handoff summary, or stale workbook and solid-port bytes—that a calibrated verifier must reject for the intended reason.", "Fictional suite receipt"),
        step("syn-build-alt", "Build a valid alternative", "Fixture Author C", ["syn-intake"], "Cost-gated synthetic spec", "Distinct compliant engineering design",
          "Satisfy the same governing envelope and deliverable contract through an independent engineering topology or catalog route so the synthetic gate rewards sound physics and optimization rather than one memorized path.", "Fictional suite receipt"),
      ]},
      {label: "Join the fixtures", steps: [
        step("syn-verifier-export", "Export the verifier and blind prompt", "Verifier Session", ["syn-build-clean", "syn-build-mutant", "syn-build-alt"], "Clean, mutant, and valid-alternative fixtures", "Task-neutral verifier, stress room prompt, and fail-closed telemetry checks",
          "Export standalone room prompts separately from expected verdicts and pair deterministic deliverable checks with fail-closed telemetry verification—requiring measured parent context bounds and independent cold-eyes reads of primary sources and final saved bytes.", "Fictional suite receipt"),
      ]},
      {label: "Discrimination check", steps: [
        step("syn-discrimination-gate", "Verify the synthetic gate", "Automated Gate", ["syn-verifier-export"], "Clean, mutant, and alternative packages", "Zero-false-positive discrimination receipt",
          "Require every clean reference and valid alternative to pass and every seeded mutant to fail offline before any live model spend. Fixture discrimination qualifies the synthetic gate itself, never claiming benchmark transfer on its own.", "gate_report.json", {receipt: "synthetic"}),
      ]},
      {label: "Leakage check", steps: [
        step("syn-leakage-lock", "Audit for benchmark leakage", "Audit Gate", ["syn-discrimination-gate"], "Synthetic fixture, stress room, and prompt bundle", "Leakage audit receipt",
          "Scan prompts, distractor documents, and verifiers against known dev-task slugs, sealed identifiers, and private terms. Publish only aggregate counts and zero-match status, never the guarded term list.", "leakage_report.json", {receipt: "leakage"}),
      ]},
      {label: "Cycle decision", steps: [
        step("syn-calibrate-loop", "Publish the fictional benchmark", "Cycle Decision", ["syn-leakage-lock"], "Verified synthetic discrimination and leakage receipts", "Cost-gated synthetic funnel for candidate falsification",
          "Release the offline gate, fast intake checks, and multi-document context-rot stress rooms to Loop 3 so weak ideas fail cheaply before benchmark spend. If candidates tie on micro-cases, escalate distractor depth and cold-handoff rigor without touching the sealed holdout.", "Factory workflow"),
      ]},
    ],
    feedback: {from: "syn-calibrate-loop", to: "syn-intake", label: "Inner Loop · Escalate stress rooms after ties"},
  },
  vault: {
    lanes: [
      {label: "Intake", steps: [
        step("distill-hypothesis", "Formulate a single-lever hypothesis", "Architect", ["syn-calibrate-loop"], "Cost-gated synthetic funnel, primary-source dossier, and pinned incumbent", "One falsifiable subtraction, contract, or verifier hypothesis",
          "Keep the incumbent frozen and ground any change in authoritative primary sources rather than model memory. Isolate a single lever—smallest-viable-harness subtraction, clean-context thread contracts, or a portable verifier—and state the exact metric that falsifies it.", "Run inventory"),
      ]},
      {label: "Component lanes · choose one", steps: [
        step("distill-mindset", "Distill clean-context contracts and mindset", "Prompt & Context Lane", ["distill-hypothesis"], "One approved context-hygiene or mindset hypothesis", "Compact externalized-contract and cold-rival guidance",
          "Favor smallest-viable-harness subtraction over procedural bloat: externalize primary-source obligations into compact disk contracts, separate bounded multi-case envelope search from formal authority holds, and require a fresh-context adversarial check against primary files and saved bytes.", "Factory workflow"),
        step("distill-kb-v2", "Prune prose to compact failure-trap checklists", "Knowledge Subtraction Lane", ["distill-hypothesis"], "Primary-source dossier and corpus audit", "Compact failure-trap checklists or zero-prose ablation",
          "Strip unread static textbook derivations that dilute attention and anchor solvers on generic defaults. Retain only high-signal failure-trap checklists—datum signs, gross-versus-net deductions, applicability bounds, and conservative rounding—and test lean checklists against zero-prose ablations.", "Factory workflow"),
        step("distill-pe-toolkit", "Harden harness-agnostic CLI verifiers", "Portable Tooling Lane", ["distill-hypothesis"], "One deterministic byte or geometry verification hypothesis", "Self-tested harness-agnostic CLI verifier",
          "Package deterministic workbook recalculation, world-frame solid-port geometry, document extraction, and discrete envelope search as harness-agnostic CLI verifiers portable across agent runtimes. Eliminate false-pass syntax shortcuts and verify clean execution under read-only root filesystems.", "Factory workflow"),
      ]},
      {label: "Build and verify", steps: [
        step("distill-package-build", "Build a pinned candidate", "Build Session", ["distill-mindset", "distill-kb-v2", "distill-pe-toolkit"], "The one chosen component change and primary-source reflection", "Immutable candidate commit, image digest, and admission receipt",
          "Verify single-lane scope isolation, read-only mount safety, anti-bloat word caps, and zero benchmark leakage. Pin both the exact commit and container image digest; an unbuilt or shared commit cannot enter an ablation.", "Factory workflow", {join: "one"}),
      ]},
      {label: "Matched comparison & red-team audit", steps: [
        step("distill-fictional-ab", "Compare candidate against incumbent on synthetic stress rooms", "Offline & Funnel Runner", ["distill-package-build"], "Pinned candidate, pinned incumbent, and cost-gated synthetic rooms", "Matched funnel pass rate, parent context peak, and cold-read telemetry",
          "Run matched controls and candidates across micro-cases and high-distractor context-rot rooms. Measure deliverable closure, parent prompt-context reduction, subagent deadline safety, and verified cold primary-source reads without claiming simulated estimates as live proof.", "Fictional suite receipt"),
        step("distill-ergonomics", "Run independent adversarial red-team sign-off", "Adversarial Red Team", ["distill-package-build"], "Candidate diff, synthetic telemetry, and failure pre-mortem", "Independent red-team clearance or block verdict",
          "Require independent adversarial red-team sign-off before benchmark spend: challenge weakest assumptions and audit for telephone-game handoff loss, subagent timeout risk, silent false-pass verifiers, and category drift. Any unresolved false pass or missing runtime telemetry blocks promotion.", "Factory workflow"),
      ]},
      {label: "Cycle decision", steps: [
        step("distill-prune-gate", "Prune ties; advance verified wins", "Prune / Advance Gate", ["distill-fictional-ab", "distill-ergonomics"], "Matched stress-room comparison and adversarial red-team verdict", "Cleared candidate or immediate revert",
          "Delete edits that tie, inflate context or latency, or fail adversarial red-team review—keeping the smallest harness that earns a measured synthetic win. Only candidates clearing both funnel metrics and red-team sign-off advance to Station 4.", "Factory workflow"),
      ]},
    ],
    feedback: {from: "distill-prune-gate", to: "distill-hypothesis", label: "Inner Loop · Revert ties and retry"},
  },
  research: {
    lanes: [
      {label: "Release intake", steps: [
        step("eval-preflight", "Pin matched revisions and runtime boundary parity", "Automated Guard", ["distill-prune-gate", "dev-register"], "Pinned commits and image digests, roster digest, and red-team clearance", "Preflight and boundary-parity receipt for one authorized ring",
          "Pin exact solver commits, container digests, model routes, and spend caps; verify metadata-endpoint network denial and host-only credential leases. Any portable runtime challenger must prove container execution, tool-relay isolation, usage accounting, and reopened byte parity offline before matched admission.", "Evaluation preflight"),
      ]},
      {label: "Parallel open-ring runner lanes", steps: [
        step("eval-stage-a1-anchors", "Anchor Ring", "Anchor Runner", ["eval-preflight"], "Matched candidate and incumbent on approved anchors", "Paired replicate ledger and frozen pre-score interview receipts",
          "Advance one ring at a time on approved anchors using paired replicates. Freeze read-only pre-score self-interview receipts before score calibration, check non-inferiority on cliff families, and suppress partial active-run scores until the run completes.", "Task ring matrix"),
        step("eval-stage-a2-waves", "Calibration Wave Ring", "Calibration Runner", ["eval-preflight"], "Matched candidate and incumbent on one authorized calibration wave", "First-shot matched ledger and taint-logged safe exports",
          "Run a fresh calibration wave only after anchor clearance and never retry a consumed first shot. Freeze blind pre-score receipts before revealing paired scores; export post-score open-wave safe bundles only through the station taint ledger.", "Task ring matrix"),
      ]},
      {label: "Promotion & projection check", steps: [
        step("eval-rc-gate", "Verify fail-closed projection and promotion gate", "Promotion & Projection Gate", ["eval-stage-a1-anchors", "eval-stage-a2-waves"], "Completed open-ring ledgers and read-only calibration receipts", "Approved safe projection and exact-commit promotion verdict",
          "Enforce fail-closed release projection: never traverse raw evaluator outputs, withhold scores on running or unapproved runs, and require verified pre-score and post-score receipts before publishing diffs. Promote only the exact commit in a positive paired verdict across mean, median, and trimmed mean.", "Factory workflow"),
      ]},
      {label: "Sealed boundary", steps: [
        step("eval-stage-b-holdout", "Sealed Holdout Ring", "Guarded Runner", ["eval-rc-gate"], "Promoted release candidate and pinned sealed roster", "Aggregate numeric score only",
          "Require explicit holdout authorization after open-ring promotion. Never open task prompts, workspaces, per-task scores, or traces, and route zero information back to discovery or tuning.", "Holdout policy", {guarded: true}),
      ]},
      {label: "Score-only review", steps: [
        step("eval-score-only-review", "Review the aggregate result", "Score-only Reviewer", ["eval-stage-b-holdout"], "Aggregate holdout score and open-ring promotion receipt", "Freeze or stop decision",
          "Decide strictly from the aggregate holdout score and pre-committed release threshold. A holdout miss halts promotion without authorizing inspection, adaptation, or sealed retries.", "Holdout policy", {guarded: true}),
      ]},
      {label: "Release freeze", steps: [
        step("eval-stage-c-freeze", "Freeze the verified release package", "Release Builder", ["eval-score-only-review"], "Approved pinned package, manifest digest, and cleared public diff", "Immutable release archive and reviewed public projection",
          "Archive the exact promoted commit and manifest digest, review the allowlisted public projection diff using only the repo-scoped deploy key, and keep private ledgers, unapproved scores, and sealed details out of every published surface.", "Release validation"),
      ]},
    ],
    feedback: {from: "eval-stage-a2-waves", to: "wt-intake", label: "Post-score open-wave feedback → Loop 1"},
  },
};
