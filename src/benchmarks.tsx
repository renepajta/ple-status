import {useMemo, useState} from "react";
import {Activity, Lock, Search} from "lucide-react";
import {
  BENCHMARK_DISCIPLINES, LIVE_RUNNER_STAGES, cellStateMeta, cohortMeta,
  computeOpen21Benchmarks, computeScoreTrends, estimateOpusCostUsd,
  formatBenchmarkScore, formatRepairDelta, formatUsdCost, liveStageMeta,
} from "../site/projection.mjs";
import {CURRENT_PROVENANCE, REUSED_A_OUTCOMES, runProvenance, withLiveBenchmarkScores} from "../site/benchmarks.mjs";
import type {BenchmarkCellClassification, Book, RunProvenance} from "./model";
import type {LiveTelemetryFeed} from "./telemetry";
import {Badge, Empty, EvidenceTime, human, shortDuration, utc} from "./ui";
import {CommandGraphPanel} from "./command-graph";

function BundleStrip({bundle, current = false, uniform = true, compact = false}: {
  bundle: RunProvenance; current?: boolean; uniform?: boolean; compact?: boolean;
}) {
  return <section className={`paper bundle-strip${current ? " current-bundle" : ""}${compact ? " compact-bundle" : ""}`} data-bundle-provenance>
    <div title={bundle.factoryLoop}><strong>Factory Loop</strong><span>{compact ? bundle.factoryLoop.split(/[ (·]/)[0] : bundle.factoryLoop}</span></div>
    <div title={`${bundle.harnessBundle.image} · ${bundle.harnessBundle.packs.join(" + ")} · ${bundle.modelConfig.model} ${bundle.modelConfig.solveEffort}/${bundle.modelConfig.fixEffort}`}>
      <strong>Harness Bundle</strong><span>{bundle.harnessBundle.label} · <code>{bundle.harnessBundle.commit}</code>
      {!compact && <> · <code>{bundle.harnessBundle.image}</code>
        {bundle.harnessBundle.packs.length > 0 && ` · ${bundle.harnessBundle.packs.join(" + ")}`}
        {" · Model/Effort: "}{bundle.modelConfig.model} {bundle.modelConfig.solveEffort}/{bundle.modelConfig.fixEffort}</>}</span></div>
    {!current && <small>{uniform ? "Uniform Harness Across All 21 Tasks" : "Mixed historical bundles; task provenance is shown per row"}</small>}
  </section>;
}

function Cell({cell}: {cell: BenchmarkCellClassification}) {
  return <span data-cell-state={cell.state} title={cell.description} className={`matrix-cell cell-${cell.state}`}>
    {cell.state === "unmeasured_hold" ? "Hold / N/E" : cell.displayValue}
    {cell.reusesSnapshotA && <small> · reuses A</small>}
  </span>;
}

function LiveRunnerPanel({liveFeed}: {liveFeed?: LiveTelemetryFeed}) {
  const [density, setDensity] = useState<"compact" | "full">("compact");
  const telemetry = liveFeed?.telemetry;
  const visible = telemetry && !telemetry.standby;
  const tokens = (n: number) => n >= 1_000_000 ? `${(n / 1_000_000).toFixed(2)}M` : `${(n / 1000).toFixed(1)}k`;
  return <section className="paper live-runner-panel" data-live-runner data-live-view={density} aria-labelledby="live-runner-title">
    <div className="live-runner-head">
      <div>
        <small>Real-Time 5-Second Telemetry{telemetry && ` · Captured ${utc(telemetry.captured_at_utc)}`}</small>
        <h2 id="live-runner-title">Live Runner · {visible ? `${telemetry.cycle}${telemetry.status === "completed" ? " · Completed" : ""}` : "Standby"}</h2>
        <p>{liveFeed?.endpointConfigured && !liveFeed.connected ? "Telemetry unavailable; retrying every 5 seconds." : telemetry?.isStale ? "Telemetry is stale; last valid snapshot shown." : "Public-safe telemetry · refreshes every 5 seconds while visible"}</p>
      </div>
      <div className="segmented" role="group" aria-label="Live runner column density">
        <button data-live-view-toggle="compact" aria-pressed={density === "compact"} onClick={() => setDensity("compact")}>Compact (6-col)</button>
        <button data-live-view-toggle="full" aria-pressed={density === "full"} onClick={() => setDensity("full")}>Full</button>
      </div>
    </div>
    <div className="live-totals-strip" data-live-totals>
      <div className="live-total-chip"><span>Active / Done Lanes</span><strong>{telemetry?.totals.active_lanes ?? 0} / {telemetry?.totals.completed_lanes ?? 0}</strong></div>
      <div className="live-total-chip" data-live-scored-mean><span>Live Scored Mean [A+B]</span><strong>{formatBenchmarkScore(telemetry?.totals.scored_mean_ab)}</strong><small>across {telemetry?.totals.scored_count ?? 0}/21 done</small></div>
      <div className="live-total-chip"><span>Calls · Input / Output</span><strong>{telemetry?.totals.completed_calls ?? 0} · {tokens(telemetry?.totals.cumulative_input_tokens ?? 0)} / {tokens(telemetry?.totals.cumulative_output_tokens ?? 0)}</strong></div>
      <div className="live-total-chip"><span>Est. Sweep Cost (USD)</span><strong data-live-sweep-cost>{formatUsdCost(telemetry?.estCostUsd)} est.</strong></div>
      <div className="live-total-chip"><span>Zero-Compaction Gate</span><Badge tone={telemetry?.compactionViolation ? "red" : "green"}>Compactions = {telemetry?.totals.compactions ?? 0}{!telemetry && " · awaiting telemetry"}</Badge></div>
    </div>
    <p className="matrix-note" data-live-cohort-denominators>
      File Rooms: {visible ? telemetry.lanes.filter(lane => lane.mode === "standalone").length : 0} / 13 · MCP Rooms: {visible ? telemetry.lanes.filter(lane => lane.mode === "live-mcp").length : 0} / 8 · 8 holdouts sealed untouched
    </p>
    <div className="live-host-bar" data-live-host-bar>
      <strong>VM {telemetry?.vm_size ?? "Standard_D48s_v5"} · {telemetry?.vcpus ?? 48} vCPU / {telemetry?.ram_gib ?? 188} GiB</strong>
      <span>CPU {telemetry ? `${telemetry.totals.host_cpu_pct.toFixed(1)}%` : "N/E"} · RAM {telemetry ? `${telemetry.totals.host_ram_used_gib.toFixed(1)} GiB` : "N/E"}</span>
    </div>
    {visible && telemetry.lanes.length ? <div className="bench-table-wrap">
      <table className="bench-table live-lanes-table">
        <thead><tr><th>Task / Room</th><th>Stage</th><th>Score (A → A+B)</th><th>Stage / Total Clock</th><th>Calls</th><th>Tokens · $ Est. · Compactions</th>
          {density === "full" && <><th>Queue / Model / Tool</th><th>Worker CPU / RAM</th></>}</tr></thead>
        <tbody>{telemetry.lanes.map(lane => {
          const stage = liveStageMeta(lane.stage, lane);
          return <tr key={lane.lane} data-live-lane={lane.lane}>
            <th scope="row">{human(lane.lane)}<small className="row-sub">{cohortMeta(lane.mode).shortLabel} · {lane.discipline}</small></th>
            <td><span className={`stage-pill ${stage.pillClass}`} data-stage-pill={stage.stage}>{stage.shortLabel}</span></td>
            <td data-live-score>{lane.score_ab !== null ? <strong className={REUSED_A_OUTCOMES.has(lane.repair_outcome) ? "live-score-reused" : "live-score-verified"}>
              {REUSED_A_OUTCOMES.has(lane.repair_outcome)
                ? `${(lane.score_ab * 100).toFixed(1)}% (reused A)`
                : `${lane.score_a === null ? "N/E" : `${(lane.score_a * 100).toFixed(1)}%`} → ${(lane.score_ab * 100).toFixed(1)}% (${formatRepairDelta(lane.score_a === null ? null : lane.score_ab - lane.score_a)})`}
            </strong> : "In progress…"}</td>
            <td>{shortDuration(lane.stage_wall_sec)} / {shortDuration(lane.total_wall_sec)}</td>
            <td>{lane.completed_calls}</td>
            <td>{tokens(lane.cumulative_input_tokens)} / {tokens(lane.cumulative_output_tokens)}
              <span className="row-sub" data-live-task-cost>Est. Cost ~{formatUsdCost(estimateOpusCostUsd({
                inputTokens: lane.cumulative_input_tokens, outputTokens: lane.cumulative_output_tokens, calls: lane.completed_calls,
              }))} · <b className={lane.compactions ? "text-red" : ""}>Compactions = {lane.compactions}</b></span></td>
            {density === "full" && <><td>{shortDuration(lane.queue_sec)} / {shortDuration(lane.model_sec)} / {shortDuration(lane.tool_sec)}</td>
              <td>{lane.worker_cpu_pct.toFixed(1)}% / {Math.round(lane.worker_ram_mib)} MiB</td></>}
          </tr>;
        })}</tbody>
      </table>
    </div> : <div className="live-standby-strip" data-live-standby><Activity size={16}/> Standby — 0 active worker lanes. Finished or stale idle lanes are hidden.</div>}
    <footer className="live-stage-legend" data-live-stage-legend>
      {LIVE_RUNNER_STAGES.map(stage => <span key={stage.stage} className={`stage-pill ${stage.pillClass}`} data-stage-legend-pill={stage.stage}>{stage.shortLabel}</span>)}
    </footer>
  </section>;
}

function Progress({book, liveTelemetry}: {book: Book; liveTelemetry?: LiveTelemetryFeed}) {
  const score = (value: number | null) => formatBenchmarkScore(value, 2);
  const lift = (value: number | null) => formatRepairDelta(value, 2);
  const scoredBook = useMemo(() => withLiveBenchmarkScores(book, liveTelemetry?.telemetry), [book, liveTelemetry?.telemetry]);
  const trends = useMemo(() => computeScoreTrends(scoredBook), [scoredBook]);
  const view = useMemo(() => computeOpen21Benchmarks(scoredBook), [scoredBook]);
  const completed = trends.milestones.filter(point => point.state === "completed" && point.beforeMean !== null && point.afterMean !== null);
  const latest = completed.at(-1)!;
  const telemetry = liveTelemetry?.telemetry;
  const running = telemetry?.status === "running";
  const notes = book.benchmarkObservations;
  const latestSweep = trends.open21Sweeps.filter(point => point.state === "completed" && point.beforeMean !== null)
    .sort((a, b) => String(a.timestamp).localeCompare(String(b.timestamp))).at(-1);
  const latestCount = telemetry && !telemetry.isStale ? telemetry.totals.scored_count : latestSweep?.scoredCount ?? 2;
  const latestCost = latestSweep ? view.summary.estCostUsd : latest.estCostUsd;
  const compactions = running ? telemetry.totals.compactions : latestSweep ? view.summary.totalCompactions : 0;
  const compactionViolation = running ? telemetry.compactionViolation : view.summary.zeroCompactionViolation;
  return <div className="progress-content">
    <h1 id="progress-heading">Progress <small>From anchor probes to verified Open-21</small></h1>
    <section className="progress-summary" aria-label="Four-card progress summary">
      <article className="paper"><small>Latest Verified [A+B] Mean</small><strong>{score(latest.afterMean)}</strong>
        <span>{score(latest.beforeMean)} → {score(latest.afterMean)} · {lift(latest.deltaMean)}</span><small>{latest.code} · {latest.scope}</small></article>
      <article className="paper"><small>Scored Coverage</small><strong>{latestCount}/21 <small>Open Tasks</small></strong><span>8 Holdouts Sealed Untouched</span><small>{running ? "Live F2.0 · completed lanes only" : latestSweep ? "Latest completed sweep" : "Verified canary only; full sweep pending"}</small></article>
      <article className="paper" data-benchmark-sweep-cost><small>Est. Sweep Cost</small><strong>{formatUsdCost(running ? telemetry.estCostUsd : latestCost)}</strong>
        <span>{running ? "Active sweep estimate · not billed usage" : latestSweep ? "Token-based estimate · not billed usage" : "$6.08 canary est. · full sweep pending"}</span>
        <Badge tone={compactionViolation ? "red" : "green"}>Compactions = {compactions ?? "N/E"} Gate</Badge></article>
      <article className="paper"><small>Active Run Status</small><strong>{running ? `${telemetry.totals.active_lanes} live` : "Standby"}</strong>
        <span>{running ? `${telemetry.totals.completed_lanes}/21 lanes done · ${telemetry.cycle}` : "No running sweep reported"}</span><a href="#live">Open Live Runner →</a></article>
    </section>
    <BundleStrip current bundle={running ? telemetry : latestSweep ?? CURRENT_PROVENANCE}/>
    <section className="paper progression-section" aria-labelledby="score-trends-title">
      <div className="section-row"><h2 id="score-trends-title">How We're Progressing</h2><small>Single-run scopes · no best-of composites</small></div>
      <div className="milestone-chart" role="img" aria-label="Candidate scores by milestone; different scopes are not like-for-like comparisons">
        {trends.milestones.map(point => <div key={point.id}>
          <strong>{point.afterMean === null ? "Pending" : score(point.afterMean)}</strong>
          <span className="milestone-track"><i style={{height: `${point.afterMean === null ? 0 : point.afterMean * 100}%`}}/></span>
          <small>{point.code}<br/>{point.scope}</small>
        </div>)}
      </div>
      <div className="bench-table-wrap"><table className="bench-table milestone-ledger" data-milestone-ledger>
        <thead><tr>{["Milestone", "Factory Loop", "Harness Bundle", "Scope", "Draft [A]", "Verified [A+B]", "Lift", "Delta Type", "Key Takeaway"].map(label => <th key={label}>{label}</th>)}</tr></thead>
        <tbody>{trends.milestones.map(point => {
          const legacy = point.factoryLoop.startsWith("Hermes");
          return <tr key={point.id} data-milestone={point.code}>
            <th scope="row">{point.code}<small className="row-sub">{point.timestamp ? utc(point.timestamp) : "Pending"}</small></th>
            <td title={point.factoryLoop}>{point.factoryLoop.split(/[ (·]/)[0]}</td>
            <td title={`${point.harnessBundle.image} · ${point.harnessBundle.packs.join(" + ")} · ${point.modelConfig.model} ${point.modelConfig.solveEffort}/${point.modelConfig.fixEffort}`}>
              {point.harnessBundle.label}<small className="row-sub">{point.harnessBundle.commit} · {point.modelConfig.model}</small></td>
            <td><Badge tone="stone">{point.scope}</Badge>{point.state === "partial" && <Badge tone="green">Live F2.0 · partial</Badge>}</td><td>{legacy ? "N/A · single snapshot" : score(point.beforeMean)}</td>
            <td>{score(point.afterMean)}{legacy && <small className="row-sub">Candidate · single snapshot, not A+B</small>}</td>
            <td>{lift(point.deltaMean)}</td><td><Badge tone={point.deltaType === "Loop + Harness changed" ? "amber" : "stone"}>{point.deltaType}</Badge></td>
            <td className="takeaway-cell">{point.note}</td>
          </tr>;
        })}</tbody>
      </table></div>
      <p className="matrix-note">Anchor probes compare candidates, not repair lift. Canary = 2 tasks; Open-21 = 21. Loop or harness changes prevent causal attribution from scores alone.</p>
    </section>
    <section className="paper compact-observations" data-benchmark-observations aria-labelledby="benchmark-observations-title">
      <h2 id="benchmark-observations-title">Post-Run Observations &amp; Score-Blind Takeaways</h2>
      {notes ? <div className="observation-columns">
        <div><strong>Post-run · {notes.run_id}</strong>{notes.observations.slice(0, 3).map((row, i) => <p key={i}><b>{row.title}.</b> {row.summary}</p>)}</div>
        <div><strong>Score-blind · captured before grading</strong>{notes.interviews.slice(0, 3).map((row, i) => <p key={i}><b>{row.title}.</b> {row.summary}</p>)}</div>
      </div> : <p>No completed Open-21 report yet. Canary: site-model repair reached 100%; broader transfer remains unverified. Score-blind watchpoints: authority precedence, load-case envelopes, 3D clearance and workbook-cache parity.</p>}
      {notes && <details><summary>Full reviewed findings ({notes.observations.length + notes.interviews.length})</summary>
        {[...notes.observations, ...notes.interviews].map((row, i) => <article key={i}><h3>{row.title}</h3><p>{row.summary}</p>
          {row.theme && <Badge tone="purple">{row.theme}</Badge>}
          {row.confidence && <p>Confidence: {row.confidence}</p>}
          {row.suspectedWeakPoints?.length ? <p>Suspected weak points: {row.suspectedWeakPoints.join(" · ")}</p> : null}
          {row.missingInputs?.length ? <p>Missing inputs: {row.missingInputs.join(" · ")}</p> : null}
          {row.taskLists?.map((list, n) => <p key={n}>{list.label}: {list.ids.join(", ")}</p>)}
        </article>)}
      </details>}
    </section>
  </div>;
}

function TaskMatrix({book, liveTelemetry}: {book: Book; liveTelemetry?: LiveTelemetryFeed}) {
  const [query, setQuery] = useState("");
  const [ring, setRing] = useState("");
  const [cohort, setCohort] = useState("");
  const [discipline, setDiscipline] = useState("");
  const [state, setState] = useState("");
  const [arm, setArm] = useState<"candidate" | "control">("candidate");
  const scoredBook = useMemo(() => withLiveBenchmarkScores(book, liveTelemetry?.telemetry), [book, liveTelemetry?.telemetry]);
  const view = useMemo(() => computeOpen21Benchmarks(scoredBook, {arm}), [scoredBook, arm]);
  const hasControl = book.activity.some(run => run.abBenchmarks?.some(entry => entry.arm === "control"));
  const rows = view.rows.filter(row => (!query || `${row.id} ${human(row.id)}`.toLowerCase().includes(query.toLowerCase())) &&
    (!ring || row.ring === ring) && (!cohort || row.cohort === cohort) && (!discipline || row.discipline === discipline) &&
    (!state || row.cellStateAB.state === state));
  const identities = new Set(view.rows.filter(row => row.runId).map(row => JSON.stringify([row.factoryLoop, row.harnessBundle, row.modelConfig])));
  const historical = useMemo(() => computeScoreTrends(book).milestones.filter(point =>
    point.factoryLoop.startsWith("Hermes")), [book]);
  return <>
    <h1 id="tasks-heading">Tasks <small>21-task A → A+B &amp; $ Est. Cost Matrix</small></h1>
    <BundleStrip compact bundle={view} uniform={identities.size <= 1}/>
    <div className="filters benchmark-filters paper">
      <label>Find open task<span className="search-field"><Search size={14}/><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Task name or slug"/></span></label>
      <label>Ring<select value={ring} onChange={event => setRing(event.target.value)}><option value="">All Open (21)</option><option value="anchor">Anchor (8)</option><option value="openWave">Open Wave (13)</option></select></label>
      <label>Room Type<select value={cohort} onChange={event => setCohort(event.target.value)}><option value="">All rooms</option><option value="standalone">File Room (13)</option><option value="live-mcp">MCP Room (8)</option></select></label>
      <label>Discipline<select value={discipline} onChange={event => setDiscipline(event.target.value)}><option value="">All disciplines</option>{BENCHMARK_DISCIPLINES.map(name => <option key={name}>{name}</option>)}</select></label>
      <label>Cell State<select value={state} onChange={event => setState(event.target.value)}><option value="">All states</option>{["measured_zero", "reused_a", "unmeasured_hold"].map(value => <option key={value} value={value}>{cellStateMeta(value as "measured_zero" | "reused_a" | "unmeasured_hold").label}</option>)}</select></label>
      {hasControl && <label>Arm<select value={arm} onChange={event => setArm(event.target.value as "candidate" | "control")}><option value="candidate">Candidate</option><option value="control">Control</option></select></label>}
    </div>
    <div className="inline-summaries" data-cohort-breakdown>
      <Badge tone="blue">File Room 13</Badge><Badge tone="purple">MCP Room 8</Badge>
      {view.disciplines.map(item => <span key={item.discipline} title={item.discipline}>{item.discipline.split(" / ")[0]} {item.scoredTasks}/{item.totalTasks}</span>)}
      <small role="status">{rows.length}/21 shown · {view.summary.scoredCount}/21 scored</small>
    </div>
    {rows.length ? <div className="paper bench-table-wrap bench-matrix-wrap"><table className="bench-table bench-matrix-table">
      <thead><tr><th>Open Task</th><th>Room Type</th><th>Ring</th><th>Discipline</th><th>Draft [A]</th><th>Verified [A+B]</th><th>Lift</th><th>Compactions</th><th>$ Est. Cost</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.id} data-benchmark-row data-task={row.id} data-ring={row.ring} data-cohort={row.cohort} data-cell-state={row.cellStateAB.state}>
        <th scope="row" title={`${row.id} · Factory Loop: ${row.factoryLoop} · Harness Bundle: ${row.harnessBundle.label} · ${row.harnessBundle.commit} · ${row.harnessBundle.image}`}>
          {human(row.id)}{row.runId === "live-f20" ? <Badge tone="green">Live F2.0</Badge> : /canary/i.test(row.factoryLoop) && <Badge tone="blue">Canary F2.0 · 2/2 canary</Badge>}{identities.size > 1 && <small className="row-sub">{row.harnessBundle.label} · {row.harnessBundle.commit}</small>}</th>
        <td><Badge tone={row.cohortBadge.tone}>{row.cohortBadge.shortLabel}</Badge></td>
        <td>{row.ringLabel}</td><td title={row.discipline}>{row.discipline.split(" / ")[0]}</td>
        <td><Cell cell={row.cellStateA}/></td><td><Cell cell={row.cellStateAB}/></td><td>{formatRepairDelta(row.repairDelta)}</td>
        <td><span className={row.compactionViolation ? "text-red" : ""}>{row.compactions ?? "N/E"}{row.compactionViolation && " VIOLATION"}</span></td>
        <td data-benchmark-task-cost>{formatUsdCost(row.estCostUsd)}</td>
      </tr>)}</tbody>
    </table></div> : <Empty>No matching tasks. <button className="text-link" onClick={() => {setQuery(""); setRing(""); setCohort(""); setDiscipline(""); setState("");}}>Clear filters</button></Empty>}
    <div className="inline-summaries cell-state-legend" data-cell-state-legend aria-label="Four-state cell taxonomy">
      {(["measured_zero", "reused_a", "unmeasured_hold", "sealed_holdout"] as const).map(value => <span key={value} data-legend-state={value} title={cellStateMeta(value).description}><Badge tone={cellStateMeta(value).tone}>{cellStateMeta(value).label}</Badge></span>)}
      <small>$ = token-based estimate, not billed usage · N/E ≠ zero</small>
    </div>
    <aside className="paper sealed-holdout-strip" data-sealed-holdout-strip data-cell-state="sealed_holdout"><Lock size={15}/><strong>8 Sealed Holdouts</strong> · Untouched · aggregate-only, never task rows</aside>
    <section className="paper historical-inventory" data-historical-scores><h2>Historical Pre-F2.0 Runs · Measured Scores</h2>
      <div className="bench-table-wrap"><table className="bench-table"><thead><tr><th>Run</th><th>Score</th><th>Denominator</th><th>Harness Bundle</th><th>Model</th></tr></thead>
        <tbody>{historical.map(point => <tr key={point.id}><th>{point.code}</th><td><strong>{formatBenchmarkScore(point.afterMean, 2)}</strong></td>
          <td><Badge tone="stone">{point.scope}</Badge></td><td>{point.harnessBundle.label} · {point.harnessBundle.commit}</td><td>{point.modelConfig.model}</td></tr>)}</tbody>
      </table></div>
    </section>
    <section className="paper historical-inventory"><h2>Historical Pre-F2.0 Attempt Inventory ({book.runs.length} records)</h2>
      <div className="bench-table-wrap"><table className="bench-table"><thead><tr><th>Task</th><th>Candidate</th><th>Factory Loop</th><th>Harness Bundle</th><th>Model</th><th>Score</th><th>State</th></tr></thead>
        <tbody>{book.runs.filter(run => !book.rings.sealedHoldout.includes(run.task)).map(run => {
          const provenance = runProvenance({}, run.version ?? run.track);
          return <tr key={run.id} data-run-card><th>{human(run.task)}</th><td>{run.version ?? run.track}</td>
            <td>{run.track === "hermes" ? provenance.factoryLoop : `${human(run.track)} historical · single snapshot`}</td><td>{provenance.harnessBundle.label} · commit/image not recorded</td>
            <td>{run.model ?? "Not recorded"}</td><td>{formatBenchmarkScore(run.score)}</td><td>{run.state}</td></tr>;
        })}</tbody></table></div>
    </section>
  </>;
}

export function Benchmarks({book, edition, page = "progress", liveTelemetry}: {
  book: Book; edition: string; page?: "progress" | "tasks" | "live"; liveTelemetry?: LiveTelemetryFeed;
}) {
  return <div className={`page-frame benchmarks-page distilled-page ${page}-page`}>
    <EvidenceTime book={book} edition={edition}/>
    {page === "progress" ? <Progress book={book} liveTelemetry={liveTelemetry}/>
      : page === "tasks" ? <TaskMatrix book={book} liveTelemetry={liveTelemetry}/>
      : <><h1 id="live-heading">Live <small>Open-21 sweep telemetry</small></h1>
        <CommandGraphPanel graph={liveTelemetry?.telemetry?.command_graph ?? liveTelemetry?.commandGraph ?? book.command_graph}
          sealedIds={book.rings.sealedHoldout} liveConnected={Boolean(liveTelemetry?.graphConnected || (liveTelemetry?.connected && liveTelemetry.telemetry?.command_graph))}/>
        <BundleStrip bundle={liveTelemetry?.telemetry ?? CURRENT_PROVENANCE}/><LiveRunnerPanel liveFeed={liveTelemetry}/></>}
  </div>;
}
