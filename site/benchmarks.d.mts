import type {
  BenchmarkCellClassification,
  BenchmarkCellState,
  BenchmarkCohort,
  BenchmarkDiscipline,
  Book,
  CohortBadgeMeta,
  HarnessStageName,
  InterviewTakeawayTheme,
  LiveRunnerStageMeta,
  LiveTelemetryPayload,
  LiveTelemetryState,
  LiveTelemetryLane,
  Open21BenchmarkView,
  RepairOutcome,
  ScoreTrendsView,
  StageState,
  RunProvenance,
  CommandGraph,
  CommandGraphNode,
  ActivityRun,
  PaperDiscipline,
  BenchmarkTakeaway,
  BlindInterview,
  BenchmarkObservations,
} from "../src/model";

export const OBSERVATION_FORBIDDEN_RE: RegExp;
export const POST_GRADE_INTERVIEW_RE: RegExp;
export function validateBlindInterview(interview: unknown, sealedIds: string[]): BlindInterview;
export function validateTakeawayRuns(report: unknown, sealedIds: string[]): BenchmarkObservations;
export function benchmarkTakeaways(book: Pick<Book, "benchmarkObservations">, runId: string): BenchmarkTakeaway[];
export function validateCommandGraph(graph: unknown, sealedIds?: string[]): CommandGraph | null;
export function commandGraphHealth(graph: CommandGraph): {
  activeSessions: number; runningWorkers: number; completedWorkers: number;
  blockedSteering: CommandGraphNode[];
  collisions: CommandGraph["collisions"];
};
export const CURRENT_PROVENANCE: RunProvenance;
export function completedBenchmarkRuns(book: Pick<Book, "rings" | "activity">): ActivityRun[];
export function benchmarkRelease(run: ActivityRun): string;
export function runProvenance(run?: object, legacyLabel?: string | null): RunProvenance;
export function withLiveBenchmarkScores(book: Book, telemetry?: LiveTelemetryState | null): Book;
export const REPAIR_OUTCOMES: RepairOutcome[];
export const REUSED_A_OUTCOMES: Set<RepairOutcome>;
export const STAGE_STATES: StageState[];
export const CELL_STATES: BenchmarkCellState[];
export const BENCHMARK_COHORTS: BenchmarkCohort[];
export const LIVE_MCP_OPEN_TASKS: string[];
export const STANDALONE_OPEN_TASKS: string[];
export const LIVE_TELEMETRY_STALE_SEC: number;
export const LIVE_RUNNER_STAGES: LiveRunnerStageMeta[];
export const LIVE_PIPELINE: {id: string; label: string}[];
export function liveLaneOccupancy(lane: LiveTelemetryLane): string;
export function liveLaneMatchesStage(lane: LiveTelemetryLane, stage: string): boolean;
export function orderLiveLanes(lanes: LiveTelemetryLane[], order?: string): LiveTelemetryLane[];
export const INTERVIEW_TAKEAWAY_THEMES: InterviewTakeawayTheme[];
export const HARNESS_STAGES: {
  stage: 0 | 1 | 2 | 3 | 4 | 5;
  name: HarnessStageName;
  label: string;
  detail: string;
}[];
export const BENCHMARK_DISCIPLINES: BenchmarkDiscipline[];
export const PAPER_DISCIPLINE_WEIGHTS: Record<PaperDiscipline, number>;

export function disciplineForTask(taskId: string, domain?: string): BenchmarkDiscipline;
export function cohortForTask(taskId: string): BenchmarkCohort;
export function cohortMeta(cohort: BenchmarkCohort): CohortBadgeMeta;
export function estimateOpusCostUsd(counts?: {
  inputTokens?: number | null;
  outputTokens?: number | null;
  cachedInputTokens?: number | null;
  calls?: number | null;
}): number | null;
export function formatUsdCost(cost: number | null | undefined): string;
export function formatDenominator(scored: number, comparable: number, total: number): string;
export function waveInfoForOpenTask(
  taskId: string,
  openWaveIndex?: number,
): {ringGroup: string; ringLabel: string; waveNumber: number};
export function formatBenchmarkScore(value: number | null | undefined, digits?: number): string;
export function formatRepairDelta(value: number | null | undefined, digits?: number): string;
export function cellStateMeta(state: BenchmarkCellState): Omit<BenchmarkCellClassification, "displayValue" | "reusesSnapshotA">;
export function classifyBenchmarkCell(params?: {
  ring?: "anchor" | "openWave" | "sealedHoldout";
  isSealedHoldout?: boolean;
  checkpoint?: "A" | "AB";
  score?: number | null;
  repairOutcome?: RepairOutcome;
  snapshotADigest?: string | null;
  finalABDigest?: string | null;
}): BenchmarkCellClassification;
export function repairOutcomeMeta(outcome: RepairOutcome): {
  label: string;
  shortLabel: string;
  tone: "stone" | "green" | "amber" | "blue" | "purple" | "red";
};
export function compactionBadgeMeta(
  compactions: number | null | undefined,
  violation?: boolean,
): {
  status: "violation" | "verified" | "standby";
  label: string;
  bannerLabel: string;
  tone: "stone" | "green" | "amber" | "blue" | "purple" | "red";
};
export function computeOpen21Benchmarks(
  book: Pick<Book, "rings" | "tasks" | "activity">,
  options?: {arm?: "control" | "candidate"},
): Open21BenchmarkView;
export function liveStageMeta(stage: number, lane?: {
  phase?: string;
  completed_calls?: number;
  total_wall_sec?: number;
  score_ab?: number | null;
  repair_outcome?: RepairOutcome;
}): LiveRunnerStageMeta;
export function validateLiveTelemetryPayload(
  payload: unknown,
  sealedIds?: string[],
): (LiveTelemetryPayload & RunProvenance) | null;
export function mergeLiveTelemetrySnapshot(
  prevState: LiveTelemetryState | null,
  nextPayload: unknown,
  nowMs?: number,
  options?: {sealedIds?: string[]},
): LiveTelemetryState | null;
export function computeScoreTrends(
  book: Pick<Book, "rings" | "tasks" | "runs" | "activity">,
): ScoreTrendsView;
