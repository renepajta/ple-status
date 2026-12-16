import {chapters, domains, goal, nodeIds, streams, tasks} from "./workflow.mjs";
import {
  exact, exactOptional, validateActivity, validateEvidence, validateFactoryEvidence, validateRuns, validateState,
} from "./schema.mjs";
import {validateRingPlan, withoutHoldout} from "./rings.mjs";
import {OBSERVATION_FORBIDDEN_RE, validateCommandGraph, validateTakeawayRuns} from "./benchmarks.mjs";

export {
  BENCHMARK_COHORTS,
  BENCHMARK_DISCIPLINES,
  PAPER_DISCIPLINE_WEIGHTS,
  CELL_STATES,
  HARNESS_STAGES,
  INTERVIEW_TAKEAWAY_THEMES,
  LIVE_MCP_OPEN_TASKS,
  LIVE_RUNNER_STAGES,
  LIVE_TELEMETRY_STALE_SEC,
  REPAIR_OUTCOMES,
  STANDALONE_OPEN_TASKS,
  cellStateMeta,
  classifyBenchmarkCell,
  cohortForTask,
  cohortMeta,
  compactionBadgeMeta,
  computeOpen21Benchmarks,
  computeScoreTrends,
  disciplineForTask,
  estimateOpusCostUsd,
  formatBenchmarkScore,
  formatDenominator,
  formatRepairDelta,
  formatUsdCost,
  liveStageMeta,
  mergeLiveTelemetrySnapshot,
  repairOutcomeMeta,
  validateLiveTelemetryPayload,
  waveInfoForOpenTask,
} from "./benchmarks.mjs";
export {resolveStepId} from "./workflow.mjs";

const scoreMax = rows => rows.reduce((max, row) => row.score !== null && (max === null || row.score > max) ? row.score : max, null);

export function validateBenchmarkObservations(report, rings) {
  if (report === undefined || report === null) return null;
  if (report.schema === "PLE_BENCHMARK_TAKEAWAYS_V2") return validateTakeawayRuns(report, rings.sealedHoldout);
  const label = "Benchmark observations";
  exact(report, ["schema", "run_id", "recipe", "observations", "interviews"], label);
  const openIds = new Set([...rings.anchor, ...rings.openWave]);
  const text = (value, maxLen = 12000) =>
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= maxLen &&
    !OBSERVATION_FORBIDDEN_RE.test(value) &&
    !rings.sealedHoldout.some(id => value.includes(id));
  if (report.schema !== "PLE_BENCHMARK_OBSERVATIONS_V1" || !text(report.run_id, 240) || !text(report.recipe, 240)) {
    throw new Error(`${label}: invalid schema or run metadata`);
  }
  const projectStringList = items => {
    if (!Array.isArray(items) || items.length > 12 || new Set(items).size !== items.length ||
        !items.every(item => text(item, 600))) {
      throw new Error(`${label}: invalid signal list`);
    }
    return [...items];
  };
  const projectRows = rows => {
    if (!Array.isArray(rows) || rows.length > 100) throw new Error(`${label}: invalid rows`);
    return rows.map(row => {
      exactOptional(
        row,
        ["kind", "title", "summary"],
        ["theme", "confidence", "suspectedWeakPoints", "missingInputs", "taskLists"],
        label,
      );
      if (![row.kind, row.title, row.summary].every(v => text(v))) throw new Error(`${label}: invalid text`);
      const result = {kind: row.kind, title: row.title, summary: row.summary};
      if (Object.hasOwn(row, "theme")) {
        if (!text(row.theme, 400)) throw new Error(`${label}: invalid theme`);
        result.theme = row.theme;
      }
      if (Object.hasOwn(row, "confidence")) {
        if (!text(row.confidence, 400)) throw new Error(`${label}: invalid confidence`);
        result.confidence = row.confidence;
      }
      if (Object.hasOwn(row, "suspectedWeakPoints")) {
        result.suspectedWeakPoints = projectStringList(row.suspectedWeakPoints);
      }
      if (Object.hasOwn(row, "missingInputs")) {
        result.missingInputs = projectStringList(row.missingInputs);
      }
      if (Object.hasOwn(row, "taskLists")) {
        if (!Array.isArray(row.taskLists) || row.taskLists.length > 21) {
          throw new Error(`${label}: invalid task lists`);
        }
        result.taskLists = row.taskLists.map(list => {
          exact(list, ["label", "ids"], label);
          if (!text(list.label, 240) || !Array.isArray(list.ids) || list.ids.length > openIds.size ||
              new Set(list.ids).size !== list.ids.length || !list.ids.every(id => openIds.has(id))) {
            throw new Error(`${label}: invalid open task list`);
          }
          return {label: list.label, ids: [...list.ids]};
        });
      }
      return result;
    });
  };
  return {
    schema: report.schema, run_id: report.run_id, recipe: report.recipe,
    observations: projectRows(report.observations), interviews: projectRows(report.interviews),
  };
}

export function mergeActivity(earlier, latest) {
  const byId = new Map(earlier.map(run => [run.id, run]));
  for (const run of latest) {
    const prior = byId.get(run.id);
    if (!prior || run.at >= prior.at) {
      const provenance = {};
      for (const key of ["factoryLoop", "harnessBundle", "modelConfig", "benchmarkRunId", "wallSeconds", "workerWallSeconds"]) {
        if (prior?.[key] !== undefined) provenance[key] = prior[key];
      }
      const abBenchmarks = run.abBenchmarks?.map(entry => {
        const interview = prior?.abBenchmarks?.find(previous =>
          previous.task === entry.task && previous.arm === entry.arm && previous.slot === entry.slot)?.blindInterview;
        return interview && !Object.hasOwn(entry, "blindInterview") ? {...entry, blindInterview: interview} : entry;
      });
      byId.set(run.id, {...provenance, ...run, ...(abBenchmarks ? {abBenchmarks} : {})});
    }
  }
  return [...byId.values()].sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id));
}

export function assembleFieldbook(state, inventory, evidence, now = new Date(), ringPlan = {}) {
  validateState(state);
  validateRuns(inventory);
  validateEvidence(evidence);
  const {rings, ringSource} = validateRingPlan(ringPlan.rings, ringPlan.ringSource);
  const benchmarkObservations = validateBenchmarkObservations(ringPlan.benchmarkObservations, rings);
  const commandGraph = ringPlan.command_graph == null ? null : validateCommandGraph(ringPlan.command_graph, rings.sealedHoldout);
  if (ringPlan.command_graph != null && !commandGraph) throw new Error("Command graph rejected by public-safety validation");
  const activity = validateActivity(ringPlan.activity ?? [], rings);
  const receipt = validateFactoryEvidence(ringPlan.factoryEvidence ?? undefined);
  const synthetic = receipt?.synthetic;
  const leakage = receipt?.leakage;
  const verified = {
    synthetic: !!synthetic && synthetic.clean > 0 && synthetic.mutant > 0 && synthetic.alternative > 0 &&
      synthetic.verified === synthetic.total && synthetic.seconds < 60,
    leakage: leakage?.checkedTaskIds === tasks.length && leakage.checkedPrivateTerms > 0 && leakage.matches === 0,
  };
  const taskRings = new Map(Object.entries(rings).flatMap(([ring, ids]) => ids.map(id => [id, ring])));
  const runs = withoutHoldout(inventory, rings).sort((a, b) => (b.at ?? "").localeCompare(a.at ?? "") || a.id.localeCompare(b.id));
  const rows = tasks.map(task => {
    const attempts = runs.filter(row => row.task === task.id);
    const pilot = scoreMax(attempts.filter(row => row.area === "pilot-runs"));
    const best = scoreMax(attempts);
    const baseline = scoreMax(attempts.filter(row => row.role === "control"));
    return {
      ...task, ring: taskRings.get(task.id), best, baseline, delta: best !== null && baseline !== null ? best - baseline : null,
      count: attempts.length, gate: attempts.find(row => row.gate !== null)?.gate ?? null,
      coverage: pilot !== null ? "pilot" : best !== null ? "baseline" : "none",
    };
  });
  const top = (task, track, release) => runs.filter(
    run => run.task === task && run.track === track && (!release || run.version === release) && run.score !== null,
  ).sort((a, b) => b.score - a.score)[0] ?? null;
  const meter = {
    roof: top("roof-deck-design", "hermes", "H6"),
    mep: top("data-hall-mep-routing", "ghcp"),
    heat: top("heat-rejection-life-cycle-cost", "ghcp"),
    site: top("data-center-site-model", "ghcp"),
    mepControl: scoreMax(runs.filter(row => row.task === "data-hall-mep-routing" && row.role === "control")),
  };
  const verifiedAt = [
    ...Object.values(state.updates).filter(update => nodeIds.has(update.node)).map(update => update.verifiedAt),
    ...runs.map(run => run.at).filter(Boolean), ...activity.map(run => run.at),
    evidence.mentor.checkedAt, evidence.runner.checkedAt,
  ].filter(Boolean).sort().at(-1) ?? null;
  return {
    schema: 1, revision: state.revision, verifiedAt, generatedAt: now.toISOString(),
    chapters: chapters.map(chapter => ({
      ...chapter, steps: chapter.steps.map(step => ({
        ...step, report: verified[step.receipt] ? "complete" : step.report, update: state.updates[step.id] ?? null,
      })),
    })),
    goal, domains, streams, rings, ringSource, tasks: rows, runs, activity, evidence, factoryEvidence: receipt, meter,
    benchmarkObservations, command_graph: commandGraph,
  };
}

function projectOperations(operations) {
  const {mentor, submission, vault, runner} = operations;
  return validateEvidence({
    mentor: {passed: mentor.passed, total: mentor.total, modules: mentor.modules.length, checkedAt: mentor.checked_at},
    submission: {present: submission.checks.filter(row => row.present === true).length, total: submission.checks.length},
    vault: {cards: vault.cards, markdownFiles: vault.markdown_files, streams: vault.streams},
    runner: {power: runner.state, size: runner.size === "D16s_v5" ? runner.size : null, checkedAt: runner.checked_at},
  });
}

export function reviewedProjection(snapshot) {
  if (snapshot?.schema !== 1 || snapshot.mode !== "public") throw new Error("Expected a reviewed public snapshot");
  return {runs: validateRuns(snapshot.runs), evidence: projectOperations(snapshot.ops)};
}

export function mergeLocal(book, snapshot) {
  if (snapshot?.schema !== 1 || snapshot.mode !== "local" || Number.isNaN(Date.parse(snapshot.generated_at))) {
    throw new Error("Expected a local collector snapshot");
  }
  const state = {
    schema: 1, revision: book.revision,
    updates: Object.fromEntries(book.chapters.flatMap(chapter => chapter.steps)
      .filter(step => step.update).map(step => [step.id, step.update])),
  };
  const sources = {};
  const runs = snapshot.runs.map(({source, ...run}) => {
    if (typeof source === "string" && /^(?:baselines|pilot-runs)\/[a-z0-9_/-]+\/results\.json$/.test(source)) {
      sources[run.id] = source;
    }
    return run;
  });
  const ringPlan = snapshot.rings === undefined ? book :
    {rings: snapshot.rings, ringSource: snapshot.ringSource, factoryEvidence: book.factoryEvidence};
  const allowedForKind = kind => kind === "anchor" ? ringPlan.rings.anchor :
    kind === "wave" ? ringPlan.rings.openWave : [...ringPlan.rings.anchor, ...ringPlan.rings.openWave];
  const compatible = book.activity.filter(run => run.kind === "arena" || run.trials.every(trial =>
    allowedForKind(run.kind).includes(trial.task)));
  const activity = mergeActivity(compatible, validateActivity(snapshot.activity ?? [], ringPlan.rings));
  const benchmarkObservations = Object.hasOwn(snapshot, "benchmarkObservations")
    ? snapshot.benchmarkObservations : book.benchmarkObservations;
  const data = assembleFieldbook(state, runs, projectOperations(snapshot.ops), new Date(snapshot.generated_at),
    {...ringPlan, activity, benchmarkObservations,
      command_graph: snapshot.command_graph ?? book.command_graph});
  const visible = new Set(data.runs.map(run => run.id));
  for (const id of Object.keys(sources)) {
    if (!visible.has(id)) delete sources[id];
  }
  return {data, sources};
}

export function parseFeed(feed) {
  if (feed?.schema !== 1 || !Array.isArray(feed.chapters) || Number.isNaN(Date.parse(feed.generatedAt))) {
    throw new Error("Invalid Fieldbook feed");
  }
  const state = {
    schema: 1, revision: feed.revision, updates: Object.fromEntries(
      feed.chapters.flatMap(chapter => chapter.steps).filter(step => step.update).map(step => [step.id, step.update]),
    ),
  };
  return assembleFieldbook(state, feed.runs, feed.evidence, new Date(feed.generatedAt), feed);
}
