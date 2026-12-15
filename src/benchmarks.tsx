import {useEffect, useMemo, useState} from "react";
import {
  Activity,
  Check,
  CircleDashed,
  Cpu,
  Layers,
  Lock,
  Radio,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import {
  BENCHMARK_DISCIPLINES,
  LIVE_MCP_OPEN_TASKS,
  LIVE_RUNNER_STAGES,
  STANDALONE_OPEN_TASKS,
  cellStateMeta,
  cohortForTask,
  cohortMeta,
  computeOpen21Benchmarks,
  computeScoreTrends,
  estimateOpusCostUsd,
  formatBenchmarkScore,
  formatRepairDelta,
  formatUsdCost,
  liveStageMeta,
} from "../site/projection.mjs";
import type {
  AnchorProbeTrendPoint,
  BenchmarkCellClassification,
  BenchmarkObservation,
  Book,
  CohortBadgeMeta,
  LiveTelemetryState,
  Open21StagePipeline,
  Open21SweepTrendPoint,
  ScoreTrendsView,
  StageState,
} from "./model";
import type {LiveTelemetryFeed} from "./telemetry";
import {Badge, Empty, EvidenceTime, human, SectionHead, shortDuration, utc} from "./ui";

function stageBadge(state: StageState): {
  label: string;
  tone: "stone" | "green" | "amber" | "blue" | "purple" | "red";
} {
  switch (state) {
    case "completed":
      return {label: "Completed", tone: "green"};
    case "running":
      return {label: "Running", tone: "blue"};
    case "skipped":
      return {label: "Skipped · Clean", tone: "stone"};
    case "rolled_back":
      return {label: "Rolled Back to A", tone: "amber"};
    case "failed":
      return {label: "Failed", tone: "red"};
    default:
      return {label: "Pending Gate", tone: "stone"};
  }
}

function rollbackBadge(state: Open21StagePipeline["atomicRollback"]): {
  label: string;
  tone: "stone" | "green" | "amber" | "blue";
} {
  if (state === "rolled_back_to_A") {
    return {label: "Atomic Rollback · Restored Snapshot A", tone: "amber"};
  }
  if (state === "clean_locked") {
    return {label: "Snapshot A Guard · Clean Lock [A+B]", tone: "green"};
  }
  return {label: "Snapshot A Guard Armed · Standby", tone: "blue"};
}

function formatCompactTokens(tokens: number | null | undefined): string {
  if (tokens === null || tokens === undefined || !Number.isFinite(tokens)) return "N/E";
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(2)}M`;
  if (tokens >= 1_000) return `${(tokens / 1_000).toFixed(1)}k`;
  return String(Math.round(tokens));
}

function CellStateView({cell}: {cell: BenchmarkCellClassification}) {
  if (cell.state === "unmeasured_hold") {
    return (
      <div className="bench-cell-state" data-cell-state="unmeasured_hold">
        <Badge tone={cell.tone}>{cell.shortLabel}</Badge>
      </div>
    );
  }
  if (cell.state === "measured_zero") {
    return (
      <div className="bench-cell-state" data-cell-state="measured_zero">
        <strong className="bench-score-zero">{cell.displayValue}</strong>
        <Badge tone="red">Measured Zero</Badge>
      </div>
    );
  }
  if (cell.state === "reused_a") {
    return (
      <div className="bench-cell-state" data-cell-state="reused_a">
        <strong className="bench-score-val">{cell.displayValue}</strong>
        <Badge tone={cell.tone}>{cell.shortLabel}</Badge>
      </div>
    );
  }
  return (
    <div className="bench-cell-state" data-cell-state={cell.state}>
      <strong className="bench-score-val">{cell.displayValue}</strong>
      <Badge tone="green">{cell.shortLabel}</Badge>
    </div>
  );
}

function RoomBadge({meta}: {meta: Pick<CohortBadgeMeta, "title" | "tone" | "shortLabel">}) {
  return <span title={meta.title}><Badge tone={meta.tone}>{meta.shortLabel}</Badge></span>;
}

function LiveRunnerPanel({
  liveFeed,
}: {
  liveFeed?: LiveTelemetryFeed;
}) {
  const [liveView, setLiveView] = useState<"compact" | "full">("compact");
  const telemetry: LiveTelemetryState | null = liveFeed?.telemetry ?? null;
  const isRunning = telemetry?.status === "running" && !telemetry.standby;
  const hasVisibleLanes = Boolean(telemetry && !telemetry.standby && telemetry.lanes.length > 0);
  const vcpus = telemetry?.vcpus ?? 48;
  const ramGib = Math.round(telemetry?.ram_gib ?? 188);
  const cpuPct = telemetry ? Math.min(100, Math.max(0, telemetry.totals.host_cpu_pct)) : null;
  const ramUsedGib = telemetry ? telemetry.totals.host_ram_used_gib : null;
  const ramPct =
    telemetry && telemetry.ram_gib > 0
      ? Math.min(100, Math.max(0, (telemetry.totals.host_ram_used_gib / telemetry.ram_gib) * 100))
      : null;

  return (
    <section
      className="paper live-runner-panel"
      aria-labelledby="live-runner-title"
      data-live-runner
      data-live-view={liveView}
    >
      <div className="live-runner-head">
        <div>
          <div className="live-runner-kicker">
            {isRunning ? <span className="live-pulse-dot" aria-hidden="true"/> : <Radio size={15} aria-hidden="true"/>}
            <span>Real-Time 5-Second Telemetry</span>
            {telemetry?.captured_at_utc && (
              <small>· Captured {utc(telemetry.captured_at_utc)}</small>
            )}
          </div>
          <h2 id="live-runner-title">
            {isRunning
              ? `Live Runner · ${telemetry?.cycle || "Active Evaluation Sweep"}`
              : "Live Runner · Standby"}
          </h2>
          <p>
            {telemetry
              ? telemetry.standby
                ? telemetry.isStale
                  ? "Last telemetry snapshot exceeded the 180s freshness window while non-running; stale lane rows are suppressed."
                  : "Runner idle with zero active lanes. Cumulative sweep counters reset cleanly on the next run."
                : `${telemetry.model_name || "Pinned solver"} · solve effort: ${telemetry.solve_effort || "high"} · fix effort: ${telemetry.fix_effort || "medium"} · uniform harness across all 21 tasks`
              : liveFeed?.endpointConfigured
                ? "Polling public-safe /v1/telemetry every 5s when visible; awaiting active sweep snapshot."
                : "Offline document mode (zero network requests); live 5s polling activates automatically over HTTP/HTTPS."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="segmented" role="group" aria-label="Live runner column density">
            <button
              type="button"
              data-live-view-toggle="compact"
              aria-pressed={liveView === "compact"}
              onClick={() => setLiveView("compact")}
            >
              Compact (5-col)
            </button>
            <button
              type="button"
              data-live-view-toggle="full"
              aria-pressed={liveView === "full"}
              onClick={() => setLiveView("full")}
            >
              Full
            </button>
          </div>
        </div>
      </div>

      <div className="live-totals-strip" data-live-totals>
        <div className="live-total-chip">
          <span>Active / Done Lanes</span>
          <strong>
            {telemetry ? `${telemetry.totals.active_lanes} / ${telemetry.totals.completed_lanes}` : "0 / 0"}
          </strong>
        </div>
        <div className="live-total-chip">
          <span>Retained Sweep Calls</span>
          <strong>{telemetry ? telemetry.totals.completed_calls.toLocaleString() : "0"}</strong>
        </div>
        <div className="live-total-chip">
          <span>Tokens &amp; Est. Cost</span>
          <strong>
            {telemetry
              ? `${formatCompactTokens(telemetry.totals.cumulative_input_tokens)} in / ${formatCompactTokens(telemetry.totals.cumulative_output_tokens)} out`
              : "0 in / 0 out"}
          </strong>
          <span className="est-cost" data-live-sweep-cost title="Estimated USD using Opus 5.5 ephemeral prompt-cache rates; not billed usage.">
            {telemetry?.estCostUsd != null ? `~${formatUsdCost(telemetry.estCostUsd)} est.` : "—"}
          </span>
        </div>
        <div className="live-total-chip">
          <span>Iron Law Compactions</span>
          <div>
            {telemetry?.compactionViolation ? (
              <Badge tone="red">
                <ShieldAlert/> ALERT · Compactions = {telemetry.totals.compactions}
              </Badge>
            ) : (
              <Badge tone="green">
                <ShieldCheck/> Compactions = 0
              </Badge>
            )}
          </div>
        </div>
      </div>

      <p className="matrix-note" data-live-cohort-denominators>
        Dataset room types · File Rooms: {hasVisibleLanes ? telemetry?.lanes.filter(lane => lane.mode === "standalone").length : 0} / {STANDALONE_OPEN_TASKS.length}
        {" · "}MCP Rooms: {hasVisibleLanes ? telemetry?.lanes.filter(lane => lane.mode === "live-mcp").length : 0} / {LIVE_MCP_OPEN_TASKS.length}
        {" "}(identical harness config on all tasks)
      </p>

      {liveView === "full" && (
        <div className="live-host-bar" data-live-host-bar>
          <div className="live-host-title">
            <Cpu size={16} aria-hidden="true"/>
            <strong>
              Host {vcpus}-vCPU / {ramGib}-GiB
            </strong>
            <span>({telemetry?.vm_size ?? "Standard_D48s_v5"})</span>
          </div>
          <div className="live-host-meters">
            <div className="live-meter">
              <div className="live-meter-label">
                <span>Host CPU</span>
                <strong>{cpuPct !== null ? `${cpuPct.toFixed(1)}%` : "Standby"}</strong>
              </div>
              <div className="live-meter-track" aria-hidden="true">
                <span style={{width: `${cpuPct ?? 0}%`}}/>
              </div>
            </div>
            <div className="live-meter">
              <div className="live-meter-label">
                <span>Host RAM</span>
                <strong>
                  {ramUsedGib !== null ? `${ramUsedGib.toFixed(1)} / ${ramGib} GiB` : `Standby / ${ramGib} GiB`}
                </strong>
              </div>
              <div className="live-meter-track" aria-hidden="true">
                <span style={{width: `${ramPct ?? 0}%`}}/>
              </div>
            </div>
          </div>
        </div>
      )}

      {hasVisibleLanes && telemetry ? (
        <div className="bench-table-wrap live-lanes-wrap">
          <table className="bench-table live-lanes-table">
            <thead>
              <tr>
                <th scope="col">Task</th>
                <th scope="col">Stage</th>
                <th scope="col">Stage / Total Clock</th>
                <th scope="col">Calls</th>
                <th scope="col">Tokens &amp; Compactions</th>
                {liveView === "full" && <th scope="col">Queue / Model / Tool</th>}
                {liveView === "full" && <th scope="col">Worker CPU % / RAM MiB</th>}
              </tr>
            </thead>
            <tbody>
              {telemetry.lanes.map(lane => {
                const stMeta = lane.stageMeta ?? liveStageMeta(lane.stage);
                const cBadge = lane.modeBadge ?? cohortMeta(lane.mode);
                return (
                  <tr key={lane.lane} data-live-lane={lane.lane}>
                    <th scope="row">
                      <div className="live-lane-task">
                        <strong>{human(lane.lane)}</strong>
                        <div className="live-lane-tags">
                          <RoomBadge meta={cBadge}/>
                          <small>{lane.discipline}</small>
                        </div>
                      </div>
                    </th>
                    <td>
                      <span
                        className={`stage-pill ${stMeta.pillClass}`}
                        data-stage-pill={stMeta.stage}
                      >
                        <b className="stage-pill-num">{stMeta.stage}</b>
                        <span>{stMeta.label}</span>
                      </span>
                    </td>
                    <td className="bench-num">
                      {shortDuration(lane.stage_wall_sec)} / {shortDuration(lane.total_wall_sec)}
                    </td>
                    <td className="bench-num">{lane.completed_calls.toLocaleString()}</td>
                    <td>
                      <div className="live-lane-tokens">
                        <span className="bench-num">
                          {formatCompactTokens(lane.cumulative_input_tokens)} in /{" "}
                          {formatCompactTokens(lane.cumulative_output_tokens)} out
                        </span>
                        <span className="est-cost" data-live-task-cost>
                          Est. Cost ~{formatUsdCost(estimateOpusCostUsd({
                            inputTokens: lane.cumulative_input_tokens,
                            outputTokens: lane.cumulative_output_tokens,
                            calls: lane.completed_calls,
                          }))}
                        </span>
                        {lane.compactions > 0 ? (
                          <Badge tone="red">
                            <ShieldAlert/> Compactions = {lane.compactions}
                          </Badge>
                        ) : (
                          <Badge tone="green">Compactions = 0</Badge>
                        )}
                      </div>
                    </td>
                    {liveView === "full" && (
                      <td className="bench-num">
                        {shortDuration(lane.queue_sec)} / {shortDuration(lane.model_sec)} /{" "}
                        {shortDuration(lane.tool_sec)}
                      </td>
                    )}
                    {liveView === "full" && (
                      <td className="bench-num">
                        {lane.worker_cpu_pct.toFixed(1)}% · {Math.round(lane.worker_ram_mib)} MiB
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="live-standby-strip" data-live-standby>
          <Activity size={16} aria-hidden="true"/>
          <span>
            <strong>Standby — 0 active worker lanes.</strong> Stale or finished fallback rows are hidden automatically;
            cumulative sweep totals remain pinned across container exits while a sweep is running and clear once idle.
          </span>
        </div>
      )}

      <footer className="live-stage-legend" aria-label="Outer-harness 6-stage legend" data-live-stage-legend>
        <span className="live-legend-label">6-Stage Harness Legend:</span>
        {LIVE_RUNNER_STAGES.map(item => (
          <span key={item.stage} className={`stage-pill ${item.pillClass}`} data-stage-legend-pill={item.stage}>
            <b className="stage-pill-num">{item.stage}</b>
            <span>{item.label}</span>
          </span>
        ))}
      </footer>
    </section>
  );
}

function BenchmarkNotes({rows}: {rows: BenchmarkObservation[]}) {
  return (
    <div className="takeaway-grid">
      {rows.map((row, index) => (
        <article key={index} className="paper takeaway-card" data-benchmark-note={row.kind}>
          <small>{row.kind}</small>
          <h3>{row.title}</h3>
          <p>{row.summary}</p>
          {row.taskLists?.map((list, listIndex) => (
            <details key={listIndex} className="takeaway-tasks" data-benchmark-task-list>
              <summary>{list.label} ({list.ids.length})</summary>
              <ul>
                {list.ids.map(id => {
                  const meta = cohortMeta(cohortForTask(id));
                  return (
                    <li key={id}>
                      <span><strong>{human(id)}</strong> <code>{id}</code></span>
                      <RoomBadge meta={meta}/>
                    </li>
                  );
                })}
              </ul>
            </details>
          ))}
        </article>
      ))}
    </div>
  );
}

function Open21SweepsChart({points}: {points: Open21SweepTrendPoint[]}) {
  const width = 720;
  const height = 240;
  const padLeft = 56;
  const padRight = 36;
  const padTop = 26;
  const padBottom = 56;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const xFor = (idx: number) =>
    points.length <= 1
      ? Math.round(padLeft + plotW / 2)
      : Math.round(padLeft + (idx * plotW) / (points.length - 1));
  const yFor = (score: number) => Math.round(padTop + plotH - Math.max(0, Math.min(1, score)) * plotH);

  const scoredBefore = points
    .map((p, i) => (p.beforeMean !== null ? {x: xFor(i), y: yFor(p.beforeMean)} : null))
    .filter((v): v is {x: number; y: number} => v !== null);
  const scoredAfter = points
    .map((p, i) => (p.afterMean !== null ? {x: xFor(i), y: yFor(p.afterMean)} : null))
    .filter((v): v is {x: number; y: number} => v !== null);

  return (
    <div className="trends-svg-wrap" data-trends-desktop-svg="open21">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Full Open-21 Sweeps Before Repair A versus After Repair A+B score progression"
      >
        {[0, 25, 50, 75, 100].map(pct => {
          const y = yFor(pct / 100);
          return (
            <g key={pct}>
              <line x1={padLeft} y1={y} x2={width - padRight} y2={y} className="trend-grid-line"/>
              <text x={padLeft - 8} y={y + 4} textAnchor="end" className="trend-axis-label">
                {pct}%
              </text>
            </g>
          );
        })}

        {scoredBefore.length > 1 && (
          <polyline
            fill="none"
            className="trend-line-before"
            points={scoredBefore.map(pt => `${pt.x},${pt.y}`).join(" ")}
          />
        )}
        {scoredAfter.length > 1 && (
          <polyline
            fill="none"
            className="trend-line-after"
            points={scoredAfter.map(pt => `${pt.x},${pt.y}`).join(" ")}
          />
        )}

        {points.map((pt, idx) => {
          const cx = xFor(idx);
          const pendingY = yFor(0.5);
          return (
            <g key={pt.id}>
              <line x1={cx} y1={padTop} x2={cx} y2={padTop + plotH} className="trend-slot-guide"/>
              {pt.beforeMean !== null && pt.afterMean !== null ? (
                <>
                  <circle cx={cx} cy={yFor(pt.beforeMean)} r={5} className="trend-dot-before"/>
                  <circle cx={cx} cy={yFor(pt.afterMean)} r={6} className="trend-dot-after"/>
                  <text x={cx} y={Math.max(16, yFor(pt.afterMean) - 10)} textAnchor="middle" className="trend-val-label">
                    {formatBenchmarkScore(pt.beforeMean)} → {formatBenchmarkScore(pt.afterMean)}
                  </text>
                </>
              ) : (
                <>
                  <circle cx={cx} cy={pendingY} r={6} className="trend-dot-pending"/>
                  <text x={cx} y={pendingY - 12} textAnchor="middle" className="trend-pending-label">
                    Pending Pre-Spend Gate
                  </text>
                </>
              )}
              <text x={cx} y={height - 28} textAnchor="middle" className="trend-x-title">
                {pt.code}
              </text>
              <text x={cx} y={height - 11} textAnchor="middle" className="trend-x-denom">
                {pt.scoredCount}/{pt.totalTasks} scored · {pt.comparableCount}/{pt.totalTasks} comp
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function AnchorProbesChart({points}: {points: AnchorProbeTrendPoint[]}) {
  const width = 720;
  const height = 250;
  const padLeft = 56;
  const padRight = 40;
  const padTop = 28;
  const padBottom = 60;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const xFor = (idx: number) =>
    points.length <= 1
      ? Math.round(padLeft + plotW / 2)
      : Math.round(padLeft + (idx * plotW) / (points.length - 1));
  const yFor = (score: number) => Math.round(padTop + plotH - Math.max(0, Math.min(1, score)) * plotH);

  return (
    <div className="trends-svg-wrap" data-trends-desktop-svg="anchor">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Targeted R&D and Anchor-8 single-run probes with explicit task denominators"
      >
        {[0, 25, 50, 75, 100].map(pct => {
          const y = yFor(pct / 100);
          return (
            <g key={pct}>
              <line x1={padLeft} y1={y} x2={width - padRight} y2={y} className="trend-grid-line"/>
              <text x={padLeft - 8} y={y + 4} textAnchor="end" className="trend-axis-label">
                {pct}%
              </text>
            </g>
          );
        })}

        {points.map((pt, idx) => {
          const cx = xFor(idx);
          const ctrlY = pt.controlMean !== null ? yFor(pt.controlMean) : null;
          const candY = pt.candidateMean !== null ? yFor(pt.candidateMean) : null;
          const topY =
            ctrlY !== null && candY !== null
              ? Math.min(ctrlY, candY)
              : candY ?? ctrlY ?? yFor(0.5);
          return (
            <g key={pt.id}>
              <line x1={cx} y1={padTop} x2={cx} y2={padTop + plotH} className="trend-slot-guide"/>
              {ctrlY !== null && candY !== null && (
                <line x1={cx} y1={ctrlY} x2={cx} y2={candY} className="trend-pair-stem"/>
              )}
              {ctrlY !== null && (
                <circle
                  cx={cx}
                  cy={ctrlY}
                  r={5}
                  className={pt.isFullAnchor8 ? "trend-dot-before" : "trend-dot-subset-ctrl"}
                />
              )}
              {candY !== null && (
                <circle
                  cx={cx}
                  cy={candY}
                  r={pt.isFullAnchor8 ? 7 : 5}
                  className={pt.isFullAnchor8 ? "trend-dot-after" : "trend-dot-subset-cand"}
                />
              )}
              <text x={cx} y={Math.max(16, topY - 10)} textAnchor="middle" className="trend-val-label">
                {pt.controlMean !== null && pt.candidateMean !== null
                  ? `${formatBenchmarkScore(pt.controlMean)} → ${formatBenchmarkScore(pt.candidateMean)}`
                  : formatBenchmarkScore(pt.candidateMean)}
              </text>
              <text x={cx} y={height - 30} textAnchor="middle" className="trend-x-title">
                {pt.code}
              </text>
              <text x={cx} y={height - 12} textAnchor="middle" className="trend-x-denom">
                {pt.scoredCount}/{pt.totalTasks} scored · {pt.comparableCount}/{pt.totalTasks} comp
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function ScoreTrendsSection({
  trends,
  highlighted,
}: {
  trends: ScoreTrendsView;
  highlighted: boolean;
}) {
  const [scope, setScope] = useState<"all" | "open21" | "anchor_probes">("all");
  const showOpen21 = scope === "all" || scope === "open21";
  const showAnchors = scope === "all" || scope === "anchor_probes";

  return (
    <section
      id="trends"
      className={`bench-section trends-section ${highlighted ? "trends-highlighted" : ""}`}
      aria-labelledby="score-trends-title"
      data-score-trends
    >
      <div className="section-row">
        <div>
          <h2 id="score-trends-title">
            <TrendingUp size={18} aria-hidden="true" style={{display: "inline", verticalAlign: "-3px", marginRight: ".4rem"}}/>
            Score Trends · Separated Campaign Scopes
          </h2>
          <p>{trends.compositePolicy}</p>
        </div>
        <div className="segmented" role="group" aria-label="Score trends scope filter" data-trends-scope>
          <button type="button" aria-pressed={scope === "all"} onClick={() => setScope("all")}>
            Both Scopes
          </button>
          <button type="button" aria-pressed={scope === "open21"} onClick={() => setScope("open21")}>
            Full Open-21 Sweeps
          </button>
          <button type="button" aria-pressed={scope === "anchor_probes"} onClick={() => setScope("anchor_probes")}>
            Targeted Anchor-8 Probes
          </button>
        </div>
      </div>

      {showOpen21 && (
        <article className="paper trends-card" data-trends-panel="open21">
          <div className="trends-card-head">
            <div>
              <h3>Full Open-21 Sweeps (F1.0 → F1.1 → F2.0)</h3>
              <p>
                Paired <strong>Before (A)</strong> vs <strong>After (A+B)</strong> checkpoints across all 21 open tasks
                (13 File Rooms + 8 MCP Rooms). Unrun sweeps remain explicitly held at the pre-spend gate.
              </p>
            </div>
            <div className="trends-legend">
              <span><i className="legend-swatch swatch-before" aria-hidden="true"/> Before (A)</span>
              <span><i className="legend-swatch swatch-after" aria-hidden="true"/> After (A+B)</span>
            </div>
          </div>

          <Open21SweepsChart points={trends.open21Sweeps}/>

          <ul className="trends-mobile-list" aria-label="Full Open-21 sweeps list">
            {trends.open21Sweeps.map(pt => (
              <li key={pt.id} className="trends-mobile-item" data-trend-item={pt.id}>
                <div className="trends-mobile-top">
                  <strong>{pt.label}</strong>
                  <Badge tone={pt.state === "completed" ? "green" : "stone"}>
                    {pt.state === "completed" ? "Completed" : "Pending Gate"}
                  </Badge>
                </div>
                <p className="trends-mobile-denom">{pt.denominatorLabel}</p>
                <dl className="trends-mobile-metrics">
                  <div>
                    <dt>Before (A)</dt>
                    <dd>{formatBenchmarkScore(pt.beforeMean)}</dd>
                  </div>
                  <div>
                    <dt>After (A+B)</dt>
                    <dd>{formatBenchmarkScore(pt.afterMean)}</dd>
                  </div>
                  <div>
                    <dt>Net Delta</dt>
                    <dd>{formatRepairDelta(pt.deltaMean)}</dd>
                  </div>
                </dl>
                <small>{pt.subtitle}</small>
              </li>
            ))}
          </ul>
        </article>
      )}

      {showAnchors && (
        <article className="paper trends-card" data-trends-panel="anchor_probes">
          <div className="trends-card-head">
            <div>
              <h3>Targeted R&amp;D / Anchor-8 Probes (H6 → H8.3 → H8.4 → H13)</h3>
              <p>
                Single-run Anchor-8 development probes with exact <code>scored / comparable</code> denominators. Subset
                probes (1-task or 2-task) are never merged with full 8-anchor runs into synthetic campaign composites.
              </p>
            </div>
            <div className="trends-legend">
              <span><i className="legend-swatch swatch-before" aria-hidden="true"/> Control</span>
              <span><i className="legend-swatch swatch-after" aria-hidden="true"/> Candidate (Full 8/8 solid · Subset hollow)</span>
            </div>
          </div>

          <AnchorProbesChart points={trends.anchorProbes}/>

          <ul className="trends-mobile-list trends-probe-cards" aria-label="Targeted Anchor-8 probes list">
            {trends.anchorProbes.map(pt => (
              <li key={pt.id} className="trends-mobile-item" data-trend-item={pt.id}>
                <div className="trends-mobile-top">
                  <strong>{pt.label}</strong>
                  <Badge tone={pt.isFullAnchor8 ? "purple" : "amber"}>
                    {pt.isFullAnchor8 ? "Full Anchor-8" : `Subset (${pt.scoredCount}/${pt.totalTasks})`}
                  </Badge>
                </div>
                <p className="trends-mobile-denom">
                  <code>{pt.denominatorLabel}</code>
                  {pt.timestamp && <span> · {utc(pt.timestamp)}</span>}
                </p>
                <dl className="trends-mobile-metrics">
                  <div>
                    <dt>{pt.controlLabel ?? "Control"}</dt>
                    <dd>{pt.controlMean !== null ? formatBenchmarkScore(pt.controlMean) : "Single-arm"}</dd>
                  </div>
                  <div>
                    <dt>{pt.candidateLabel ?? "Candidate"}</dt>
                    <dd>{formatBenchmarkScore(pt.candidateMean)}</dd>
                  </div>
                  <div>
                    <dt>Matched Delta</dt>
                    <dd>{formatRepairDelta(pt.deltaMean)}</dd>
                  </div>
                </dl>
                <small>{pt.note}</small>
              </li>
            ))}
          </ul>
        </article>
      )}
    </section>
  );
}

export function Benchmarks({
  book,
  edition,
  selected = "",
  liveTelemetry,
}: {
  book: Book;
  edition: string;
  selected?: string;
  liveTelemetry?: LiveTelemetryFeed;
}) {
  const hasControlAB = useMemo(
    () =>
      book.activity.some(
        run => Array.isArray(run.abBenchmarks) && run.abBenchmarks.some(entry => entry.arm === "control"),
      ),
    [book.activity],
  );
  const [arm, setArm] = useState<"candidate" | "control">("candidate");
  const [query, setQuery] = useState("");
  const [ringFilter, setRingFilter] = useState("");
  const [cohortFilter, setCohortFilter] = useState("");
  const [disciplineFilter, setDisciplineFilter] = useState("");
  const [outcomeFilter, setOutcomeFilter] = useState("");

  const view = useMemo(() => computeOpen21Benchmarks(book, {arm}), [book, arm]);
  const trends = useMemo(() => computeScoreTrends(book), [book]);
  const {summary, cohorts, disciplines, rows, stagePipeline, sealedHoldout, takeaways} = view;
  const rollback = rollbackBadge(stagePipeline.atomicRollback);

  useEffect(() => {
    if (selected === "trends") {
      requestAnimationFrame(() => {
        document.getElementById("trends")?.scrollIntoView({block: "start"});
      });
    }
  }, [selected]);

  const visibleRows = useMemo(() => {
    const q = query.toLowerCase().trim();
    return rows.filter(row => {
      if (ringFilter && row.ring !== ringFilter && row.ringGroup !== ringFilter) return false;
      if (cohortFilter && row.cohort !== cohortFilter) return false;
      if (disciplineFilter && row.discipline !== disciplineFilter) return false;
      if (outcomeFilter && row.repairOutcome !== outcomeFilter && row.cellStateAB.state !== outcomeFilter) return false;
      if (q && !`${row.id} ${human(row.id)} ${row.discipline} ${row.domain} ${row.cohortBadge.label}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [rows, ringFilter, cohortFilter, disciplineFilter, outcomeFilter, query]);

  const clearFilters = () => {
    setQuery("");
    setRingFilter("");
    setCohortFilter("");
    setDisciplineFilter("");
    setOutcomeFilter("");
  };

  const stateLegendItems = [
    cellStateMeta("measured_zero"),
    cellStateMeta("reused_a"),
    cellStateMeta("unmeasured_hold"),
    cellStateMeta("sealed_holdout"),
  ];

  return (
    <div className="page-frame benchmarks-page">
      <div className="bench-topbar">
        <EvidenceTime book={book} edition={edition}/>
        <div className="segmented" aria-label="Benchmarks views">
          <a href="#benchmarks" aria-current={selected !== "trends" ? "page" : undefined}>
            Open-21 Matrix (A → A+B)
          </a>
          <a href="#benchmarks/trends" aria-current={selected === "trends" ? "page" : undefined}>
            <TrendingUp size={15} aria-hidden="true"/> Score Trends
          </a>
        </div>
      </div>

      <div className="runs-intro">
        <SectionHead title="Benchmarks (A → A+B)" id="benchmarks-heading">
          Paired Open-21 evaluation across 13 File Rooms and 8 MCP Rooms, all using the same harness, model, and effort. Draft (A) records the
          clean-context solve before deterministic audit, surgical repair, and regression-locked Verified (A+B).
        </SectionHead>
        <aside className="paper note-card" aria-label="Telemetry gate status">
          {summary.pendingGate ? (
            <CircleDashed size={20} aria-hidden="true"/>
          ) : (
            <Sparkles size={20} aria-hidden="true"/>
          )}
          <div>
            <strong>{summary.gateStatusLabel}.</strong>{" "}
            <span>
              <code>{summary.denominatorLabel}</code> · {summary.standaloneScoredCount} / {summary.standaloneCount}{" "}
              File Rooms · {summary.liveMcpScoredCount} / {summary.liveMcpCount} MCP Rooms.
            </span>
          </div>
        </aside>
      </div>

      <section
        className="ink-panel bench-iron-banner"
        aria-labelledby="iron-law-heading"
        data-benchmarks-banner
      >
        <div className="bench-iron-top">
          <div>
            <div className="goal-label" id="iron-law-heading">
              {summary.zeroCompactionViolation ? (
                <ShieldAlert size={18} aria-hidden="true"/>
              ) : (
                <ShieldCheck size={18} aria-hidden="true"/>
              )}
              Paired A → A+B Checkpoint · Iron Law &amp; Snapshot A Guard
            </div>
            <p className="bench-iron-sub">
              {summary.denominatorLabel} · {summary.standaloneCount} File Rooms + {summary.liveMcpCount} MCP Rooms ={" "}
              {summary.openTaskCount} open tasks ({summary.sealedHoldoutCount} blind holdouts sealed).
            </p>
          </div>
          <div className="flex flex-wrap gap-2" data-compaction-badge={summary.zeroCompactionStatus}>
            {summary.zeroCompactionViolation ? (
              <Badge tone="red">
                <ShieldAlert/> Zero-Compaction Violation ({summary.totalCompactions ?? ">0"} recorded)
              </Badge>
            ) : summary.zeroCompactionStatus === "verified" ? (
              <Badge tone="green">
                <Check/> Compactions = 0 Verified ({summary.zeroCompactionTasks}/{summary.openTaskCount})
              </Badge>
            ) : (
              <Badge tone="amber">
                <CircleDashed/> Compactions = 0 Enforced
              </Badge>
            )}
            <Badge tone={rollback.tone}>
              <RotateCcw/> {rollback.label}
            </Badge>
            <Badge tone={summary.pendingGate ? "stone" : "blue"}>{summary.gateStatusLabel}</Badge>
          </div>
        </div>

        <div className="bench-summary-strip">
          <div className="bench-stat-card">
            <span className="bench-stat-label">Comparable Coverage</span>
            <strong className="bench-stat-value">
              {summary.scoredCount} / {summary.openTaskCount}
            </strong>
            <small>{summary.denominatorLabel}</small>
          </div>

          <div className="bench-stat-card">
            <span className="bench-stat-label">Before Repair (A)</span>
            <strong className="bench-stat-value">{formatBenchmarkScore(summary.beforeRepairMean)}</strong>
            <small>Mean · Median {formatBenchmarkScore(summary.beforeRepairMedian)}</small>
          </div>

          <div className="bench-stat-card">
            <span className="bench-stat-label">After Repair (A+B)</span>
            <strong className="bench-stat-value">{formatBenchmarkScore(summary.afterRepairMean)}</strong>
            <small>Mean · Median {formatBenchmarkScore(summary.afterRepairMedian)}</small>
          </div>

          <div className="bench-stat-card">
            <span className="bench-stat-label">Net Repair Delta</span>
            <strong className="bench-stat-value">{formatRepairDelta(summary.netRepairDeltaMean)}</strong>
            <small>Mean · Median {formatRepairDelta(summary.netRepairDeltaMedian)}</small>
          </div>

          <div className="bench-stat-card">
            <span className="bench-stat-label">Compactions = 0</span>
            <strong className="bench-stat-value">
              {summary.zeroCompactionViolation
                ? `${summary.compactionViolationTasks} violation${summary.compactionViolationTasks === 1 ? "" : "s"}`
                : summary.measuredCompactionTasks > 0
                  ? `${summary.zeroCompactionTasks}/${summary.measuredCompactionTasks} clean`
                  : "0 / 21 measured"}
            </strong>
            <small>
              Total compactions: {summary.totalCompactions === null ? "N/E" : summary.totalCompactions}
            </small>
          </div>
          <div className="bench-stat-card" data-benchmark-sweep-cost>
            <span className="bench-stat-label">Est. Cost (USD)</span>
            <strong className="bench-stat-value">{formatUsdCost(summary.estCostUsd)}</strong>
            <small>{summary.costMeasuredTasks} / {summary.openTaskCount} tasks with token counts · ephemeral cache estimate</small>
          </div>
        </div>

        <div className="bench-outcome-bar" data-outcome-counts>
          <span>Checkpoints &amp; Reuse:</span>
          <Badge tone="green">Repaired (2nd grade): {summary.outcomes.repaired}</Badge>
          <Badge tone="blue">No-op · Reuses A: {summary.outcomes.unchanged}</Badge>
          <Badge tone="amber">Rollback · Reuses A: {summary.outcomes.rolledBackToA}</Badge>
          <Badge tone="stone">
            Unmeasured / Hold: {summary.outcomes.pending}
            {summary.outcomes.hold > 0 ? ` (${summary.outcomes.hold} hold)` : ""}
          </Badge>
        </div>
      </section>

      <LiveRunnerPanel liveFeed={liveTelemetry}/>

      <section className="bench-section" aria-labelledby="cohort-summary-title" data-cohort-breakdown>
        <div className="section-row">
          <div>
            <h2 id="cohort-summary-title">Dataset room types (File Room vs. MCP Room)</h2>
            <p>
              The official PLE dataset contains 13 static-file workspaces and 8 simulated app/MCP workspaces.
              All 21 tasks run under the exact same harness, model, and effort; room type describes the dataset, not a different harness configuration.
            </p>
          </div>
          <span className="list-count">{summary.denominatorLabel}</span>
        </div>

        <div className="cohort-grid">
          <article className="paper cohort-card" data-cohort-card="all">
            <div className="cohort-card-top">
              <strong>All Open-21 ({summary.openTaskCount})</strong>
              <Badge tone="blue">Open Ring</Badge>
            </div>
            <p className="cohort-denom">{summary.denominatorLabel}</p>
            <dl className="cohort-metrics">
              <div>
                <dt>Before (A)</dt>
                <dd>{formatBenchmarkScore(summary.beforeRepairMean)}</dd>
              </div>
              <div>
                <dt>After (A+B)</dt>
                <dd>{formatBenchmarkScore(summary.afterRepairMean)}</dd>
              </div>
              <div>
                <dt>Net Delta</dt>
                <dd>{formatRepairDelta(summary.netRepairDeltaMean)}</dd>
              </div>
            </dl>
          </article>

          {cohorts.map(c => (
            <article key={c.cohort} className="paper cohort-card" data-cohort-card={c.cohort}>
              <div className="cohort-card-top">
                <strong>
                  {c.label} ({c.totalTasks})
                </strong>
                <RoomBadge meta={c}/>
              </div>
              <p className="cohort-denom">{c.denominatorLabel}</p>
              <dl className="cohort-metrics">
                <div>
                  <dt>Before (A)</dt>
                  <dd>{formatBenchmarkScore(c.beforeRepairMean)}</dd>
                </div>
                <div>
                  <dt>After (A+B)</dt>
                  <dd>{formatBenchmarkScore(c.afterRepairMean)}</dd>
                </div>
                <div>
                  <dt>Net Delta</dt>
                  <dd>{formatRepairDelta(c.netRepairDeltaMean)}</dd>
                </div>
              </dl>
            </article>
          ))}
        </div>
      </section>

      <section className="bench-section" aria-labelledby="benchmark-observations-title" data-benchmark-observations>
        <div className="section-row">
          <div>
            <h2 id="benchmark-observations-title">Benchmark observations</h2>
            <p>
              {book.benchmarkObservations
                ? <>Run <code>{book.benchmarkObservations.run_id}</code> · {book.benchmarkObservations.recipe}. Report-specific notes, independent of matrix arm and filters.</>
                : "No reviewed benchmark_observations.json report is attached to this edition."}
            </p>
          </div>
        </div>
        {book.benchmarkObservations && (
          <>
            {book.benchmarkObservations.observations.length > 0
              ? <BenchmarkNotes rows={book.benchmarkObservations.observations}/>
              : <p className="matrix-note">No observations recorded in this report.</p>}
            <h3>Grouped score-blind interviews</h3>
            {book.benchmarkObservations.interviews.length > 0
              ? <BenchmarkNotes rows={book.benchmarkObservations.interviews}/>
              : <p className="matrix-note">No interview themes recorded in this report.</p>}
          </>
        )}
      </section>

      <section
        className="bench-section"
        aria-labelledby="open21-matrix-title"
        data-open21-matrix
      >
        <div className="section-row">
          <div>
            <h2 id="open21-matrix-title">21-task open benchmark matrix (A → A+B)</h2>
            <p>
              Every cell distinguishes <strong>0.00% (Measured Zero)</strong>, <strong>No-op / Rollback (reuses A)</strong>,
              and <strong>Unmeasured / Hold</strong>, while the {sealedHoldout.count} blind holdouts stay aggregate-only.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {hasControlAB && (
              <div className="segmented" role="group" aria-label="Arm selection">
                <button type="button" aria-pressed={arm === "candidate"} onClick={() => setArm("candidate")}>
                  Candidate
                </button>
                <button type="button" aria-pressed={arm === "control"} onClick={() => setArm("control")}>
                  Control
                </button>
              </div>
            )}
            <span className="list-count" role="status">
              {visibleRows.length} of {rows.length} open tasks
            </span>
          </div>
        </div>

        <div className="cell-state-legend paper" aria-label="Four-state cell taxonomy" data-cell-state-legend>
          {stateLegendItems.map(item => (
            <div key={item.state} className="cell-legend-item" data-legend-state={item.state}>
              <Badge tone={item.tone}>{item.label}</Badge>
              <span>{item.description}</span>
            </div>
          ))}
        </div>

        <div className="filters benchmark-filters paper">
          <label>
            Find open task
            <span className="search-field">
              <Search size={16} aria-hidden="true"/>
              <input
                type="search"
                value={query}
                onChange={event => setQuery(event.target.value)}
                placeholder="Task name or slug"
              />
            </span>
          </label>

          <label>
            Ring
            <select value={ringFilter} onChange={event => setRingFilter(event.target.value)}>
              <option value="">All Open ({summary.openTaskCount})</option>
              <option value="anchor">Anchor ({summary.anchorCount})</option>
              <option value="openWave">Open Wave ({summary.openWaveCount})</option>
              <option value="wave_1">Wave 1</option>
              <option value="wave_2">Wave 2</option>
              <option value="wave_3">Wave 3</option>
              <option value="wave_4">Wave 4</option>
            </select>
          </label>

          <label>
            Dataset Room Type
            <select
              data-cohort-select
              value={cohortFilter}
              onChange={event => setCohortFilter(event.target.value)}
            >
              <option value="">All Open-21 ({summary.openTaskCount})</option>
              <option value="standalone">File Room ({summary.standaloneCount})</option>
              <option value="live-mcp">MCP Room ({summary.liveMcpCount})</option>
            </select>
          </label>

          <label>
            Discipline
            <select value={disciplineFilter} onChange={event => setDisciplineFilter(event.target.value)}>
              <option value="">All disciplines</option>
              {BENCHMARK_DISCIPLINES.map(disc => (
                <option key={disc} value={disc}>
                  {disc}
                </option>
              ))}
            </select>
          </label>

          <label>
            Cell / Repair State
            <select value={outcomeFilter} onChange={event => setOutcomeFilter(event.target.value)}>
              <option value="">All states</option>
              <option value="repaired_verified">Repaired · Verified</option>
              <option value="reused_a">No-op / Rollback (reuses A)</option>
              <option value="measured_zero">0.00% (Measured Zero)</option>
              <option value="unmeasured_hold">Unmeasured / Hold</option>
            </select>
          </label>
        </div>

        {visibleRows.length ? (
          <div className="paper bench-table-wrap bench-matrix-wrap">
            <table className="bench-table bench-matrix-table">
              <thead>
                <tr>
                  <th scope="col">Open Task</th>
                  <th scope="col">Room Type</th>
                  <th scope="col">Ring</th>
                  <th scope="col">Discipline</th>
                  <th scope="col">Draft (A)</th>
                  <th scope="col">Verified (A+B)</th>
                  <th scope="col">Delta</th>
                  <th scope="col">Compactions</th>
                  <th scope="col">Est. Cost (USD)</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map(row => (
                  <tr
                    key={row.id}
                    data-benchmark-row
                    data-task={row.id}
                    data-ring={row.ring}
                    data-ring-group={row.ringGroup}
                    data-cohort={row.cohort}
                    data-cell-state={row.cellStateAB.state}
                    data-outcome={row.repairOutcome}
                  >
                    <th scope="row">
                      <div className="bench-task-cell">
                        <strong>{human(row.id)}</strong>
                        <code>{row.id}</code>
                      </div>
                    </th>
                    <td>
                      <RoomBadge meta={row.cohortBadge}/>
                    </td>
                    <td>
                      <Badge tone={row.ring === "anchor" ? "blue" : "green"}>{row.ringLabel}</Badge>
                    </td>
                    <td>
                      <div className="bench-disc-cell">
                        <span>{row.discipline}</span>
                        <small>{row.domain}</small>
                      </div>
                    </td>
                    <td className="bench-num">
                      <CellStateView cell={row.cellStateA}/>
                    </td>
                    <td className="bench-num">
                      <CellStateView cell={row.cellStateAB}/>
                    </td>
                    <td className="bench-num">
                      {row.repairDelta === null ? (
                        <span className="bench-muted">Unmeasured</span>
                      ) : row.cellStateAB.reusesSnapshotA ? (
                        <span className="bench-muted">0.0 pp (reuses A)</span>
                      ) : row.repairDelta > 0 ? (
                        <Badge tone="green">{formatRepairDelta(row.repairDelta)}</Badge>
                      ) : row.repairDelta < 0 ? (
                        <Badge tone="red">{formatRepairDelta(row.repairDelta)}</Badge>
                      ) : (
                        <span>{formatRepairDelta(row.repairDelta)}</span>
                      )}
                    </td>
                    <td>
                      <Badge tone={row.compactionBadge.tone}>{row.compactionBadge.label}</Badge>
                    </td>
                    <td className="bench-num" data-benchmark-task-cost>{formatUsdCost(row.estCostUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>
            No open benchmark tasks match these filters.{" "}
            <button className="text-link" type="button" onClick={clearFilters}>
              Clear filters
            </button>
          </Empty>
        )}

        <aside
          className="paper sealed-holdout-strip"
          aria-label="Sealed holdout ring summary"
          data-sealed-holdout-strip
          data-cell-state="sealed_holdout"
        >
          <div className="sealed-strip-main">
            <Lock size={17} aria-hidden="true"/>
            <div>
              <strong>{sealedHoldout.label}</strong>
              <p>{sealedHoldout.detail}</p>
            </div>
          </div>
          <Badge tone="purple">State 4 · Blind Tournament Ring</Badge>
        </aside>

        <p className="matrix-note">
          <Layers size={14} aria-hidden="true" style={{display: "inline", verticalAlign: "-2px", marginRight: ".35rem"}}/>
          Roster source: {book.ringSource === "factory" ? "Pinned factory rings" : "Provisional planning rings"}.{" "}
          {summary.openTaskCount} open tasks ({summary.standaloneCount} File Rooms + {summary.liveMcpCount} MCP Rooms);{" "}
          {summary.sealedHoldoutCount} blind holdout tasks remain sealed.
        </p>
      </section>

      <section
        className="bench-section"
        aria-labelledby="stage-pipeline-title"
        data-stage-pipeline
      >
        <div className="section-row">
          <div>
            <h2 id="stage-pipeline-title">Outer-harness Stage 0–5 pipeline telemetry</h2>
            <p>
              Six bounded stages isolate fresh-context solving from zero-token mechanical verification, delta-only
              surgical fixes, primary-source arbitration, and atomic Snapshot A rollback protection.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge tone={stagePipeline.compactionViolation ? "red" : stagePipeline.compactions === 0 ? "green" : "stone"}>
              Context ceiling:{" "}
              {stagePipeline.compactionViolation
                ? `Violation (${stagePipeline.compactions ?? ">0"} compactions)`
                : "0 compactions"}
            </Badge>
            <Badge tone={rollback.tone}>
              <RotateCcw/> {rollback.label}
            </Badge>
          </div>
        </div>

        <ol className="bench-stage-grid">
          {stagePipeline.stages.map(step => {
            const stBadge = stageBadge(step.state);
            const liveMeta = liveStageMeta(step.stage);
            return (
              <li
                key={step.stage}
                className={`paper bench-stage-card bench-stage-${step.state}`}
                data-stage-card
                data-stage-step={step.stage}
              >
                <div className="bench-stage-head">
                  <span className={`stage-pill ${liveMeta.pillClass}`}>
                    <b className="stage-pill-num">{step.stage}</b>
                    <span>{liveMeta.label}</span>
                  </span>
                  <Badge tone={stBadge.tone}>{stBadge.label}</Badge>
                </div>
                <h3>{step.label}</h3>
                <code className="bench-stage-canon">{step.name}</code>
                <p>{step.detail}</p>
                <dl className="bench-stage-meta">
                  <div>
                    <dt>Compactions</dt>
                    <dd>
                      {step.compactionViolation ? (
                        <Badge tone="red">FAIL ({step.compactions})</Badge>
                      ) : step.compactions === 0 ? (
                        "0"
                      ) : (
                        "N/E"
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>Duration</dt>
                    <dd>{step.seconds !== null ? shortDuration(step.seconds) : "N/E"}</dd>
                  </div>
                </dl>
              </li>
            );
          })}
        </ol>
      </section>

      <section
        className="bench-section"
        aria-labelledby="discipline-breakdown-title"
        data-discipline-breakdown
      >
        <div className="section-row">
          <div>
            <h2 id="discipline-breakdown-title">Discipline breakdown</h2>
            <p>
              Open-21 tasks stratified across the four engineering &amp; controls categories with explicit{" "}
              <code>scored / comparable</code> denominators.
            </p>
          </div>
          <span className="list-count">4 engineering categories · {summary.openTaskCount} open tasks</span>
        </div>

        <div className="paper bench-table-wrap">
          <table className="bench-table">
            <thead>
              <tr>
                <th scope="col">Discipline</th>
                <th scope="col">Open Tasks</th>
                <th scope="col">Denominators</th>
                <th scope="col">Before Repair (A)</th>
                <th scope="col">After Repair (A+B)</th>
                <th scope="col">Net Repair Delta</th>
                <th scope="col">Compactions</th>
                <th scope="col">Outcomes</th>
              </tr>
            </thead>
            <tbody>
              {disciplines.map(item => (
                <tr key={item.discipline} data-discipline-card data-discipline-row={item.discipline}>
                  <th scope="row">{item.discipline}</th>
                  <td>
                    {item.totalTasks} <small>({item.anchorTasks}A + {item.waveTasks}W)</small>
                  </td>
                  <td>
                    <code>{item.denominatorLabel}</code>
                  </td>
                  <td className="bench-num">{formatBenchmarkScore(item.beforeRepairMean)}</td>
                  <td className="bench-num">{formatBenchmarkScore(item.afterRepairMean)}</td>
                  <td className="bench-num">{formatRepairDelta(item.netRepairDeltaMean)}</td>
                  <td>
                    {item.compactionViolations > 0 ? (
                      <Badge tone="red">FAIL · {item.compactionViolations}</Badge>
                    ) : item.scoredTasks > 0 ? (
                      <Badge tone="green">0 · Clean</Badge>
                    ) : (
                      <span className="bench-muted">N/E</span>
                    )}
                  </td>
                  <td>
                    <span className="bench-outcome-inline">
                      <span>{item.outcomes.repaired}R</span>
                      <span>·</span>
                      <span>{item.outcomes.unchanged}U</span>
                      <span>·</span>
                      <span>{item.outcomes.rolledBackToA}RB</span>
                      <span>·</span>
                      <span>{item.outcomes.pending}P</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bench-section bench-disclosures" aria-label="Methodology and pre-score takeaways">
        <details className="paper bench-disclosure" data-disclosure="methodology">
          <summary>
            <strong>Metric &amp; 4-State Definitions + Methodology Notes</strong>
            <span>Paired A → A+B rules, SHA-256 digest reuse, cohort split &amp; zero-compaction guard</span>
          </summary>
          <div className="bench-disclosure-body">
            <div className="disclosure-grid">
              <div>
                <h3>Paired Checkpoints &amp; Denominators</h3>
                <p>
                  <strong>Before Repair (Snapshot A)</strong> grades the frozen Stage 1 deliverable bundle prior to
                  outer-loop critique. <strong>After Repair (Final A+B)</strong> grades the Stage 5 regression-locked
                  bundle on the exact same task and seed. Every aggregate reports explicit{" "}
                  <code>scored / comparable</code> denominators across all 21 open tasks (13 File Rooms + 8 MCP Rooms).
                </p>
              </div>
              <div>
                <h3>Four-State Cell Taxonomy</h3>
                <ul>
                  <li>
                    <strong>0.00% (Measured Zero):</strong> Verifier executed and returned 0.00%—kept distinct from
                    unexecuted cells.
                  </li>
                  <li>
                    <strong>No-op / Rollback (reuses A):</strong> When Stage 2 passes cleanly without edits
                    (<code>clean_verified</code>) or Stage 5 restores <code>Snapshot A</code>{" "}
                    (<code>rolled_back_to_A</code>) with identical deliverable digests, <code>A+B</code> explicitly
                    reuses <code>Snapshot A</code> rather than claiming a second independent grade.
                  </li>
                  <li>
                    <strong>Unmeasured / Hold:</strong> Pending pre-spend gate or formal authority hold; never coerced
                    to <code>0.00%</code>.
                  </li>
                  <li>
                    <strong>Sealed Holdout (8 blind, aggregate-only):</strong> Never listed in task rows or inspected in
                    logs; evaluated once as an aggregate at the Stage-2 tournament.
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </details>

        <details className="paper bench-disclosure" data-disclosure="takeaways">
          <summary>
            <strong>Curated Score-Blind Interview Takeaways</strong>
            <span>4 engineering failure themes witnessed before score reveal across the 21 open tasks</span>
          </summary>
          <div className="bench-disclosure-body">
            <div className="takeaway-grid">
              {takeaways.map(theme => (
                <article key={theme.id} className="takeaway-card" data-takeaway-theme={theme.id}>
                  <h3>{theme.title}</h3>
                  <p>{theme.summary}</p>
                  <p className="takeaway-guard">
                    <strong>Outer-loop guardrail:</strong> {theme.guardrail}
                  </p>
                  <details className="takeaway-tasks">
                    <summary>
                      Mapped open tasks ({theme.openTasks.length})
                    </summary>
                    <ul>
                      {theme.openTasks.map(taskId => {
                        const cMeta = cohortMeta(cohortForTask(taskId));
                        return (
                          <li key={taskId}>
                            <span>
                              <strong>{human(taskId)}</strong> <code>{taskId}</code>
                            </span>
                            <RoomBadge meta={cMeta}/>
                          </li>
                        );
                      })}
                    </ul>
                  </details>
                </article>
              ))}
            </div>
          </div>
        </details>
      </section>

      <ScoreTrendsSection trends={trends} highlighted={selected === "trends"}/>
    </div>
  );
}
