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
        step("wt-probe-solve", "Run a clean Harbor probe", "Isolated Solver · D16", ["wt-intake"], "Probe brief and pinned runner configuration", "Saved deliverables and official result summary",
          "Use the D16 runner with a clean task environment. Use the official evaluator as a black box; no tests, verifiers, canaries, or protected traces.", "Run inventory"),
      ]},
      {label: "Parallel forensic sessions", steps: [
        step("wt-saved-byte-audit", "Reopen the saved deliverables", "Artifact Forensics", ["wt-probe-solve"], "Saved native files from an open probe", "Byte-level audit with reproducible observations",
          "For workbooks, reopen the saved Calc cache. For geometry, inspect IFC solids with geom.iterate and review DXF checkprint PNGs. Evaluate the exported bytes, not solver claims.", "Open-run artifacts stay local"),
        step("wt-4verdict-redpen", "Apply the independent red pen", "Cold-Eyes Mentor", ["wt-probe-solve"], "Open deliverable and its engineering claim", "Four separate Mentor verdicts",
          "Review report fidelity, method applicability, physical margin, and authority traceability independently of the solver narrative.", "Existing Mentor fixture baseline"),
      ]},
      {label: "Synthesis", steps: [
        step("wt-cliff-reconcile", "Reconcile the score and gate", "Synthesis", ["wt-saved-byte-audit", "wt-4verdict-redpen"], "Official result and both forensic notes", "Gate blocker or explicit unknown",
          "When an official gate verdict exists, reconcile it separately from the normalized score (0.4p + 0.6 × G × O′). Do not infer G from the score alone.", "40/60 gate note"),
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
        step("syn-intake", "Specify a fictional room", "Mentor Lead", ["wt-next-probe"], "Case-Free Failure Brief", "Fictional spec and measurable invariant",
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
        step("syn-verifier-export", "Export the verifier and blind prompt", "Verifier Session", ["syn-build-clean", "syn-build-mutant", "syn-build-alt"], "Three fictional packages", "Task-neutral verifier and standalone solver prompt",
          "Check the shared invariant. Export a solver prompt separately from expected verdicts and fixture keys.", "Fictional suite receipt"),
      ]},
      {label: "Discrimination check", steps: [
        step("syn-discrimination-gate", "Verify all three variants", "Automated Gate", ["syn-verifier-export"], "Clean, mutant, and alternative packages", "Discrimination receipt",
          "Require all clean and valid alternatives to pass and all mutants to fail. The measured result applies only to the fictional fixture set.", "gate_report.json", {receipt: "synthetic"}),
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
        step("distill-hypothesis", "Choose one lever on H6", "Architect", ["syn-calibrate-loop"], "Fictional benchmark and 600-second H6 baseline", "One transferable hypothesis",
          "Keep H6 as the quiet control. Pick exactly one lever for the candidate; the three component lanes are alternatives, not three changes to combine.", "Stock Hermes release history"),
      ]},
      {label: "Component lanes · choose one", steps: [
        step("distill-mindset", "Distill the five reflexes", "Prompt Lane", ["distill-hypothesis"], "One approved mindset hypothesis", "SOUL.md proposal of at most 300 words",
          "Keep five reusable engineering reflexes. Remove task-specific cues, redundant rules, and instructions that inflate turns.", "Factory workflow"),
        step("distill-kb-v2", "Prune the knowledge chapters", "Knowledge Lane", ["distill-hypothesis"], "General failure class and corpus inventory", "About 35 deduplicated chapters and a brief TOC",
          "Keep trap, governing model, and verification together. Keep the TOC at 50 lines or fewer, use a universal constants sheet, and test at least 90% Top-3 retrieval. No static task-specific table patches.", "Vault inventory"),
        step("distill-pe-toolkit", "Consolidate five mechanical verifiers", "Tooling Lane", ["distill-hypothesis"], "One mechanical verification hypothesis", "Self-tested extract, workbook, checkprint, optimize, or vv improvement",
          "Exercise tool ergonomics with Anthropic: unambiguous calls, usable outputs, and no misuse. Do not add a new runtime tool merely to cover a one-off case.", "Factory workflow"),
      ]},
      {label: "Build and verify", steps: [
        step("distill-package-build", "Build a pinned candidate", "Build Session", ["distill-mindset", "distill-kb-v2", "distill-pe-toolkit"], "The one chosen component change", "Validated candidate and Git SHA",
          "Mount the corpus read-only, validate the kit, pin the commit, and confirm zero leakage. The incoming branches are one-of choices.", "H7 package check", {join: "one"}),
      ]},
      {label: "Matched comparison", steps: [
        step("distill-fictional-ab", "Compare with H6 on fictional tasks", "Offline Runner", ["distill-package-build"], "Pinned candidate, H6, and standalone fictional prompts", "Matched score and turn/time comparison",
          "Run the same fictional cases for both arms. Record the score difference, turns, timeouts, and any tool misuse, separate from PLE evaluator scores.", "Fictional suite receipt"),
        step("distill-ergonomics", "Check tool use and retrieval", "Cold-Eyes Reviewer", ["distill-package-build"], "Candidate tool and retrieval observations", "Independent ergonomics verdict",
          "Check Top-3 retrieval on 30 queries when applicable, no tool misuse, and no new excessive turns or timeouts.", "Factory workflow"),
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
        step("eval-preflight", "Verify the pin and execution guards", "Automated Guard", ["distill-prune-gate"], "Pinned candidate, official rings, manifest, and green synthetic receipt", "Preflight receipt for allowed stages",
          "Verify the official roster digest, holdout guard, manifest, and synthetic receipt. A provisional roster is for planning, not execution.", "Factory preflight.py and rings.sha256"),
      ]},
      {label: "Parallel Stage A runner lanes", steps: [
        step("eval-stage-a1-anchors", "A1 · Match on cliff anchors", "Runner Batch A", ["eval-preflight"], "Candidate and H6 on the anchor ring", "Paired scores and allowed anchor diagnostics",
          "Run a matched subset of the eight anchors on the D16 runner. Check score differences, known cliffs, and regressions without inventing a gate verdict.", "Task ring matrix"),
        step("eval-stage-a2-waves", "A2 · Score fresh waves blind", "Runner Batch B", ["eval-preflight"], "Candidate and H6 on a fresh open wave", "First-shot matched score and post-score eligible misses",
          "Score waves of three or four blind first. Only after scoring may open-wave misses route back to Loop 1 for the next candidate.", "Task ring matrix"),
      ]},
      {label: "Promotion check", steps: [
        step("eval-rc-gate", "Decide whether to promote", "Promotion Check", ["eval-stage-a1-anchors", "eval-stage-a2-waves"], "Anchor and fresh-wave comparisons", "Go/no-go release-candidate decision",
          "Require positive net score change across both Stage A rings without material regressions. Record a no-go separately from a holdout decision.", "Factory workflow"),
      ]},
      {label: "Sealed boundary", steps: [
        step("eval-stage-b-holdout", "B · Run the sealed blind holdout", "Guarded Runner", ["eval-rc-gate"], "Approved major release candidate and pinned sealed roster", "Aggregate numeric score only",
          "Use explicit --confirm-sealed-holdout approval. Do not inspect prompts, workspaces, task-level results, or traces. No results feed discovery.", "guard_holdout.py", {guarded: true}),
      ]},
      {label: "Score-only review", steps: [
        step("eval-score-only-review", "Review the aggregate result", "Score-only Reviewer", ["eval-stage-b-holdout"], "Aggregate holdout score", "Freeze or stop decision",
          "Use only the aggregate score and the release criterion. A no-go stops promotion; it does not mint a diagnosis, adaptation, or retry plan based on sealed tasks.", "guard_holdout.py", {guarded: true}),
      ]},
      {label: "Release freeze", steps: [
        step("eval-stage-c-freeze", "C · Freeze the 29-task submission", "Release Builder", ["eval-score-only-review"], "Approved pinned kit and manifest", "Immutable submission archive",
          "Use run_dev_export.py for the development export, run kit validate, verify the manifest digest, and archive the pinned submission. Keep sealed details out of the archive evidence summary.", "Factory preflight.py"),
      ]},
    ],
    feedback: {from: "eval-stage-a2-waves", to: "wt-intake", label: "Post-score open-wave feedback → Loop 1"},
  },
};
