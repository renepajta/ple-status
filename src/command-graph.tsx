import {useId, useMemo, useState} from "react";
import {commandGraphHealth, validateCommandGraph} from "../site/benchmarks.mjs";
import type {CommandGraph, CommandGraphNode} from "./model";
import {Badge, shortDuration, utc} from "./ui";

const headings = ["Strategy & Flock", "Coordinators", "Worker Lanes", "Benchmark Engine"];
const column = (node: CommandGraphNode) => node.lane === "f20-relaunch-coord" ? 1 : node.kind === "worker" ? 2 : node.kind === "benchmark" ? 3
  : ["session", "coordinator"].includes(node.kind) ? 1 : 0;
const title = (node: CommandGraphNode) => node.label ?? (node.machine === "DESKTOP-2R3PAUG"
  ? "Eric · DESKTOP-2R3PAUG (Flock v4.0)" : node.lane ?? node.topic ?? node.run_id ?? node.machine ?? node.id);
const state = (node: CommandGraphNode) => node.status ?? node.state ?? "unknown";
const active = (node: CommandGraphNode) => ["running", "active", "blocked_steering", "waiting", "queued"].includes(state(node));

function stateMeta(node: CommandGraphNode): {label: string; tone: "green" | "red" | "amber" | "stone"} {
  const value = state(node);
  if (value === "blocked_steering") return {label: "Blocked steering", tone: "amber"};
  if (value === "failed" || (node.exit_code != null && node.exit_code !== 0)) return {label: "✕ Failed", tone: "red"};
  if (value === "running") return {label: "● Running", tone: "green"};
  if (value === "persistent") return {label: "Idle", tone: "stone"};
  if (node.exit_code === 0) return {label: "✓ Exit 0", tone: "green"};
  if (["waiting", "queued", "pending"].includes(value)) return {label: "⏳ Waiting", tone: "amber"};
  return {label: value.replaceAll("_", " "), tone: value === "active" || value === "online" ? "green" : "stone"};
}

function visibleNodes(graph: CommandGraph, history: boolean) {
  if (history) return graph.nodes;
  const latest = new Map<string, CommandGraphNode>();
  for (const node of graph.nodes.filter(node => node.kind === "worker" && !active(node))) {
    const key = node.repo_scope ?? "unscoped";
    const prior = latest.get(key);
    if (!prior || (node.finished_at ?? node.started_at ?? "") > (prior.finished_at ?? prior.started_at ?? "") ||
        (!node.finished_at && !node.started_at && (node.heartbeat_age_sec ?? Infinity) < (prior.heartbeat_age_sec ?? Infinity))) latest.set(key, node);
  }
  const visible = new Set(graph.nodes.filter(node => node.kind === "collaborator"
    ? node.machine === "DESKTOP-2R3PAUG" || state(node) === "online"
    : node.kind === "session" ? active(node) || node.role === "Coordinator" || ["Master Session", "WWRS", "Meta-Factory"].includes(node.topic ?? "")
    : node.kind !== "worker" || node.lane === "f20-relaunch-coord" || active(node) ||
      latest.get(node.repo_scope ?? "unscoped")?.id === node.id).map(node => node.id));
  // Keep dependency ancestors so compact mode never implies an independent worker.
  let changed = true;
  while (changed) {
    changed = false;
    for (const edge of graph.edges) {
      if (edge.kind !== "orchestration_context" && visible.has(edge.target) && !visible.has(edge.source)) {
        visible.add(edge.source);
        changed = true;
      }
    }
  }
  return graph.nodes.filter(node => visible.has(node.id));
}

function presentationGraph(graph: CommandGraph): CommandGraph {
  const nodes = [...graph.nodes];
  const edges = [...graph.edges];
  const strategy = nodes.find(node => node.kind === "strategy") ??
    {id: "view:strategy", kind: "strategy", label: "Strategy & CoS", status: "coordination"} as const;
  const dispatcher = nodes.find(node => node.lane === "ple-dispatch-workers" || node.id === "ple-dispatch-workers") ??
    {id: "view:dispatcher", kind: "coordinator", label: "ple-dispatch-workers", status: "coordination"} as const;
  if (!nodes.includes(strategy)) nodes.push(strategy);
  if (!nodes.includes(dispatcher)) nodes.push(dispatcher);
  const context = (source: string, target: string) => {
    if (!edges.some(edge => edge.source === source && edge.target === target)) edges.push({source, target, kind: "orchestration_context"});
  };
  context(strategy.id, dispatcher.id);
  for (const node of graph.nodes) {
    if (node.kind === "worker") context(dispatcher.id, node.id);
    for (const dependency of node.depends_on ?? []) {
      const source = graph.nodes.find(item => item.id === dependency || item.lane === dependency);
      if (source && !edges.some(edge => edge.source === source.id && edge.target === node.id)) edges.push({source: source.id, target: node.id, kind: "depends_on"});
    }
    if (node.kind === "benchmark") {
      const coordinator = graph.nodes.find(item => item.lane === "f20-relaunch-coord");
      context(coordinator?.id ?? dispatcher.id, node.id);
      for (const worker of graph.nodes.filter(item => item.kind === "worker" && item.lane !== "f20-relaunch-coord" &&
        item.repo_scope === "solver-factory")) context(worker.id, node.id);
    }
  }
  return {...graph, nodes, edges};
}

export function CommandGraphPanel({graph: input, sealedIds, liveConnected}: {
  graph?: CommandGraph | null; sealedIds: string[]; liveConnected: boolean;
}) {
  const graph = useMemo(() => {
    const validated = validateCommandGraph(input, sealedIds);
    return validated ? presentationGraph(validated) : null;
  }, [input, sealedIds]);
  const [history, setHistory] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const marker = useId().replaceAll(":", "");
  const health = graph ? commandGraphHealth(graph) : null;
  const nodes = graph ? visibleNodes(graph, history) : [];
  const columns = headings.map((_, index) => nodes.filter(node => column(node) === index)
    .sort((a, b) => Number(b.kind === "strategy" || b.id === "view:dispatcher") - Number(a.kind === "strategy" || a.id === "view:dispatcher")));
  const height = Math.max(175, ...columns.map(nodes => nodes.length * 122 + 42));
  const positions = new Map(columns.flatMap((nodes, col) => nodes.map((node, row) =>
    [node.id, {x: col * 250 + 8, y: row * 122 + 35}] as const)));
  const selected = graph?.nodes.find(node => node.id === selectedId);
  const dependencies = selected && graph?.edges.filter(edge => edge.target === selected.id && edge.kind !== "orchestration_context").map(edge => edge.source);
  const badLocks = Boolean(health?.collisions.length);
  const peer = graph?.nodes.find(node => node.kind === "collaborator" && node.flock === "erjadi/kaggle-ple" && node.machine === "DESKTOP-2R3PAUG");
  return <section className="paper command-graph-panel" data-command-graph data-command-updated={graph?.updated_at_utc} aria-labelledby="command-graph-title">
    <div className="command-graph-header">
      <div><h2 id="command-graph-title">Chief-of-Staff Command Graph</h2>
        <small>{graph ? `Updated ${utc(graph.updated_at_utc)} · ${liveConnected ? "Live · 5-second updates" : "Published snapshot · live feed unavailable"}` : "Awaiting a validated public graph snapshot"}</small></div>
      <div className="segmented" role="group" aria-label="Command graph history">
        <button data-command-filter="active" aria-pressed={!history} onClick={() => setHistory(false)}>Active &amp; Latest</button>
        <button data-command-filter="all" aria-pressed={history} onClick={() => setHistory(true)}>All History</button>
      </div>
    </div>
    <div className="command-health" data-command-health>
      <span>Active Sessions <strong>{health?.activeSessions ?? "—"}</strong></span>
      <span>Workers <strong>{health?.runningWorkers ?? "—"} running / {health?.completedWorkers ?? "—"} completed</strong></span>
      <span>Directory Locks <Badge tone={!health ? "stone" : badLocks ? "red" : "green"}>
        {health ? `${health.collisions.length} collision${health.collisions.length === 1 ? "" : "s"}` : "Unknown"}</Badge></span>
      <span>AHP / Flock Bridge <Badge tone={!health ? "stone" : health.blockedSteering.length ? "amber" : "green"}>
        {!health ? "Unknown" : health.blockedSteering.length ? "Blocked steering" : "No blocked steering"}</Badge></span>
      <span className="command-peer">erjadi/kaggle-ple · {peer ? state(peer) : "unknown"}</span>
    </div>
    {badLocks && <p className="command-collision" role="alert">{health?.collisions.map(row =>
      `${row.repo_scope}: ${row.lanes.join(" + ")}`).join(" · ")}</p>}
    {Boolean(graph?.source_errors?.length) && <p className="command-collision" role="status">Partial graph: {graph?.source_errors?.join(" · ")}</p>}
    <details className="command-graph-details" open>
      <summary>Session &amp; worker dependencies <small>{nodes.length} / {graph?.nodes.length ?? 0} nodes · collapse graph</small></summary>
      {graph ? <div className="command-graph-scroll" tabIndex={0} aria-label="Scrollable command graph">
        <div className="command-graph-canvas" style={{height}}>
          {headings.map((heading, index) => <strong className="command-column-title" key={heading} style={{left: `${index * 25 + .8}%`}}>{heading}</strong>)}
          <svg className="command-edges" viewBox={`0 0 1000 ${height}`} preserveAspectRatio="none" aria-hidden="true">
            <defs><marker id={marker} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 L8 4 L0 8 Z"/></marker></defs>
            {graph.edges.map((edge, index) => {
              const from = positions.get(edge.source), to = positions.get(edge.target);
              if (!from || !to) return null;
              const x1 = from.x + 225, x2 = to.x, y1 = from.y + 52, y2 = to.y + 52;
              const path = from.x === to.x
                ? `M${x1},${y1} C${x1 + 18},${y1} ${x1 + 18},${y2} ${x1},${y2}`
                : `M${x1},${y1} C${x1 + 20},${y1} ${x2 - 20},${y2} ${x2},${y2}`;
              return <path key={`${edge.source}-${edge.target}-${index}`} data-command-edge
                strokeDasharray={edge.kind === "orchestration_context" ? "4 3" : undefined}
                d={path} markerEnd={`url(#${marker})`}/>;
            })}
          </svg>
          {nodes.map(node => {
            const position = positions.get(node.id)!;
            const badge = stateMeta(node);
            return <button key={node.id} type="button" className={`command-node command-node-${node.kind}`}
              data-command-node={node.id} aria-pressed={selectedId === node.id} onClick={() => setSelectedId(node.id)}
              style={{left: `${position.x / 10}%`, top: position.y}}>
              <span className="command-node-title" title={title(node)}>{title(node)}</span>
              <span className="command-node-topic">{node.topic ?? node.flock ?? (node.kind === "benchmark" ? node.run_id : node.lane) ?? node.kind}</span>
              <span className="command-node-badges">{node.repo_scope && <span className="command-repo">{node.repo_scope}</span>}<Badge tone={badge.tone}>{badge.label}</Badge></span>
              <small>{node.kind === "benchmark" ? `${node.active_lanes ?? 0} Rooms / ${node.effective_llm_limit ?? "—"} AIMD LLM Slots`
                : `Heartbeat ${node.heartbeat_age_sec == null ? "N/E" : `${Math.round(node.heartbeat_age_sec)}s`} · Runtime ${node.runtime_sec == null ? "N/E" : shortDuration(node.runtime_sec)}`}</small>
            </button>;
          })}
        </div>
      </div> : <p className="command-empty" role="status">{input ? "Graph rejected by public-safety validation." : "No public command graph available. Runner telemetry remains independent."}</p>}
    </details>
    <div className="command-inspector" data-command-inspector role="status">
      <strong>{selected ? `${title(selected)} · Session ${selected.session_id ?? "N/E"} · Commit ${selected.commit ?? "N/E"}` : "Select any node to inspect its exact session and commit."}</strong>
      <span>{selected ? `Dependencies: ${[...new Set([...(selected.depends_on ?? []), ...(dependencies ?? [])])].join(", ") || "none reported"} · ${state(selected)}${selected.exit_code != null ? ` · Exit ${selected.exit_code}` : ""}${selected.role ? ` · ${selected.role}` : ""}${selected.reports_to ? ` → ${selected.reports_to}` : ""}` : "Solid: reported dependencies. Dashed: orchestration context, not a reported dependency."}</span>
    </div>
    <a className="command-runner-link" href="#live-runner-title">Benchmark Engine → Live 5-Second Task Lanes ↓</a>
  </section>;
}
