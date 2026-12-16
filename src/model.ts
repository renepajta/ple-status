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

export type RepairOutcome =
  | "unchanged_clean"
  | "clean_verified"
  | "repaired_verified"
  | "rolled_back_to_A"
  | "pending"
  | "hold";

export type BenchmarkCellState =
  | "measured_zero"
  | "reused_a"
  | "unmeasured_hold"
  | "sealed_holdout"
  | "measured_score";

export type BenchmarkCohort = "standalone" | "live-mcp";

export type CohortBadgeMeta = {
  cohort: BenchmarkCohort;
  label: string;
  shortLabel: string;
  filterLabel: string;
  title: string;
  tone: "stone" | "green" | "amber" | "blue" | "purple" | "red";
};

export type BenchmarkCellClassification = {
  state: BenchmarkCellState;
  label: string;
  shortLabel: string;
  description: string;
  displayValue: string;
  tone: "stone" | "green" | "amber" | "blue" | "purple" | "red";
  reusesSnapshotA: boolean;
};

export type InterviewTakeawayTheme = {
  id: string;
  title: string;
  summary: string;
  guardrail: string;
  confidence: string;
  suspectedWeakPoints: string[];
  missingInputs: string[];
  openTasks: string[];
};

export type BenchmarkObservation = {
  kind: string;
  title: string;
  summary: string;
  theme?: string;
  confidence?: string;
  suspectedWeakPoints?: string[];
  missingInputs?: string[];
  taskLists?: {label: string; ids: string[]}[];
};

export type BenchmarkTakeaway = {
  tag: "Win" | "Root Cause" | "Fix Shipped" | "Architecture";
  title: string;
  summary: string;
};

export type BenchmarkObservations = {
  schema: "PLE_BENCHMARK_OBSERVATIONS_V1";
  run_id: string;
  recipe: string;
  observations: BenchmarkObservation[];
  interviews: BenchmarkObservation[];
} | {
  schema: "PLE_BENCHMARK_TAKEAWAYS_V2";
  runs: Record<string, {run_id: string; recipe: string; takeaways: BenchmarkTakeaway[]}>;
};

export type BlindInterview = {
  confidence: number | null;
  hardestJudgment: string;
  conflicts: string[];
  weakPoints: string[];
  failureReason?: string;
};

export type LiveRunnerStageMeta = {
  stage: 0 | 1 | 2 | 3 | 4 | 5;
  shortLabel: string;
  label: string;
  tone: "stone" | "green" | "amber" | "blue" | "purple" | "red";
  pillClass: string;
};

export type LiveTelemetryLane = {
  started_at_utc: string | null;
  finished_at_utc: string | null;
  cached_input_tokens: number | null;
  stages_activated: Record<"s1" | "s2" | "s3" | "s5" | "grade", boolean>;
  stage_durations_sec: Record<"s1" | "s2" | "s3" | "s5" | "grade", number | null>;
  stage_states: Record<"s1" | "s2" | "s3" | "s5" | "grade", "unknown" | "running" | "completed" | "skipped" | "modified" | "unchanged" | "rolled_back">;
  s2_findings_count: number | null;
  score_a: number | null;
  score_ab: number | null;
  repair_outcome: RepairOutcome;
  lane: string;
  discipline: string;
  mode: BenchmarkCohort;
  modeBadge?: CohortBadgeMeta;
  stage: 0 | 1 | 2 | 3 | 4 | 5;
  stageMeta?: LiveRunnerStageMeta;
  phase: string;
  completed_calls: number;
  turns: number;
  http_429s: number | null;
  cumulative_input_tokens: number;
  cumulative_output_tokens: number;
  compactions: number;
  compactionViolation?: boolean;
  stage_wall_sec: number;
  total_wall_sec: number;
  queue_sec: number;
  model_sec: number;
  tool_sec: number;
  last_event_age_sec: number;
  worker_cpu_pct: number;
  worker_ram_mib: number;
};

export type LiveTelemetryTotals = {
  slot_429_signals: number | null;
  scored_count: number;
  scored_mean_ab: number | null;
  active_lanes: number;
  completed_lanes: number;
  completed_calls: number;
  cumulative_input_tokens: number;
  cumulative_output_tokens: number;
  compactions: number;
  host_cpu_pct: number;
  host_ram_used_gib: number;
};

export type RunProvenance = {
  factoryLoop: string;
  harnessBundle: {label: string; commit: string; image: string; packs: string[]};
  modelConfig: {model: string; solveEffort: string; fixEffort: string};
};

export type LiveTelemetryPayload = {
  started_at_utc: string | null;
  sweep_elapsed_sec: number | null;
  slot_429_signals: number | null;
  command_graph?: CommandGraph | null;
  factory_loop?: string;
  harness_bundle?: {name: string; commit: string; image: string};
  schema_version: 1;
  vm_size: string;
  vcpus: number;
  ram_gib: number;
  status: "running" | "idle" | "completed";
  cycle: string;
  model_name: string;
  solve_effort: string;
  fix_effort: string;
  captured_at_utc: string;
  lanes: LiveTelemetryLane[];
  totals: LiveTelemetryTotals;
};

export type LiveTelemetryState = LiveTelemetryPayload & RunProvenance & {
  factory_loop: string;
  harness_bundle: {name: string; commit: string; image: string};
  estCostUsd: number | null;
  cycleKey: string | null;
  ageSec: number;
  isStale: boolean;
  standby: boolean;
  retainedTotals: LiveTelemetryTotals | null;
  laneHighWater: Record<
    string,
    {
      completed_calls: number;
      cumulative_input_tokens: number;
      cumulative_output_tokens: number;
      compactions: number;
      active: boolean;
    }
  >;
  compactionViolation: boolean;
};

export type Open21SweepTrendPoint = RunProvenance & {
  id: string;
  code: string;
  label: string;
  subtitle: string;
  scope: "open21";
  state: "pending_gate" | "partial" | "completed";
  timestamp: string | null;
  beforeMean: number | null;
  afterMean: number | null;
  deltaMean: number | null;
  scoredCount: number;
  comparableCount: number;
  totalTasks: number;
  standaloneScored: number;
  standaloneTotal: number;
  liveMcpScored: number;
  liveMcpTotal: number;
  denominatorLabel: string;
  note: string;
};

export type AnchorProbeTrendPoint = RunProvenance & {
  id: string;
  code: string;
  label: string;
  controlLabel: string | null;
  candidateLabel: string | null;
  scope: "anchor_probe";
  state: "completed";
  isPaired: boolean;
  isFullAnchor8: boolean;
  replicates: number;
  timestamp: string | null;
  controlMean: number | null;
  candidateMean: number | null;
  deltaMean: number | null;
  scoredCount: number;
  comparableCount: number;
  totalTasks: number;
  denominatorLabel: string;
  tasksCovered: string[];
  verdict: "exploratory_single_arm" | "subset_probe" | "candidate_ahead" | "keep_incumbent";
  note: string;
};

export type ScoreTrendsView = {
  compositePolicy: string;
  open21Sweeps: Open21SweepTrendPoint[];
  anchorProbes: AnchorProbeTrendPoint[];
  milestones: (RunProvenance & {
    id: string; code: string; scope: string; timestamp: string | null;
    beforeMean: number | null; afterMean: number | null; deltaMean: number | null;
    note: string; deltaType: string; state: string; estCostUsd?: number | null;
  })[];
};

export type HarnessStageName =
  | "Compile"
  | "Solve (Snapshot A)"
  | "Mechanical Check"
  | "Surgical Repair"
  | "Source-Arbitrated Review"
  | "Regression Lock (Final A+B)";

export type StageState =
  | "pending"
  | "running"
  | "completed"
  | "skipped"
  | "failed"
  | "rolled_back";

export type ZeroCompactionBadge =
  | "zero_compaction_violation"
  | "verified_zero_compactions"
  | "pending";

export type AtomicRollbackState =
  | "standby"
  | "clean_locked"
  | "rolled_back_to_A"
  | "not_recorded";

export type PaperDiscipline = "Civil" | "Electrical" | "Mechanical" | "Structural";

export type BenchmarkDiscipline =
  | "Structural / Civil / Geotechnical"
  | "Mechanical / Thermal / CFD"
  | "Electrical / Power / Solar"
  | "Cross-Discipline / Specifications & Controls";

export type StageStepTelemetry = {
  stage: 0 | 1 | 2 | 3 | 4 | 5;
  name: HarnessStageName;
  state: StageState;
  seconds: number | null;
  compactions: number | null;
};

export type StageTelemetry = {
  currentStage: 0 | 1 | 2 | 3 | 4 | 5 | null;
  compactions: number | null;
  compactionViolation: boolean;
  zeroCompactionBadge: ZeroCompactionBadge;
  atomicRollback: AtomicRollbackState;
  stages: StageStepTelemetry[];
};

export type ABBenchmarkEntry = {
  blindInterview?: BlindInterview;
  wallSeconds?: number | null;
  cachedInputTokens?: number | null;
  comparable?: boolean;
  toolAudit?: {mcp?: string; toolkit?: string};
  inputTokens?: number | null;
  outputTokens?: number | null;
  calls?: number | null;
  arm: "control" | "candidate";
  slot: number;
  task: string;
  state: "running" | "queued" | "interrupted" | "completed" | "failed";
  snapshotAScore: number | null;
  finalABScore: number | null;
  repairDelta: number | null;
  snapshotADigest?: string | null;
  finalABDigest?: string | null;
  compactions: number | null;
  compactionViolation: boolean;
  zeroCompactionBadge: ZeroCompactionBadge;
  repairOutcome: RepairOutcome;
  stageTelemetry: StageTelemetry | null;
};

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
  wallSeconds?: number | null;
  workerWallSeconds?: number | null;
  benchmarkRunId?: string;
  factoryLoop?: string;
  harnessBundle?: RunProvenance["harnessBundle"];
  modelConfig?: RunProvenance["modelConfig"];
  id: string;
  kind: "arena" | "anchor" | "wave" | "open";
  wave: number | null;
  state: "running" | "completed" | "interrupted";
  at: string;
  trials: ActivityTrial[];
  abBenchmarks?: ABBenchmarkEntry[];
  stageTelemetry?: StageTelemetry | null;
};

export type Open21TaskRow = RunProvenance & {
  wallSeconds: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  cachedInputTokens: number | null;
  paperDiscipline: PaperDiscipline | null;
  runId: string | null;
  estCostUsd: number | null;
  id: string;
  order: number;
  ring: "anchor" | "openWave";
  ringGroup: string;
  ringLabel: string;
  waveNumber: number | null;
  cohort: BenchmarkCohort;
  cohortBadge: CohortBadgeMeta;
  domain: string;
  discipline: BenchmarkDiscipline;
  runState: ActivityRun["state"] | null;
  snapshotAScore: number | null;
  finalABScore: number | null;
  repairDelta: number | null;
  snapshotADigest: string | null;
  finalABDigest: string | null;
  cellState: BenchmarkCellState;
  cellStateA: BenchmarkCellClassification;
  cellStateAB: BenchmarkCellClassification;
  compactions: number | null;
  compactionViolation: boolean;
  compactionBadge: {
    status: "violation" | "verified" | "standby";
    label: string;
    bannerLabel: string;
    tone: "stone" | "green" | "amber" | "blue" | "purple" | "red";
  };
  repairOutcome: RepairOutcome;
  outcomeBadge: {
    label: string;
    shortLabel: string;
    tone: "stone" | "green" | "amber" | "blue" | "purple" | "red";
  };
  stageTelemetry: StageTelemetry | null;
};

export type Open21CohortSummary = {
  cohort: BenchmarkCohort;
  label: string;
  shortLabel: string;
  filterLabel: string;
  title: string;
  tone: "stone" | "green" | "amber" | "blue" | "purple" | "red";
  totalTasks: number;
  anchorTasks: number;
  waveTasks: number;
  scoredTasks: number;
  comparableTasks: number;
  denominatorLabel: string;
  beforeRepairMean: number | null;
  beforeRepairMedian: number | null;
  afterRepairMean: number | null;
  afterRepairMedian: number | null;
  netRepairDeltaMean: number | null;
  netRepairDeltaMedian: number | null;
  compactionViolations: number;
  reusedACount: number;
  measuredZeroCount: number;
  unmeasuredHoldCount: number;
  outcomes: {
    repaired: number;
    unchanged: number;
    rolledBackToA: number;
    pending: number;
  };
};

export type Open21DisciplineSummary = {
  discipline: BenchmarkDiscipline;
  totalTasks: number;
  anchorTasks: number;
  waveTasks: number;
  standaloneTasks: number;
  liveMcpTasks: number;
  scoredTasks: number;
  comparableTasks: number;
  denominatorLabel: string;
  beforeRepairMean: number | null;
  afterRepairMean: number | null;
  netRepairDeltaMean: number | null;
  compactionViolations: number;
  outcomes: {
    repaired: number;
    unchanged: number;
    rolledBackToA: number;
    pending: number;
  };
};

export type Open21StagePipeline = {
  state: "pending_gate" | "running" | "completed" | "rolled_back";
  currentStage: 0 | 1 | 2 | 3 | 4 | 5 | null;
  compactions: number | null;
  compactionViolation: boolean;
  zeroCompactionStatus: "violation" | "verified" | "standby";
  atomicRollback: "standby" | "clean_locked" | "rolled_back_to_A";
  stages: {
    stage: 0 | 1 | 2 | 3 | 4 | 5;
    name: HarnessStageName;
    label: string;
    detail: string;
    state: StageState;
    seconds: number | null;
    compactions: number | null;
    compactionViolation: boolean;
    completedCount: number;
    runningCount: number;
    skippedCount: number;
    rolledBackCount: number;
    failedCount: number;
  }[];
};

export type Open21BenchmarkView = RunProvenance & {
  arm: "control" | "candidate";
  summary: {
    beforeRepairSd: number | null;
    afterRepairSd: number | null;
    afterRepairQ1: number | null;
    afterRepairQ3: number | null;
    stage2BeforeMean: number | null;
    stage2AfterMean: number | null;
    wallSeconds: number | null;
    workerWallSeconds: number | null;
    inputTokens: number | null;
    cachedInputTokens: number | null;
    promptCacheHitRate: number | null;
    averageCostPerTask: number | null;
    appliedRepairCount: number;
    appliedRepairComparableCount: number;
    appliedRepairDeltaMean: number | null;
    estCostUsd: number | null;
    costMeasuredTasks: number;
    openTaskCount: number;
    anchorCount: number;
    openWaveCount: number;
    sealedHoldoutCount: number;
    standaloneCount: number;
    liveMcpCount: number;
    scoredCount: number;
    comparableCount: number;
    standaloneScoredCount: number;
    standaloneComparableCount: number;
    liveMcpScoredCount: number;
    liveMcpComparableCount: number;
    independentSecondGradeCount: number;
    denominatorLabel: string;
    pendingGate: boolean;
    gateStatusLabel: string;
    beforeRepairMean: number | null;
    beforeRepairMedian: number | null;
    afterRepairMean: number | null;
    afterRepairMedian: number | null;
    netRepairDeltaMean: number | null;
    netRepairDeltaMedian: number | null;
    netRepairPointGain: number | null;
    measuredCompactionTasks: number;
    zeroCompactionTasks: number;
    compactionViolationTasks: number;
    totalCompactions: number | null;
    zeroCompactionViolation: boolean;
    zeroCompactionStatus: "violation" | "verified" | "standby";
    zeroCompactionBadge: {
      status: "violation" | "verified" | "standby";
      label: string;
      bannerLabel: string;
      tone: "stone" | "green" | "amber" | "blue" | "purple" | "red";
    };
    outcomes: {
      repaired: number;
      unchanged: number;
      rolledBackToA: number;
      hold: number;
      pendingOnly: number;
      pending: number;
    };
    cellStates: {
      measuredZero: number;
      reusedA: number;
      unmeasuredHold: number;
      measuredScore: number;
      sealedHoldout: number;
    };
  };
  cohorts: Open21CohortSummary[];
  disciplines: Open21DisciplineSummary[];
  paperDisciplines: {
    discipline: PaperDiscipline;
    weight: number;
    totalTasks: number;
    scoredTasks: number;
    comparableTasks: number;
    beforeRepairMean: number | null;
    afterRepairMean: number | null;
  }[];
  rows: Open21TaskRow[];
  stagePipeline: Open21StagePipeline;
  sealedHoldout: {
    state: "sealed_holdout";
    count: number;
    label: string;
    detail: string;
  };
  takeaways: InterviewTakeawayTheme[];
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
  command_graph?: CommandGraph | null;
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
  benchmarkObservations: BenchmarkObservations | null;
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

export type CommandGraphNode = {
  id: string;
  kind: "strategy" | "collaborator" | "coordinator" | "session" | "worker" | "benchmark";
  label?: string;
  area?: string;
  current_action?: string;
  commit_sha?: string | null;
  recent_steps?: string[];
  lane?: string;
  topic?: string;
  repo_scope?: string;
  status?: string;
  state?: string;
  session_id?: string | null;
  commit?: string | null;
  depends_on?: string[];
  heartbeat_age_sec?: number | null;
  runtime_sec?: number | null;
  exit_code?: number | null;
  run_id?: string;
  active_lanes?: number;
  completed_lanes?: number;
  effective_llm_limit?: number;
  slot_429_signals?: number;
  started_at?: string | null;
  finished_at?: string | null;
  flock?: string;
  machine?: string;
  epoch?: number;
  service_status?: string;
  role?: string;
  reports_to?: string;
};

export type CommandGraph = {
  schema: "PLE_COMMAND_GRAPH_V1";
  updated_at_utc: string;
  nodes: CommandGraphNode[];
  edges: {source: string; target: string; kind?: string; label?: string}[];
  collisions: {repo_scope: string; lanes: string[]}[];
  source_errors?: string[];
};
