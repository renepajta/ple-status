export type Run = {
  id: string;
  task: string;
  area: "baselines" | "pilot-runs";
  track: "hermes" | "ghcp" | "reference";
  version: string | null;
  role: "control" | "candidate" | "experiment";
  model: string | null;
  at: string | null;
  score: number | null;
  state: "graded" | "harness-failure" | "unmeasured" | "measured-other";
  seconds: number | null;
  steps: number | null;
  dispatches: number | null;
  gate: string | null;
  complete: boolean | null;
};

export type Report = "planned" | "unverified" | "complete" | "blocked" | "running";

export type ActivityTrial = {
  arm: "control" | "candidate";
  slot: number;
  task: string | null;
  release: "H6" | "H8" | "H8.3" | null;
  state: "running" | "queued" | "interrupted" | "completed" | "failed";
  at: string;
  seconds: number | null;
  dispatches: number | null;
  tools: number | null;
  checks: number | null;
  score: number | null;
  kb: "ready" | "unavailable" | null;
  toolkit: "attempted" | "observed" | null;
};

export type ActivityRun = {
  id: string;
  kind: "arena" | "anchor" | "wave";
  wave: number | null;
  state: "running" | "completed" | "interrupted";
  at: string;
  trials: ActivityTrial[];
};

export type Step = {
  id: string;
  title: string;
  report: Report;
  needs: string[];
  text: string;
  reference?: true;
  session?: {role: string; input: string; output: string; source: string};
  receipt?: "synthetic" | "leakage";
  guarded?: true;
  join?: "one";
  update: {verifiedAt: string; status: Report; execution: "none" | "chat" | "detached-host"} | null;
};

export type Chapter = {
  id: string; title: string; tag: string; description: string; steps: Step[];
  lanes: {label: string; ids: string[]}[];
  feedback: {from: string; to: string; label: string};
};
export type Ring = "anchor" | "openWave" | "sealedHoldout";
export type Task = {
  id: string;
  domain: string;
  ring: Ring;
  best: number | null;
  baseline: number | null;
  delta: number | null;
  count: number;
  gate: string | null;
  coverage: "pilot" | "baseline" | "none";
};

export type Book = {
  schema: 1;
  revision: number;
  verifiedAt: string | null;
  generatedAt: string;
  goal: {headline: string; detail: string};
  chapters: Chapter[];
  domains: string[];
  streams: string[];
  rings: Record<Ring, string[]>;
  ringSource: "provisional" | "factory";
  tasks: Task[];
  runs: Run[];
  activity: ActivityRun[];
  evidence: {
    mentor: {passed: number; total: number; modules: number; checkedAt: string};
    submission: {present: number; total: number};
    vault: {cards: number; markdownFiles: number; streams: number};
    runner: {power: string; size: string | null; checkedAt: string | null};
  };
  factoryEvidence: {
    synthetic: {clean: number; mutant: number; alternative: number; verified: number; total: number; seconds: number; testsPassed: number};
    leakage: {checkedTaskIds: number; checkedPrivateTerms: number; matches: number};
  } | null;
  meter: {roof: Run | null; mep: Run | null; heat: Run | null; site: Run | null; mepControl: number | null};
};
