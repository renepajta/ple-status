function step(id, title, role, needs, input, output, text, source, options = {}) {
  return {id, title, needs, text, report: "planned", session: {role, input, output, source}, ...options};
}

export const factory = {
  harness: {
    lanes: [
      {label: "Intake", steps: [
        step("wt-intake", "Select an open probe slice", "Coordinator", [], "Approved anchor and open-wave roster", "Cross-discipline probe brief",
          "Choose an anchor or eligible open-wave case and state the hypothesis. Fresh waves must score blind before diagnostic intake. Never route a sealed holdout into discovery.", "Task ring matrix"),
      ]},
      {label: "Isolated execution", steps: [
        step("wt-probe-solve", "Run an isolated solver probe", "Isolated Solver", ["wt-intake"], "Probe brief and pinned runner configuration", "Saved deliverables and official result summary",
          "Start from a clean task environment and record the solver configuration. Read only the official result; never inspect evaluator tests, verifiers, canaries, or protected traces.", "Run inventory"),
      ]},
      {label: "Parallel forensic sessions", steps: [
        step("wt-saved-byte-audit", "Reopen the saved deliverables", "Artifact Forensics", ["wt-probe-solve"], "Saved native files from an open probe", "Byte-level audit with reproducible observations",
          "Reopen the exported files independently. Check formula caches in workbooks, inspect geometry for clearance and connectivity, and review rendered drawings for legibility. Verify the saved bytes, not solver claims.", "Open-run artifacts stay local"),
        step("wt-4verdict-redpen", "Review the engineering claim independently", "Cold-Eyes Mentor", ["wt-probe-solve"], "Open deliverable and its engineering claim", "Independent Mentor verdicts",
          "Review report fidelity, method applicability, physical margin, and authority traceability independently of the solver narrative.", "Factory workflow"),
      ]},
      {label: "Synthesis", steps: [
        step("wt-cliff-reconcile", "Reconcile the score and gate", "Synthesis", ["wt-saved-byte-audit", "wt-4verdict-redpen"], "Official result and both forensic notes", "Gate blocker or explicit unknown",
          "Compare the forensic observations with the official gate verdict separately from the score. If no verdict was reported, record it as unknown rather than inferring it from a score.", "Run inventory"),
      ]},
      {label: "Transfer filter", steps: [
        step("wt-bitter-lesson-filter", "Filter for transferable mechanisms", "Architect Gate", ["wt-cliff-reconcile"], "Reconciled open-case findings", "Reusable mechanism with case details removed",
          "Strip case-specific nouns, values, and file specifics. Drop one-off quirks and any finding that does not transfer beyond its original task.", "Factory workflow"),
      ]},
      {label: "Cycle decision", steps: [
        step("wt-next-probe", "Hand off the failure brief", "Cycle Decision", ["wt-bitter-lesson-filter"], "Transferable mechanism", "Case-Free Failure Brief",
          "Send the case-free brief to Loop 2. Return to intake for the next eligible probe.", "Factory workflow"),
      ]},
    ],
    feedback: {from: "wt-next-probe", to: "wt-intake", label: "Inner Loop · Next eligible probe"},
  },
  mentor: {
    lanes: [
      {label: "Intake", steps: [
        step("syn-intake", "Specify a synthetic engineering case", "Mentor Lead", ["wt-next-probe"], "Case-Free Failure Brief", "Fictional spec and measurable invariant",
          "Author a standalone problem around the failure class. No benchmark identifiers, prompt text, artifacts, or evaluator logic may enter the spec.", "Fictional suite receipt"),
      ]},
      {label: "Parallel fixture authors", steps: [
        step("syn-build-clean", "Build the clean reference", "Fixture Author A", ["syn-intake"], "Fictional spec", "Compliant reference package",
          "Build a minimal reference that meets the invariant and should pass the verifier.", "Fictional suite receipt"),
        step("syn-build-mutant", "Seed one failure", "Fixture Author B", ["syn-intake"], "Fictional spec", "Single-defect mutant",
          "Reproduce only the target mechanism. A correct verifier must reject it for the intended reason.", "Fictional suite receipt"),
        step("syn-build-alt", "Build a valid alternative", "Fixture Author C", ["syn-intake"], "Fictional spec", "Distinct compliant design",
          "Meet the same requirement using a different engineering choice. It must pass so the gate does not enforce one preferred solution.", "Fictional suite receipt"),
      ]},
      {label: "Join the fixtures", steps: [
        step("syn-verifier-export", "Export the verifier and blind prompt", "Verifier Session", ["syn-build-clean", "syn-build-mutant", "syn-build-alt"], "Clean, mutant, and valid-alternative fixtures", "Task-neutral verifier and standalone solver prompt",
          "Check the shared invariant. Export a solver prompt separately from expected verdicts and fixture keys.", "Fictional suite receipt"),
      ]},
      {label: "Discrimination check", steps: [
        step("syn-discrimination-gate", "Verify the synthetic gate", "Automated Gate", ["syn-verifier-export"], "Clean, mutant, and alternative packages", "Discrimination receipt",
          "Require all clean and valid alternatives to pass and all mutants to fail. Run the gate offline and fast enough for repeated checks. The measured result applies only to the fictional fixture set.", "gate_report.json", {receipt: "synthetic"}),
      ]},
      {label: "Leakage check", steps: [
        step("syn-leakage-lock", "Audit for benchmark leakage", "Audit Gate", ["syn-discrimination-gate"], "Fictional fixture and prompt bundle", "Leakage audit receipt",
          "Scan the package for known dev-task IDs and private terms. Record only counts and outcome, never the pattern list or matches.", "leakage_report.json", {receipt: "leakage"}),
      ]},
      {label: "Cycle decision", steps: [
        step("syn-calibrate-loop", "Publish the fictional benchmark", "Cycle Decision", ["syn-leakage-lock"], "Verified synthetic and leakage receipts", "Fictional benchmark for candidate comparison",
          "Send the verifier and standalone prompts to Loop 3. If candidates tie, use a harder fictional problem and return to intake. Do not adapt to the sealed holdout.", "Factory workflow"),
      ]},
    ],
    feedback: {from: "syn-calibrate-loop", to: "syn-intake", label: "Inner Loop · Calibrate after ties"},
  },
  vault: {
    lanes: [
      {label: "Intake", steps: [
        step("distill-hypothesis", "Formulate a single-lever hypothesis", "Architect", ["syn-calibrate-loop"], "Synthetic benchmark and pinned incumbent baseline", "One transferable hypothesis",
          "Keep the incumbent baseline unchanged. Choose one component lane and name the improvement you expect to measure. Do not combine changes.", "Run inventory"),
      ]},
      {label: "Component lanes · choose one", steps: [
        step("distill-mindset", "Distill core engineering mindset", "Prompt Lane", ["distill-hypothesis"], "One approved mindset hypothesis", "Concise, reusable solver guidance",
          "Keep only guidance that improves a repeatable engineering decision. Remove task-specific cues, redundant rules, and instructions that inflate turns.", "Factory workflow"),
        step("distill-kb-v2", "Curate model-selection and failure-trap chapters", "Knowledge Lane", ["distill-hypothesis"], "General failure class and corpus inventory", "Deduplicated chapters with a concise index",
          "Keep the trap, governing model, and verification together. Test retrieval against representative queries and keep the broader catalog separate from the solver package. Do not patch in task-specific tables.", "Factory workflow"),
        step("distill-pe-toolkit", "Maintain consolidated mechanical verifiers", "Tooling Lane", ["distill-hypothesis"], "One mechanical verification hypothesis", "A self-tested verifier improvement",
          "Check tool ergonomics with the runtime solver: unambiguous calls, usable outputs, and no misuse. Do not add a new tool merely to cover a one-off case.", "Factory workflow"),
      ]},
      {label: "Build and verify", steps: [
        step("distill-package-build", "Build a pinned candidate", "Build Session", ["distill-mindset", "distill-kb-v2", "distill-pe-toolkit"], "The one chosen component change", "Validated candidate and immutable revision",
          "Mount the corpus read-only, validate the kit, pin the revision, and confirm zero leakage. The incoming branches are one-of choices.", "Factory workflow", {join: "one"}),
      ]},
      {label: "Matched comparison", steps: [
        step("distill-fictional-ab", "Compare candidate against incumbent on synthetic cases", "Offline Runner", ["distill-package-build"], "Pinned candidate, pinned incumbent, and standalone synthetic prompts", "Matched score and turn/time comparison",
          "Run the same synthetic cases under the same conditions. Record score difference, turns, timeouts, and misuse separately from official benchmark outcomes.", "Fictional suite receipt"),
        step("distill-ergonomics", "Check tool use and retrieval", "Cold-Eyes Reviewer", ["distill-package-build"], "Candidate tool and retrieval observations", "Independent ergonomics verdict",
          "When retrieval changes, measure whether the right guidance surfaces on a representative query set. Check for tool misuse, excess turns, and new timeouts.", "Factory workflow"),
      ]},
      {label: "Cycle decision", steps: [
        step("distill-prune-gate", "Prune ties; advance wins", "Prune / Advance Gate", ["distill-fictional-ab", "distill-ergonomics"], "Matched comparison and ergonomics verdict", "Pinned candidate or revert decision",
          "Revert a tie or turn bloat and return to the hypothesis. Only a clear fictional win without an ergonomics regression advances to Station 4.", "Factory workflow"),
      ]},
    ],
    feedback: {from: "distill-prune-gate", to: "distill-hypothesis", label: "Inner Loop · Revert ties and retry"},
  },
  research: {
    lanes: [
      {label: "Release intake", steps: [
        step("eval-preflight", "Pin the matched comparison and verify guards", "Automated Guard", ["distill-prune-gate", "dev-register"], "Candidate and incumbent revisions, approved roster, manifest, and synthetic receipt", "Preflight receipt for allowed stages",
          "Pin both solver revisions and the evaluator parameters. Verify the roster digest, holdout guard, manifest, and synthetic receipt. A provisional roster is for planning, not execution.", "Evaluation preflight"),
      ]},
      {label: "Parallel open-ring runner lanes", steps: [
        step("eval-stage-a1-anchors", "Anchor Ring", "Anchor Runner", ["eval-preflight"], "Candidate and incumbent on approved anchors", "Paired scores and allowed anchor diagnostics",
          "Run matched comparisons on approved anchors. Check score changes and known regressions; treat gate verdicts as separate evidence.", "Task ring matrix"),
        step("eval-stage-a2-waves", "Calibration Wave Ring", "Calibration Runner", ["eval-preflight"], "Candidate and incumbent on a fresh calibration wave", "First-shot matched score and post-score eligible misses",
          "Score each fresh wave blind before examining misses. Only after scoring may eligible open-wave misses route back to discovery for the next candidate.", "Task ring matrix"),
      ]},
      {label: "Promotion check", steps: [
        step("eval-rc-gate", "Decide whether to promote", "Promotion Check", ["eval-stage-a1-anchors", "eval-stage-a2-waves"], "Anchor and fresh-wave comparisons", "Go/no-go release-candidate decision",
          "Require a net improvement across both open rings without material regressions. Record a no-go separately from a holdout decision.", "Factory workflow"),
      ]},
      {label: "Sealed boundary", steps: [
        step("eval-stage-b-holdout", "Sealed Holdout Ring", "Guarded Runner", ["eval-rc-gate"], "Approved major release candidate and pinned sealed roster", "Aggregate numeric score only",
          "Require explicit holdout authorization. Do not inspect prompts, workspaces, task-level results, or traces. No results feed discovery.", "Holdout policy", {guarded: true}),
      ]},
      {label: "Score-only review", steps: [
        step("eval-score-only-review", "Review the aggregate result", "Score-only Reviewer", ["eval-stage-b-holdout"], "Aggregate holdout score", "Freeze or stop decision",
          "Use only the aggregate score and the release criterion. A no-go stops promotion; it does not authorize diagnosis, adaptation, or a retry based on sealed tasks.", "Holdout policy", {guarded: true}),
      ]},
      {label: "Release freeze", steps: [
        step("eval-stage-c-freeze", "Freeze the verified release package", "Release Builder", ["eval-score-only-review"], "Approved pinned kit and manifest", "Immutable release archive",
          "Export the approved package, validate the kit, verify the manifest digest, and archive the pinned release. Keep sealed details out of the evidence summary.", "Release validation"),
      ]},
    ],
    feedback: {from: "eval-stage-a2-waves", to: "wt-intake", label: "Post-score open-wave feedback → Loop 1"},
  },
};
