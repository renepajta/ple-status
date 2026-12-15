import {Fragment, useMemo, useState} from "react";
import {commandGraphHealth, validateCommandGraph} from "../site/benchmarks.mjs";
import type {CommandGraph, CommandGraphNode} from "./model";
import {Badge, shortDuration, utc} from "./ui";

const state = (node: CommandGraphNode) => node.status ?? node.state ?? "unknown";
const standingRoles = ["strategy/desktop", "strategy/mobile", "strategy/afk", "ops/meta-factory", "ops/guardian"];
const area = (node: CommandGraphNode) => node.area ?? node.lane?.match(/^(harness|factory|ui|bench)[/-]/)?.[1];
const completed = (node: CommandGraphNode) => ["completed", "done", "exited"].includes(state(node)) &&
  (node.exit_code == null || node.exit_code === 0);
const workstream = (node: CommandGraphNode) => {
  const name = node.lane ?? node.label ?? node.id;
  const prefix = area(node);
  return prefix && !name.startsWith(`${prefix}/`) ? `${prefix}/${name.startsWith(`${prefix}-`) ? name.slice(prefix.length + 1) : name}` : name;
};
const tone = (node: CommandGraphNode) => {
  switch (area(node)) {
    case "harness": return "blue";
    case "factory": return "purple";
    case "ui": return "amber";
    case "bench": return "green";
    default: return "stone";
  }
};

function WorkstreamStatus({node}: {node: CommandGraphNode}) {
  const value = state(node);
  const failed = value === "failed" || (node.exit_code != null && node.exit_code !== 0);
  return <>
    <Badge tone={failed ? "red" : value === "running" || completed(node) ? "green" : "stone"}>
      {failed ? "✕ Failed" : value === "running" ? "● Running" : completed(node) ? "✓ Done" : value.replaceAll("_", " ")}
    </Badge>
    <small>Heartbeat {node.heartbeat_age_sec == null ? "not reported" : `${Math.round(node.heartbeat_age_sec)}s ago`}
      {" · "}{node.runtime_sec == null ? "Runtime not reported" : shortDuration(node.runtime_sec)}</small>
  </>;
}

export function CommandGraphPanel({graph: input, sealedIds, liveConnected}: {
  graph?: CommandGraph | null; sealedIds: string[]; liveConnected: boolean;
}) {
  const graph = useMemo(() => validateCommandGraph(input, sealedIds), [input, sealedIds]);
  const [history, setHistory] = useState(false);
  const health = graph ? commandGraphHealth(graph) : null;
  const crew = standingRoles.flatMap(role => {
    const node = graph?.nodes.find(node => node.kind === "session" && node.topic === role);
    return node ? [node] : [];
  });
  const workers = graph?.nodes.filter(node => node.kind === "worker") ?? [];
  const running = workers.filter(node => ["harness", "factory", "ui"].includes(area(node) ?? "") && state(node) === "running");
  const recent = workers.filter(node => state(node) !== "running");
  const deliveries = recent.filter(completed).length;
  const nodes = (history ? recent : running).sort((a, b) =>
    Number(state(b) === "running") - Number(state(a) === "running") ||
    (b.finished_at ?? b.started_at ?? "").localeCompare(a.finished_at ?? a.started_at ?? "") ||
    (a.heartbeat_age_sec ?? Infinity) - (b.heartbeat_age_sec ?? Infinity) || workstream(a).localeCompare(workstream(b)));
  const peers = graph?.nodes.filter(node => node.kind === "collaborator" && node.flock === "erjadi/kaggle-ple" &&
    ["online", "active", "running"].includes(state(node))) ?? [];
  return <section className="command-graph-panel" data-command-graph data-command-updated={graph?.updated_at_utc}
    data-command-view={history ? "recent" : running.length ? "active" : "compact"} aria-labelledby="command-graph-title">
    <div className="command-graph-header">
      <h2 id="command-graph-title">Active Workstreams</h2>
      <div className="command-context" data-command-health>
        <Badge tone="purple">Standing crew · {crew.length}/5</Badge>
        {peers.map(peer => <span className="command-peer" key={peer.id}>erjadi/kaggle-ple · {peer.machine ?? peer.label ?? "peer"}</span>)}
        <Badge tone={!health ? "stone" : health.collisions.length ? "red" : "green"}>
          {health ? `${health.collisions.length} repo collision${health.collisions.length === 1 ? "" : "s"}` : "Repo locks unknown"}
        </Badge>
      </div>
      <div className="segmented" role="group" aria-label="Workstream activity">
        <button data-command-filter="active" aria-pressed={!history} onClick={() => setHistory(false)}>Active Now</button>
        <button data-command-filter="all" aria-pressed={history} onClick={() => setHistory(true)}>Recent Doers ({recent.length})</button>
      </div>
    </div>
    {Boolean(health?.collisions.length) && <p className="command-collision" role="alert">{health?.collisions.map(row =>
      `${row.repo_scope}: ${row.lanes.join(" + ")}`).join(" · ")}</p>}
    {Boolean(graph?.source_errors?.length) && <p className="command-collision" role="status">Partial workstream feed: {graph?.source_errors?.join(" · ")}</p>}
    {graph && <section data-standing-crew aria-label="Standing crew">
      <h3>Standing Crew · 3 Steering Hubs + 2 Always-On Daemons</h3>
      <small className="command-updated">Updated {utc(graph.updated_at_utc)} · {liveConnected ? "Live · 5-second updates" : "Published snapshot · live graph unavailable"}</small>
      <div className="command-table-scroll" tabIndex={0} role="region" aria-label="Standing crew status table">
        <table className="workstream-table">
          <thead><tr><th scope="col">Standing Role</th><th scope="col">Live Action / Last Run</th><th scope="col">Status / Heartbeat</th></tr></thead>
          <tbody>{crew.map(node => <tr key={node.id} data-standing-role={node.topic}>
            <th scope="row"><code>{node.topic}</code><span className="command-repo">{node.label ?? node.role}</span></th>
            <td><strong className="command-action">{node.current_action || "Last-run evidence not reported"}</strong>
              {node.recent_steps?.map((step, index) => <small className="command-updated" key={index}>{step}</small>)}</td>
            <td className="command-runtime"><Badge tone={state(node) === "active" ? "green" : "amber"}>{state(node)}</Badge>
              <small>{node.heartbeat_age_sec == null ? "Heartbeat not reported" : `${Math.round(node.heartbeat_age_sec)}s ago`}</small></td>
          </tr>)}</tbody>
        </table>
      </div>
      {crew.length !== 5 && <p role="status">Standing crew incomplete · {crew.length}/5 roles reported.</p>}
    </section>}
    {!graph ? <p className="command-empty" role="status">{input ? "Workstream feed rejected by public-safety validation." :
      "No public workstream snapshot available. Runner telemetry remains independent."}</p>
      : !history && !running.length ? <div className="command-idle" data-command-idle>
        <span>All engineering workstreams idle · {deliveries} recent deliveries</span>
        <button className="text-link" onClick={() => setHistory(true)}>Show recent doers</button>
      </div> : <div className="command-table-scroll" tabIndex={0} role="region" aria-label="Workstream activity table">
        <table className="workstream-table">
          <thead><tr><th scope="col">Workstream</th><th scope="col">Inside the Session (Live Action / Outcome)</th><th scope="col">Status &amp; Runtime</th></tr></thead>
          <tbody>{nodes.map(node => <Fragment key={node.id}>
            <tr data-command-node={node.id}>
              <th scope="row"><Badge tone={tone(node)}><code>{workstream(node)}</code></Badge>
                {node.repo_scope && <span className="command-repo">{node.repo_scope}</span>}</th>
              <td><strong className="command-action" data-command-action>{node.current_action || node.topic || "No action reported"}</strong>
                {node.commit_sha && <code className="command-commit" data-command-commit title={node.commit_sha}>{node.commit_sha.slice(0, 7)}</code>}</td>
              <td className="command-runtime"><WorkstreamStatus node={node}/></td>
            </tr>
            {Boolean(node.recent_steps?.length) && <tr className="command-log-row"><td colSpan={3}>
              <details data-command-log={node.id}><summary>Session log · {node.recent_steps?.length} recent steps</summary>
                <ol>{node.recent_steps?.map((step, index) => <li key={index}>{step}</li>)}</ol>
              </details>
            </td></tr>}
          </Fragment>)}</tbody>
        </table>
        {!nodes.length && <p className="command-empty">No recent doers reported.</p>}
      </div>}
    {graph && (history || running.length > 0) && <small className="command-updated">
      Updated {utc(graph.updated_at_utc)} · {liveConnected ? "Live · 5-second updates" : "Published snapshot · live feed unavailable"}
    </small>}
  </section>;
}
