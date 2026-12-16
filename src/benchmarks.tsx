import {Fragment, useEffect, useMemo, useState} from "react";
import {
  PAPER_DISCIPLINE_WEIGHTS, cohortMeta, computeOpen21Benchmarks, estimateOpusCostUsd,
  formatBenchmarkScore, formatRepairDelta, formatUsdCost, liveStageMeta,
} from "../site/projection.mjs";
import {LIVE_PIPELINE, benchmarkRelease, benchmarkTakeaways, completedBenchmarkRuns, liveLaneMatchesStage, liveLaneOccupancy, orderLiveLanes, runProvenance} from "../site/benchmarks.mjs";
import type {ActivityRun, BlindInterview, Book, LiveTelemetryLane, RunProvenance} from "./model";
import type {LiveTelemetryFeed} from "./telemetry";
import {Badge, EvidenceTime, human, shortDuration, utc} from "./ui";

function BundleStrip({bundle}: {bundle: RunProvenance}) {
  return <section className="paper bundle-strip" data-bundle-provenance>
    <div><strong>Factory Loop</strong><span data-factory-loop>{bundle.factoryLoop}</span></div>
    <div><strong>Harness Bundle</strong><span data-harness-bundle>{bundle.harnessBundle.label} · <code>{bundle.harnessBundle.commit}</code> · {bundle.harnessBundle.image === "Not recorded"
      ? "Image not recorded" : <code>{bundle.harnessBundle.image}</code>}</span></div>
    <div><strong>Model / Effort</strong><span>{bundle.modelConfig.model} · Solve {bundle.modelConfig.solveEffort} / Fix {bundle.modelConfig.fixEffort}</span></div>
  </section>;
}

const clockUtc = (value: string | null) => value ? `${new Date(value).toLocaleTimeString("en-GB", {timeZone: "UTC", hour: "2-digit", minute: "2-digit"})} UTC` : "Not recorded";
const stageKeys = ["s1", "s2", "s3", "s5", "grade"] as const;

function StageTrail({lane}: {lane: LiveTelemetryLane}) {
  const keys = stageKeys.filter(key => lane.stages_activated[key] || lane.stage_states[key] === "skipped");
  return <div className="live-stage-trail" data-stage-trail aria-label="Recorded stage activation and duration">
    {keys.length ? keys.map(key => {
      const state = lane.stage_states[key], seconds = lane.stage_durations_sec[key];
      const label = key === "grade" ? "Gr" : key.toUpperCase();
      return <span key={key} className={`trail-badge trail-${state}`} data-trail-stage={key}
        title={`${label}: ${state.replaceAll("_", " ")}${seconds === null ? "; duration not recorded" : `; ${seconds.toFixed(1)} seconds`}`}>
        {label}{key === "s2" && lane.s2_findings_count !== null ? `(${lane.s2_findings_count})` : ""}
        {state === "skipped" ? " skip" : seconds === null ? " —" : ` ${shortDuration(seconds)}`}
        {key === "s5" && ["modified", "rolled_back", "unchanged"].includes(state) ? ` · ${state.replaceAll("_", "-")}` : ""}
        {state === "running" ? " active" : ""}
      </span>;
    }) : <small>{liveLaneOccupancy(lane) === "queued" ? "Not started" : "Stage history not yet recorded"}</small>}
  </div>;
}

function LiveRunnerPanel({liveFeed}: {liveFeed?: LiveTelemetryFeed}) {
  const [density, setDensity] = useState<"compact" | "full">("compact");
  const [order, setOrder] = useState("latest");
  const [stageFilter, setStageFilter] = useState("");
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const telemetry = liveFeed?.telemetry;
  const tokens = (n: number) => n >= 1_000_000 ? `${(n / 1_000_000).toFixed(2)}M` : `${(n / 1000).toFixed(1)}k`;
  if (!telemetry || telemetry.standby) {
    return <section className="paper benchmark-empty" data-live-standby>
      <h2>Standby — No active Open-21 sweep running</h2>
      <p>ple-ghcp-runner · D48s_v5 · 48 vCPU / 189 GiB ready</p>
      {liveFeed?.endpointConfigured && !liveFeed.connected &&
        <p role="status">Telemetry unavailable; running state cannot be confirmed. Retrying every 5 seconds.</p>}
    </section>;
  }
  const age = Math.max(0, (now - Date.parse(telemetry.captured_at_utc)) / 1000);
  const ticking = telemetry.status === "running" && liveFeed?.connected && age <= 180 ? age : 0;
  const sweepClock = telemetry.sweep_elapsed_sec === null ? null : telemetry.sweep_elapsed_sec + ticking;
  const rows = orderLiveLanes(telemetry.lanes, order).filter(lane => liveLaneMatchesStage(lane, stageFilter));
  const counts = Object.fromEntries(LIVE_PIPELINE.map(stage => [stage.id, telemetry.lanes.filter(lane => liveLaneOccupancy(lane) === stage.id).length]));
  return <section className="paper live-runner-panel" data-live-runner data-live-view={density} aria-labelledby="live-runner-title">
    <div className="live-runner-head">
      <div><small>Captured {utc(telemetry.captured_at_utc)}</small>
        <h2 id="live-runner-title">{telemetry.cycle}</h2>
        <p>{!liveFeed?.connected ? "Telemetry unavailable; showing the last snapshot."
          : telemetry.isStale ? "Telemetry is stale; last valid snapshot shown." : "Refreshes every 5 seconds"}</p></div>
      <div className="segmented" role="group" aria-label="Live runner column density">
        <button data-live-view-toggle="compact" aria-pressed={density === "compact"} onClick={() => setDensity("compact")}>Compact</button>
        <button data-live-view-toggle="full" aria-pressed={density === "full"} onClick={() => setDensity("full")}>Full</button>
      </div>
    </div>
    <div className="live-totals-strip" data-live-totals>
      <div className="live-total-chip" data-sweep-clock><span>Sweep Clock</span><strong>{shortDuration(sweepClock)}</strong>
        <small>{telemetry.status === "completed" ? "Completed · " : ""}Started {clockUtc(telemetry.started_at_utc)}</small></div>
      <div className="live-total-chip" data-live-mean><span>Live Mean [A+B]</span>
        <strong>{formatBenchmarkScore(telemetry.totals.scored_mean_ab, 1)} · {telemetry.totals.scored_count}/21 scored</strong>
        <small>Interim mean of finished, measured tasks only</small></div>
      <div className="live-total-chip"><span>Active / Finished</span><strong>{telemetry.totals.active_lanes} / {telemetry.totals.completed_lanes} of 21</strong></div>
      <div className="live-total-chip" data-pool-429s><span>HTTP 429s</span><strong>{telemetry.slot_429_signals?.toLocaleString() ?? "Not recorded"}</strong>
        <small>Pool-level slot signals · not per-task retries</small></div>
      <div className="live-total-chip"><span>Agent Turns</span><strong>{telemetry.totals.completed_calls.toLocaleString()}</strong></div>
      <div className="live-total-chip"><span>Est. Cost</span><strong data-live-sweep-cost>{formatUsdCost(telemetry.estCostUsd)}</strong>
        <small>{tokens(telemetry.totals.cumulative_input_tokens)} in / {tokens(telemetry.totals.cumulative_output_tokens)} out</small></div>
      <div className="live-total-chip"><span>Compactions</span><Badge tone={telemetry.compactionViolation ? "red" : "green"}>{telemetry.totals.compactions}</Badge></div>
    </div>
    <BundleStrip bundle={telemetry}/>
    <div className="live-pipeline-strip" data-stage-pipeline role="group" aria-label="Filter by current or activated stage">
      {LIVE_PIPELINE.filter(stage => stage.id !== "held" || counts.held > 0).map(stage =>
        <button key={stage.id} data-stage-filter={stage.id} aria-pressed={stageFilter === stage.id}
          onClick={() => setStageFilter(stageFilter === stage.id ? "" : stage.id)}>
          {stage.label} <strong>({counts[stage.id]})</strong>
        </button>)}
    </div>
    <div className="live-table-controls">
      <small role="status">{stageFilter ? `${rows.length} tasks currently in or that activated ${LIVE_PIPELINE.find(stage => stage.id === stageFilter)?.label}. Click again to clear.` : "Counts show current occupancy across all 21 tasks. Select a stage to include its recorded history."}</small>
      <div className="segmented" role="group" aria-label="Sort / Order">
        {[["latest", "Latest Activity"], ["launch", "Launch Order"], ["runtime", "Longest Runtime"]].map(([value, label]) =>
          <button key={value} data-live-order={value} aria-pressed={order === value} onClick={() => setOrder(value)}>{label}</button>)}
      </div>
    </div>
    <div className="bench-table-wrap">
      <table className="bench-table live-lanes-table">
        <thead><tr>{["Task", "Stage", "Turns", "Clock", "Est. Cost", "Score (A → A+B)"].map(label => <th key={label}>{label}</th>)}
          {density === "full" && <><th>Tokens In/Out</th><th>Queue Wait</th><th>CPU/RAM</th></>}</tr></thead>
        <tbody>{rows.map(lane => {
          const stage = liveStageMeta(lane.stage, lane);
          const cost = estimateOpusCostUsd({inputTokens: lane.cumulative_input_tokens, outputTokens: lane.cumulative_output_tokens, cachedInputTokens: lane.cached_input_tokens, calls: lane.turns});
          const occupancy = liveLaneOccupancy(lane);
          const ended = lane.finished_at_utc;
          const ago = ended ? Math.max(0, Math.round((Math.max(now, Date.parse(telemetry.captured_at_utc)) - Date.parse(ended)) / 1000)) : null;
          const since = ago === null ? "" : ago < 60 ? `${ago}s` : ago < 3600 ? `${Math.floor(ago / 60)}m` : shortDuration(ago);
          return <tr key={lane.lane} data-live-lane={lane.lane}>
            <th scope="row">{human(lane.lane)}<small className="row-sub">{cohortMeta(lane.mode).shortLabel} · {lane.discipline}</small></th>
            <td><span className={`stage-pill ${stage.pillClass}`} data-stage-pill={stage.stage}>{stage.shortLabel}</span>
              <StageTrail lane={lane}/>
              {lane.compactions > 0 && <span className="row-sub text-red">Compactions: {lane.compactions}</span>}</td>
            <td data-live-turns>{lane.turns}{lane.queue_sec > 30 && <span className="row-sub"><Badge tone="amber">Queue {Math.floor(lane.queue_sec / 60)}m {Math.round(lane.queue_sec % 60)}s</Badge></span>}</td>
            <td className="live-clock" data-live-clock>{occupancy === "finished" || occupancy === "held" && ended
              ? <>{ended ? `${occupancy === "held" ? "Held" : "Finished"} ${since} ago` : "Finished · time not recorded"}
                <small className="row-sub">{ended && <time dateTime={ended} title={ended}>{clockUtc(ended)}</time>}</small>
                <small className="row-sub">Total {shortDuration(lane.total_wall_sec)}</small></>
              : occupancy === "queued" ? "Not started"
              : <>Stage {shortDuration((occupancy === "grade" ? lane.stage_durations_sec.grade ?? lane.stage_wall_sec : lane.stage_wall_sec) + ticking)}
                <small className="row-sub">Started {clockUtc(lane.started_at_utc)}</small>
                <small className="row-sub">Total {shortDuration(lane.total_wall_sec + ticking)}</small></>}</td>
            <td data-live-task-cost>{formatUsdCost(cost)}</td>
            <td data-live-score>{stage.label === "Held" ? "Held" : stage.label === "Finished" && lane.score_ab !== null
              ? `${lane.score_a === null ? "—" : `${(lane.score_a * 100).toFixed(1)}%`} → ${(lane.score_ab * 100).toFixed(1)}% (${formatRepairDelta(lane.score_a === null ? null : lane.score_ab - lane.score_a)})`
              : stage.label === "Finished" ? "Not recorded" : "In progress"}</td>
            {density === "full" && <><td>{tokens(lane.cumulative_input_tokens)} / {tokens(lane.cumulative_output_tokens)}</td>
              <td>{shortDuration(lane.queue_sec)}<small className="row-sub">HTTP 429s: {lane.http_429s ?? "Not recorded"}</small></td>
              <td>{lane.worker_ram_mib > 0 ? `${lane.worker_cpu_pct.toFixed(1)}% / ${Math.round(lane.worker_ram_mib)} MiB` : "Not sampled"}</td></>}
          </tr>;
        })}</tbody>
      </table>
    </div>
    {!rows.length && <p className="matrix-note">No tasks match this stage.</p>}
  </section>;
}

const viewFor = (book: Book, run?: ActivityRun) => computeOpen21Benchmarks({...book, activity: run ? [run] : []});
const runLabel = (run: ActivityRun, index: number) => `Benchmark #${index + 1} · ${benchmarkRelease(run)}`;
const spread = (value: number | null) => value === null ? "N/E" : `${(value * 100).toFixed(2)} pp`;
const cacheRate = (value: number | null) => value === null ? "Not recorded" : `${(value * 100).toFixed(1)}%`;

function TaskInterview({interview}: {interview: BlindInterview}) {
  const risks = [...new Set([
    interview.weakPoints[0], interview.conflicts[0], interview.weakPoints[1], interview.conflicts[1],
  ].filter((value): value is string => !!value))].slice(0, 3);
  return <div className="task-interview-card">
    <section><h3>Self-Confidence (pre-grade)</h3>
      <p className="interview-confidence">{interview.confidence === null ? "Not recorded" : `${Math.round(interview.confidence * 100)}%`}</p>
      {interview.failureReason && <p className="interview-hold"><Badge tone="amber">Harness hold reason: {interview.failureReason}</Badge></p>}
    </section>
    <section><h3>Hardest Engineering Judgment</h3><p>{interview.hardestJudgment}</p></section>
    <section><h3>Top Risks &amp; Source Conflicts</h3><ul>
      {risks.length ? risks.map(risk => <li key={risk}>{risk}</li>) : <li>No risks or source conflicts were recorded.</li>}
    </ul></section>
  </div>;
}

function CompletedBenchmarks({book}: {book: Book}) {
  const runs = useMemo(() => completedBenchmarkRuns(book), [book]);
  const [selectedId, setSelectedId] = useState("");
  const [compare, setCompare] = useState(false);
  const [query, setQuery] = useState("");
  const [cohort, setCohort] = useState("");
  const [discipline, setDiscipline] = useState("");
  const [outcomeFilter, setOutcomeFilter] = useState("");
  const [expandedTask, setExpandedTask] = useState("");
  const selected = runs.find(run => run.id === selectedId) ?? runs.at(-1);
  const selectedIndex = selected ? runs.indexOf(selected) : -1;
  const view = useMemo(() => viewFor(book, selected), [book, selected]);
  const prior = selectedIndex > 0 ? viewFor(book, runs[selectedIndex - 1]) : null;
  const progression = runs.map(run => ({run, view: viewFor(book, run)}));
  const outcome = (row: typeof view.rows[number]) => row.repairOutcome === "hold" ? "Held"
    : row.cellStateAB.reusesSnapshotA ? "Reused A" : row.repairOutcome === "repaired_verified" ? "Repaired" : "Unchanged";
  const rows = view.rows.filter(row => (!query || `${row.id} ${human(row.id)}`.toLowerCase().includes(query.toLowerCase())) &&
    (!cohort || row.cohort === cohort) && (!discipline || row.paperDiscipline === discipline) && (!outcomeFilter || outcome(row) === outcomeFilter));
  const summary = view.summary;
  const costs = view.rows.map(row => row.estCostUsd);
  const cost = selected && costs.every(value => value !== null) ? costs.reduce<number>((sum, value) => sum + (value ?? 0), 0) : null;
  const takeaways = benchmarkTakeaways(book, selected?.benchmarkRunId ?? "");
  return <>
    <h1 id="benchmarks-heading">Benchmarks <small>Completed Full Open-21 sweeps only</small></h1>
    {!selected ? <section className="paper benchmark-empty" data-benchmark-empty>
      <h2>Awaiting Benchmark #1 (Full Open-21 Sweep)</h2>
      <p>Partial, paused and canary runs are excluded by policy. F2.1 will populate automatically when its completed full sweep is synced: 21 open tasks, with 8 sealed holdouts untouched.</p>
    </section> : <>
      <div className="paper benchmark-selector">
        <label>Benchmark Run<select aria-label="Benchmark Run" value={selected.id} onChange={event => setSelectedId(event.target.value)}>
          {runs.map((run, index) => <option key={run.id} value={run.id}>{runLabel(run, index)}</option>)}
        </select></label>
        <span>Finished {utc(selected.at)}</span>
        {runs.length >= 2 && <button className="tag tag-blue" aria-pressed={compare} onClick={() => setCompare(!compare)}>Compare Δ</button>}
      </div>
      <BundleStrip bundle={runProvenance(selected)}/>
      <section className="progress-summary benchmark-summary" aria-label="Benchmark summary">
        <article className="paper" data-benchmark-distribution><small>Verified Mean [A+B]</small><strong>{formatBenchmarkScore(summary.afterRepairMean, 2)} <small>± {spread(summary.afterRepairSd)}</small></strong>
          <span>SD [A+B] {spread(summary.afterRepairSd)} · {summary.scoredCount} graded tasks</span>
          <span>Draft [A] {formatBenchmarkScore(summary.beforeRepairMean, 2)} ± {spread(summary.beforeRepairSd)} · SD [A]</span>
          <span>{summary.comparableCount} comparable tasks · Paired lift {formatRepairDelta(summary.netRepairDeltaMean, 2)}</span>
          <span>Median [A+B] {formatBenchmarkScore(summary.afterRepairMedian, 2)} · IQR {formatBenchmarkScore(summary.afterRepairQ1, 2)}–{formatBenchmarkScore(summary.afterRepairQ3, 2)}</span>
          {compare && prior && <span>Previous benchmark: {formatRepairDelta(summary.afterRepairMean === null || prior.summary.afterRepairMean === null ? null : summary.afterRepairMean - prior.summary.afterRepairMean, 2)}</span>}</article>
        <article className="paper"><small>Scored Coverage</small><strong>{summary.scoredCount} / 21 <small>Open</small></strong>
          <span>{summary.comparableCount} / 21 comparable A → A+B</span><span>8 Holdouts Sealed</span></article>
        <article className="paper"><small>Total Cost</small><strong data-benchmark-sweep-cost>{formatUsdCost(cost)}</strong>
          <span data-benchmark-cache-hit>Prompt-Cache Hit {cacheRate(summary.promptCacheHitRate)}</span>
          <span>{formatUsdCost(summary.averageCostPerTask)} / task</span><span>Token-based estimate · not billed usage</span></article>
        <article className="paper"><small>Compactions</small><strong>{summary.totalCompactions ?? "—"}</strong></article>
        <article className="paper" data-stage2-estimate><small>Stage-2 Weighted Estimate [A → A+B]</small>
          <strong>{formatBenchmarkScore(summary.stage2BeforeMean, 2)} → {formatBenchmarkScore(summary.stage2AfterMean, 2)}</strong>
          <span>Discipline-reweighted dev estimate (23M·18E·9C·6S), not a hidden-set score.</span></article>
        <article className="paper" data-benchmark-runtime><small>Elapsed Benchmark Wall-Clock</small>
          <strong>{shortDuration(summary.wallSeconds)}</strong>
          <span>{summary.wallSeconds === null ? "Start/finish timing not recorded" : `${(summary.wallSeconds / 60).toFixed(1)}m elapsed`}</span>
          <span>Summed Worker Time {shortDuration(summary.workerWallSeconds)}</span></article>
      </section>
      <p className="matrix-note">Population SD measures spread across graded tasks, not repeatability. Draft [A] and paired lift use comparable tasks only; IQR is the 25th–75th percentile (linear interpolation).</p>
      <section className="paper benchmark-split" aria-label="Cohort and repair split" data-benchmark-cohorts>
        {view.cohorts.map(group => <div key={group.cohort}><strong>{group.shortLabel} ({group.totalTasks})</strong>
          <span>{formatBenchmarkScore(group.beforeRepairMean, 2)} → {formatBenchmarkScore(group.afterRepairMean, 2)}</span>
          <small>{group.scoredTasks} / {group.totalTasks} scored · {group.comparableTasks} comparable</small></div>)}
        <div><strong>Applied Repairs</strong><span>{summary.appliedRepairCount} tasks · Δ {formatRepairDelta(summary.appliedRepairDeltaMean, 2)}</span>
          <small>{summary.appliedRepairComparableCount} paired tasks; excludes no-ops and rollbacks</small></div>
      </section>
      <section className="paper benchmark-disciplines" aria-label="Filter by official PLE discipline" data-benchmark-disciplines>
        {view.paperDisciplines.map(group => <button key={group.discipline} aria-pressed={discipline === group.discipline}
          onClick={() => setDiscipline(discipline === group.discipline ? "" : group.discipline)}>
          <strong>{group.discipline} · {group.weight}/56</strong>
          <span>{formatBenchmarkScore(group.beforeRepairMean, 2)} → {formatBenchmarkScore(group.afterRepairMean, 2)}</span>
          <small>{group.scoredTasks} / {group.totalTasks} scored · {group.comparableTasks} comparable</small>
        </button>)}
      </section>
      <section className="paper progression-section" aria-labelledby="score-trends-title">
        <h2 id="score-trends-title">Benchmark-over-Benchmark Progression</h2>
        <div className="milestone-chart" data-benchmark-progression role="img" aria-label="Verified means across completed Full Open-21 benchmarks">
          {progression.map(({run, view: point}, index) => <div key={run.id}>
            <strong>Mean [A+B] {formatBenchmarkScore(point.summary.afterRepairMean, 2)}</strong>
            <span className="milestone-track"><i style={{height: `${(point.summary.afterRepairMean ?? 0) * 100}%`}}/></span>
            <small>#{index + 1} · {benchmarkRelease(run)}<br/>SD [A+B] {spread(point.summary.afterRepairSd)} · {shortDuration(point.summary.wallSeconds)}<br/>{point.summary.scoredCount} / 21 scored</small>
          </div>)}
        </div>
        <p className="matrix-note">Each bar is one completed sweep, never a best-of composite. Harness or model changes are not causal evidence.</p>
      </section>
    </>}
    <div className="filters benchmark-filters paper">
      <label>Find open task<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Task name or slug"/></label>
      <label>Room Type<select value={cohort} onChange={event => setCohort(event.target.value)}><option value="">All rooms</option><option value="standalone">File Room (13)</option><option value="live-mcp">MCP Room (8)</option></select></label>
      <label>Discipline<select value={discipline} onChange={event => setDiscipline(event.target.value)}><option value="">All disciplines</option>{Object.keys(PAPER_DISCIPLINE_WEIGHTS).map(name => <option key={name}>{name}</option>)}</select></label>
      {selected && <label>Outcome<select value={outcomeFilter} onChange={event => setOutcomeFilter(event.target.value)}><option value="">All outcomes</option>{["Unchanged", "Repaired", "Reused A", "Held"].map(label => <option key={label}>{label}</option>)}</select></label>}
      <small role="status">{rows.length} / 21 shown</small>
    </div>
    <div className="paper bench-table-wrap bench-matrix-wrap"><table className="bench-table bench-matrix-table">
      <thead><tr>{["Task", "Draft [A]", "Verified [A+B]", "Lift", "Outcome", "Tool Audit", "Turns", "Clock", "Cost ($)"].map(label => <th key={label}>{label}</th>)}</tr></thead>
      <tbody>{rows.map(row => {
        const entry = selected?.abBenchmarks?.find(entry => entry.arm === "candidate" && entry.task === row.id);
        const trial = selected?.trials.find(trial => trial.arm === "candidate" && trial.task === row.id);
        const priorScore = prior?.rows.find(previous => previous.id === row.id)?.finalABScore;
        const interview = entry?.blindInterview;
        const drawerId = `interview-${selected?.id}-${row.id}`;
        const expanded = expandedTask === drawerId;
        const toggle = () => setExpandedTask(expanded ? "" : drawerId);
        return <Fragment key={row.id}><tr data-benchmark-row data-task={row.id} data-cohort={row.cohort}
          className={interview ? "has-interview" : undefined} onClick={interview ? toggle : undefined}>
          <th scope="row">{interview ? <button className="task-interview-toggle" aria-expanded={expanded}
            aria-controls={drawerId} onClick={event => {event.stopPropagation(); toggle();}}>
            {human(row.id)} <span className="interview-affordance">{expanded ? "Hide" : "Interview"}</span>
          </button> : human(row.id)}<small className="row-sub">{row.cohortBadge.shortLabel} · {row.paperDiscipline ?? row.discipline}</small></th>
          <td>{selected ? formatBenchmarkScore(row.snapshotAScore) : "—"}</td>
          <td>{selected ? formatBenchmarkScore(row.finalABScore) : "—"}
            {compare && prior && <small className="row-sub">Previous Δ {formatRepairDelta(row.finalABScore === null || priorScore == null ? null : row.finalABScore - priorScore)}</small>}</td>
          <td>{selected ? formatRepairDelta(row.repairDelta) : "—"}</td>
          <td>{selected ? <Badge tone={outcome(row) === "Held" ? "amber" : "stone"}>{outcome(row)}</Badge> : "— awaiting Benchmark #1"}
            {interview?.failureReason && <small className="row-sub task-hold-reason">Harness hold reason: {interview.failureReason}</small>}</td>
          <td>{entry?.toolAudit?.mcp && <span className="row-sub">MCP: {human(entry.toolAudit.mcp.replaceAll("_", "-"))}</span>}
            {entry?.toolAudit?.toolkit || trial?.toolkit ? `Toolkit: ${human((entry?.toolAudit?.toolkit ?? trial?.toolkit ?? "").replaceAll("_", "-"))}` : !entry?.toolAudit?.mcp && "—"}
            {trial?.tools != null && <small className="row-sub">{trial.tools} tools recorded</small>}</td>
          <td>{entry?.calls ?? trial?.dispatches ?? "—"}</td><td data-benchmark-task-clock>{shortDuration(row.wallSeconds)}</td>
          <td data-benchmark-task-cost>{formatUsdCost(row.estCostUsd)}
            {row.cachedInputTokens !== null && <small className="row-sub">Cache {cacheRate(row.inputTokens ? row.cachedInputTokens / row.inputTokens : null)}</small>}</td>
        </tr>{interview && <tr id={drawerId} className="task-interview-drawer" hidden={!expanded}>
          <td colSpan={9}>{expanded && <TaskInterview interview={interview}/>}</td>
        </tr>}</Fragment>;
      })}</tbody>
    </table></div>
    {!rows.length && <p className="matrix-note">No open tasks match these filters.</p>}
    <aside className="paper sealed-holdout-strip" data-sealed-holdout-strip>8 Sealed Holdouts · Untouched · never task rows</aside>
    <section className="paper executive-takeaways" data-benchmark-observations data-benchmark-run={selected?.benchmarkRunId}
      aria-labelledby="benchmark-observations-title">
      <h2 id="benchmark-observations-title">Key Takeaways &amp; Next-Candidate Actions</h2>
      {selected && <p className="takeaway-run-label">{runLabel(selected, selectedIndex)}</p>}
      {takeaways.length ? <ul className="takeaway-list">{takeaways.map((item, index) =>
        <li key={index}><Badge tone={item.tag === "Win" ? "green" : "stone"}>{item.tag}</Badge>
          <div><h3>{item.title}</h3><p>{item.summary}</p></div></li>)}</ul>
        : <p>{selected ? "No executive takeaways synced for this completed benchmark." : "Available after the first completed Full Open-21 sweep is synced."}</p>}
    </section>
  </>;
}

export function Benchmarks({book, edition, page = "benchmarks", liveTelemetry}: {
  book: Book; edition: string; page?: "benchmarks" | "live"; liveTelemetry?: LiveTelemetryFeed;
}) {
  return <div className={`page-frame benchmarks-page distilled-page ${page}-page`}>
    <EvidenceTime book={book} edition={edition}/>
    {page === "benchmarks" ? <CompletedBenchmarks book={book}/> : <>
      <h1 id="live-heading">Live <small>Open-21 sweep telemetry</small></h1>
      <LiveRunnerPanel liveFeed={liveTelemetry}/>
    </>}
  </div>;
}
