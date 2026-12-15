import type {
  BenchmarkCellClassification,
  BenchmarkCellState,
  BenchmarkCohort,
  BenchmarkDiscipline,
  BenchmarkObservations,
  Book,
  CohortBadgeMeta,
  HarnessStageName,
  InterviewTakeawayTheme,
  LiveRunnerStageMeta,
  LiveTelemetryPayload,
  LiveTelemetryState,
  Open21BenchmarkView,
  RepairOutcome,
  RunProvenance,
  ScoreTrendsView,
} from "../src/model";
export {estimateOpusCostUsd, formatUsdCost} from "./benchmarks.mjs";

export const BENCHMARK_COHORTS: BenchmarkCohort[];
export const BENCHMARK_DISCIPLINES: BenchmarkDiscipline[];
export const CELL_STATES: BenchmarkCellState[];
export const HARNESS_STAGES: {
  stage: 0 | 1 | 2 | 3 | 4 | 5;
  name: HarnessStageName;
  label: string;
  detail: string;
}[];
export const INTERVIEW_TAKEAWAY_THEMES: InterviewTakeawayTheme[];
export const LIVE_MCP_OPEN_TASKS: string[];
export const LIVE_RUNNER_STAGES: LiveRunnerStageMeta[];
export const LIVE_TELEMETRY_STALE_SEC: number;
export const REPAIR_OUTCOMES: RepairOutcome[];
export const STANDALONE_OPEN_TASKS: string[];

export function resolveStepId(id: string): string;
export function parseFeed(feed: unknown): Book;
export function validateBenchmarkObservations(
  report: unknown,
  rings: Book["rings"],
): BenchmarkObservations | null;
export function mergeLocal(book: Book, snapshot: unknown): {data: Book; sources: Record<string, string>};
export function computeOpen21Benchmarks(
  book: Pick<Book, "rings" | "tasks" | "activity">,
  options?: {arm?: "control" | "candidate"},
): Open21BenchmarkView;
export function computeScoreTrends(
  book: Pick<Book, "rings" | "tasks" | "runs" | "activity">,
): ScoreTrendsView;
export function formatBenchmarkScore(value: number | null | undefined, digits?: number): string;
export function formatDenominator(scored: number, comparable: number, total: number): string;
export function formatRepairDelta(value: number | null | undefined, digits?: number): string;
export function cellStateMeta(state: BenchmarkCellState): Omit<BenchmarkCellClassification, "displayValue" | "reusesSnapshotA">;
export function classifyBenchmarkCell(params?: {
  ring?: "anchor" | "openWave" | "sealedHoldout";
  checkpoint?: "A" | "AB";
  score?: number | null;
  repairOutcome?: RepairOutcome;
  snapshotADigest?: string | null;
  finalABDigest?: string | null;
}): BenchmarkCellClassification;
export function cohortForTask(taskId: string): BenchmarkCohort;
export function cohortMeta(cohort: BenchmarkCohort): CohortBadgeMeta;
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
export function disciplineForTask(taskId: string, domain?: string): BenchmarkDiscipline;
export function liveStageMeta(stage: number): LiveRunnerStageMeta;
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
export function waveInfoForOpenTask(
  taskId: string,
  openWaveIndex?: number,
): {ringGroup: string; ringLabel: string; waveNumber: number};
