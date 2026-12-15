import {Activity, Radio, ShieldAlert, ShieldCheck} from "lucide-react";
import type {ActivityRun, ActivityTrial, LiveTelemetryState} from "./model";
import {Badge, human, LinkArrow, percent, shortDuration, utc} from "./ui";

const RECENT = 24 * 60 * 60_000;
const FRESH = 15 * 60_000;
const live = (state: string, at: string) => state === "running" && Date.now() - Date.parse(at) <= FRESH;
const runIsLive = (run: ActivityRun) => live(run.state, run.at) &&
  (run.kind !== "arena" || run.trials.some(trial => live(trial.state, trial.at)));
const title = (run: ActivityRun) => run.kind === "arena" ? "Synthetic Arena" :
  run.kind === "wave" ? `Matched calibration · Wave ${run.wave}` :
  run.kind === "open" ? "Open-21 sweep" : "Matched anchors";
const releaseLabel = (release: ActivityTrial["release"]) => release === "H8.3" ? "H8.3 · c77b48c" : release;

function trialLabel(trial: ActivityTrial) {
  const state = trial.state;
  if (state === "completed" && trial.checks !== null) return `Completed · ${trial.checks}/4 ${trial.checks === 4 ? "PASS" : "checks passed"}`;
  if (state === "running") return live(state, trial.at) ? "Running" : "Activity stale";
  if (state === "completed") return trial.score === null ? "Completed · verdict pending" : `Completed · ${percent(trial.score)}`;
  return state[0].toUpperCase() + state.slice(1);
}

function Trial({run, trial}: {run: ActivityRun; trial: ActivityTrial}) {
  const scope = run.kind === "arena" ? `Case ${String(trial.slot).padStart(2, "0")}` :
    `${human(trial.task ?? "")} · Trial ${trial.slot}`;
  return <li className="activity-trial">
    <div><strong>{scope}</strong><span>{trial.arm === "control" ? "Control" : "Candidate"}{trial.release && ` · ${releaseLabel(trial.release)}`}</span></div>
    <div><Badge tone={live(trial.state, trial.at) ? "blue" : trial.state === "completed" ? (trial.checks === 4 ? "green" : "stone") :
      trial.state === "queued" ? "stone" : "amber"}>{trialLabel(trial)}</Badge>
      <span>{trial.seconds !== null && `${shortDuration(trial.seconds)}${trial.state === "running" ? " observed" : ""} · `}
        {trial.dispatches ?? "—"} dispatches · {trial.tools ?? "—"} tools</span>
    </div>
    <span className="activity-activation">KB: {trial.kb === "ready" ? "staged" : trial.kb ?? "not reported"} · Toolkit: {trial.toolkit ?? "not reported"}</span>
  </li>;
}

function trialKey(trial: ActivityTrial) {
  return `${trial.task}/${trial.slot}/${trial.arm}`;
}

export function ActivityBanner({
  runs,
  telemetry = null,
}: {
  runs: ActivityRun[];
  telemetry?: LiveTelemetryState | null;
}) {
  const withinWindow = runs
    .filter(run => Date.now() - Date.parse(run.at) <= RECENT)
    .sort((a, b) => Number(runIsLive(b)) - Number(runIsLive(a)));
  const primary = (withinWindow.length ? withinWindow : runs.slice(0, 2)).slice(0, 2);
  const pinnedArena = runs.find(
    run => run.kind === "arena" && run.trials.some(trial => trial.release !== null),
  );
  const displayed =
    pinnedArena && !primary.some(run => run.id === pinnedArena.id)
      ? [...primary, pinnedArena]
      : primary;

  const liveStreamRunning = telemetry?.status === "running";
  if (!displayed.length && !liveStreamRunning) return null;
  const running = liveStreamRunning || displayed.some(runIsLive);
  const summarize = (run: ActivityRun) =>
    run.trials
      .filter(trial => trial.state !== "queued")
      .sort((a, b) => Number(b.state === "running") - Number(a.state === "running") || b.at.localeCompare(a.at));

  return (
    <section className="activity-banner paper" aria-labelledby="activity-banner-title">
      <div className="activity-heading">
        <div>
          <h2 id="activity-banner-title">
            <Activity size={18} aria-hidden="true"/>
            {running ? "Runs in progress" : "Recent run activity"}
          </h2>
          <p>Last observed activity, not a launch or promotion decision.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {liveStreamRunning && <LinkArrow href="#benchmarks">Open live runner</LinkArrow>}
          <LinkArrow href="#runs/activity">Open run activity</LinkArrow>
        </div>
      </div>

      {liveStreamRunning && telemetry && (
        <div className="live-banner-strip" data-live-banner-indicator>
          <div className="live-banner-main">
            <span className="live-pulse-dot" aria-hidden="true"/>
            <Radio size={15} aria-hidden="true"/>
            <strong>{telemetry.cycle || "Active Sweep"}</strong>
            <span>
              {telemetry.totals.active_lanes} active · {telemetry.totals.completed_lanes} done ·{" "}
              {telemetry.totals.completed_calls.toLocaleString()} calls
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {telemetry.compactionViolation ? (
              <Badge tone="red">
                <ShieldAlert/> Compactions = {telemetry.totals.compactions}
              </Badge>
            ) : (
              <Badge tone="green">
                <ShieldCheck/> Compactions = 0
              </Badge>
            )}
            <Badge tone="blue">5s Live Poll</Badge>
          </div>
        </div>
      )}

      {displayed.map((run, index) => {
        const state =
          run.state !== "running"
            ? run.state
            : !live(run.state, run.at)
              ? "No recent signal"
              : runIsLive(run)
                ? "In progress"
                : "Awaiting next trial or comparison";
        return (
          <details className="activity-summary" key={run.id} open={index === 0 || runIsLive(run) || undefined}>
            <summary>
              <strong>{title(run)}</strong>
              <small>
                {utc(run.at)} · {state}
              </small>
            </summary>
            <ul>
              {summarize(run)
                .slice(0, 3)
                .map(trial => (
                  <Trial key={trialKey(trial)} run={run} trial={trial}/>
                ))}
            </ul>
          </details>
        );
      })}
    </section>
  );
}

export function ActivityInventory({runs}: {runs: ActivityRun[]}) {
  return <section className="activity-inventory" aria-labelledby="activity-inventory-title">
    <div className="section-row"><div><h2 id="activity-inventory-title">Arena and matched trials</h2>
      <p>Synthetic check counts and open-ring trial scores stay out of the historical dev-set matrix.</p></div></div>
    {runs.map((run, i) => <details className="paper activity-record" key={run.id} open={i === 0 || undefined}>
      <summary><strong>{title(run)}</strong><span>{run.trials.length} trials · {utc(run.at)}</span></summary>
      <ul>{[...run.trials].sort((a, b) => (a.task ?? "").localeCompare(b.task ?? "") || a.slot - b.slot).map(trial =>
        <Trial key={trialKey(trial)} run={run} trial={trial}/>)}</ul>
    </details>)}
    {!runs.length && <p className="paper activity-record">No recorded runs match this filter.</p>}
  </section>;
}
