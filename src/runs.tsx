import {useEffect, useMemo, useState} from "react";
import {ChartNoAxesColumn, Clock3, History, Search, TriangleAlert} from "lucide-react";
import {ActivityBanner, ActivityInventory} from "./activity";
import {decision} from "./decision";
import type {Book, LiveTelemetryState, Run, Task} from "./model";
import {Badge, count, Empty, human, outcome, percent, points, RingBadge, ringName, SectionHead, shortDuration, trackName, utc} from "./ui";

const coverageName: Record<Task["coverage"], string> = {
  pilot: "Pilot scored", baseline: "Baseline only", none: "No score",
};

function RunCard({row, selected, source}: {row: Run; selected: boolean; source?: string}) {
  const tone = row.state === "harness-failure" ? "red" : row.state === "graded" ? "green" : "stone";
  return <article className={`paper run-card ${selected ? "run-selected" : ""}`} id={row.id} data-run-card>
    <div className="run-top">
      <div><h3>{human(row.task)}</h3><span className="run-alias">PLE:{row.id}</span></div>
      <span className={`run-score ${row.score === null ? "missing-score" : ""}`}>{percent(row.score)}</span>
    </div>
    <div className="flex flex-wrap gap-2"><Badge tone={tone}>{outcome[row.state]}</Badge><Badge>{row.version ?? "No release tag"}</Badge>
      <Badge>{row.area === "baselines" ? "Baseline" : "Exploratory"}</Badge></div>
    <dl className="card-values">
      <div><dt>Model</dt><dd>{row.model ?? "Unknown"}</dd></div>
      <div><dt>Recorded</dt><dd>{utc(row.at)}</dd></div>
      <div><dt>Duration</dt><dd>{shortDuration(row.seconds)}</dd></div>
    </dl>
    <details className="run-evidence" open={selected || undefined}>
      <summary>Evidence details</summary>
      <dl className="card-values">
        <div><dt>Evidence class</dt><dd>{row.role} · {row.area === "baselines" ? "baseline workspace" : "pilot workspace"}</dd></div>
        <div><dt>Evaluator completion</dt><dd>{row.complete === null ? "Not recorded" : row.complete ? "Complete" : "Incomplete"}</dd></div>
        <div><dt>G gate</dt><dd>{row.gate ?? "Not recorded"}</dd></div>
        <div><dt>Steps / dispatches</dt><dd>{row.steps ?? "—"} / {row.dispatches ?? "—"}</dd></div>
        {source && <div><dt>Local provenance</dt><dd><code>{source}</code></dd></div>}
      </dl>
    </details>
  </article>;
}

function Attempts({book, selected, sources}: {book: Book; selected: string; sources: Record<string, string>}) {
  const [query, setQuery] = useState("");
  const [track, setTrack] = useState("");
  const [model, setModel] = useState("");
  const [result, setResult] = useState("");
  const [version, setVersion] = useState("");
  const models = [...new Set(book.runs.map(run => run.model).filter(Boolean))].sort();
  const clear = () => {setQuery(""); setTrack(""); setModel(""); setResult(""); setVersion("");};
  useEffect(() => {
    if (!selected || !document.getElementById(selected)) return;
    requestAnimationFrame(() => document.getElementById(selected)?.scrollIntoView({block: "start"}));
  }, [selected]);
  const rows = useMemo(() => book.runs.filter(row =>
    (!track || row.track === track) && (!model || (row.model ?? "Unknown") === model) &&
    (!result || row.state === result) && (!version || row.version === version) &&
    (!query.trim() || `${row.id} ${row.task} ${human(row.task)}`.toLowerCase().includes(query.toLowerCase().trim()))
  ), [book.runs, track, model, result, version, query]);
  const versions = [...Array.from({length: 8}, (_, i) => `H${i}`), ...Array.from({length: 7}, (_, i) => `v${i + 1}`)];
  return <section aria-labelledby="inventory-title">
    <div className="section-row"><div><h2 id="inventory-title">Historical run inventory</h2>
      <p>Find where a run gained or lost ground. Use these historical attempts to choose what to investigate, not as matched controls.</p></div>
      <span className="list-count" role="status">{rows.length} of {book.runs.length} records</span>
    </div>
    <div className="filters paper">
      <label>Find a result<span className="search-field"><Search size={16} aria-hidden="true"/>
        <input value={query} onChange={event => setQuery(event.target.value)} type="search" placeholder="Task or evidence ID"/></span></label>
      <label>Track<select value={track} onChange={event => {setTrack(event.target.value); setVersion("");}}>
        <option value="">All tracks</option>{Object.entries(trackName).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select></label>
      <label>Release<select value={version} onChange={event => setVersion(event.target.value)}>
        <option value="">All releases</option>{versions.filter(v => !track || (track === "hermes" && v.startsWith("H")) ||
          (track === "ghcp" && v.startsWith("v"))).map(v => <option key={v}>{v}</option>)}
      </select></label>
      <label>Model<select value={model} onChange={event => setModel(event.target.value)}>
        <option value="">All models</option>{[...models, "Unknown"].map(value => <option key={value}>{value}</option>)}
      </select></label>
      <label>Outcome<select value={result} onChange={event => setResult(event.target.value)}>
        <option value="">All outcomes</option>{Object.entries(outcome).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select></label>
    </div>
    {!rows.length && <Empty>No matching attempts. <button className="text-link" onClick={clear} type="button">Clear filters</button></Empty>}
    {(Object.keys(trackName) as Run["track"][]).map(key => {
      const subset = rows.filter(row => row.track === key);
      return subset.length > 0 && <section className="run-group" key={key} aria-label={trackName[key]}>
        <h3 className="group-heading"><Clock3 size={15} aria-hidden="true"/>{trackName[key]} <span>{count(subset.length, "record")}</span></h3>
        <div className="run-grid">{subset.map(row => <RunCard key={row.id} row={row} source={sources[row.id]} selected={selected === row.id}/>)}</div>
      </section>;
    })}
  </section>;
}

function Matrix({book}: {book: Book}) {
  const [query, setQuery] = useState("");
  const [domain, setDomain] = useState("");
  const [coverage, setCoverage] = useState("");
  const [order, setOrder] = useState("domain");
  const [ring, setRing] = useState("");
  const visible = book.tasks.filter(task => (!domain || task.domain === domain) &&
    (!ring || task.ring === ring) &&
    (!coverage || task.ring !== "sealedHoldout" && (coverage === "no-pilot" ? task.coverage !== "pilot" : task.coverage === coverage)) &&
    (!query.trim() || `${task.id} ${human(task.id)}`.includes(query.toLowerCase().trim())));
  if (order === "best") visible.sort((a, b) => (b.best ?? -1) - (a.best ?? -1));
  if (order === "task") visible.sort((a, b) => a.id.localeCompare(b.id));
  const pilot = book.tasks.filter(task => task.coverage === "pilot").length;
  const baseline = book.tasks.filter(task => task.coverage === "baseline").length;
  const sealed = book.rings.sealedHoldout.length;
  const noScore = book.tasks.length - sealed - pilot - baseline;
  const ringTotals = (["anchor", "openWave", "sealedHoldout"] as const).map(key =>
    `${book.rings[key].length} ${ringName[key].toLowerCase()}`);
  const holdoutMix = book.domains.map((domain, i) =>
    `${book.tasks.filter(task => task.domain === domain && task.ring === "sealedHoldout").length} ${["CE", "EE", "ME", "SE"][i]}`);
  return <section aria-labelledby="matrix-title">
    <div className="section-row"><div><h2 id="matrix-title">Dev-set coverage matrix</h2>
      <p>{pilot} pilot-scored, {baseline} baseline-only, {noScore} without an open-ring score; {sealed} holdouts withheld.</p></div>
      <span className="list-count" role="status">{visible.length} of {book.tasks.length} tasks</span>
    </div>
    <div className="filters paper">
      <label>Find a task<span className="search-field"><Search size={16} aria-hidden="true"/>
        <input value={query} onChange={event => setQuery(event.target.value)} type="search" placeholder="Task name"/></span></label>
      <label>Discipline<select value={domain} onChange={event => setDomain(event.target.value)}>
        <option value="">All disciplines</option>{book.domains.map(value => <option key={value}>{value}</option>)}
      </select></label>
      <label>Coverage<select value={coverage} onChange={event => setCoverage(event.target.value)}>
        <option value="">All coverage</option><option value="no-pilot">No pilot score</option>
        {Object.entries(coverageName).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select></label>
      <label>Order<select value={order} onChange={event => setOrder(event.target.value)}>
        <option value="domain">By discipline</option><option value="task">Task name</option><option value="best">Best score</option>
      </select></label>
      <label>Task ring<select value={ring} onChange={event => {setRing(event.target.value); setCoverage("");}}>
        <option value="">All rings</option>{Object.entries(ringName).map(([id, name]) =>
          <option value={id} key={id}>{name}</option>)}
      </select></label>
    </div>
    <p className="matrix-note">{book.ringSource === "factory" ? "Pinned roster" : "Provisional roster (planning only)"}: {ringTotals.join(" · ")}.
      {" "}Sealed holdout mix: {holdoutMix.join(", ")}. Baseline is the best recorded control; delta is not a matched comparison.</p>
    {visible.length ? <div className="paper matrix">
      <div className="matrix-labels" aria-hidden="true"><span>Task / discipline</span><span>Coverage</span><span>Best</span><span>Baseline</span><span>Delta</span><span>G gate</span></div>
      {visible.map(task => <details className="matrix-row" key={task.id} data-task-row data-ring={task.ring}>
        <summary>
          <span className="matrix-task"><strong>{human(task.id)}</strong><small>{task.domain}</small><RingBadge ring={task.ring}/></span>
          <span data-label="Coverage"><Badge tone={task.coverage === "pilot" ? "green" : task.coverage === "baseline" ? "amber" : "stone"}>{task.ring === "sealedHoldout" ? "Withheld" : coverageName[task.coverage]}</Badge></span>
          <span data-label="Best">{task.best === null ? "—" : percent(task.best)}</span>
          <span data-label="Baseline">{task.baseline === null ? "—" : percent(task.baseline)}</span>
          <span data-label="Delta">{task.delta === null ? "—" : points(task.delta)}</span>
          <span data-label="G gate">{task.ring === "sealedHoldout" ? "—" : task.gate ?? "Unknown"}</span>
        </summary>
        <div className="matrix-detail">{task.ring === "sealedHoldout" ? "Aggregate score only. No task-level results or diagnostics are published." :
          <>{count(task.count, "official result")}. {task.coverage !== "pilot" ? "No pilot score. " : ""}
          {task.baseline === null ? "No measured control. " : ""}{task.gate === null ? "No recorded G verdict." : `Recorded gate: ${task.gate}.`}</>}</div>
      </details>)}
    </div> : <Empty>No tasks match; change the filters or search.</Empty>}
  </section>;
}

export function Runs({
  book,
  selected,
  sources,
  telemetry = null,
}: {
  book: Book;
  selected: string;
  sources: Record<string, string>;
  telemetry?: LiveTelemetryState | null;
}) {
  const matrix = selected === "coverage";
  const activity = selected === "activity";
  const [kind, setKind] = useState("");
  useEffect(() => {
    if (activity) document.getElementById("runs-heading")?.scrollIntoView({block: "start"});
  }, [activity]);
  return <div className="page-frame runs-page">
    <div className="runs-intro">
      <SectionHead title="Evidence for the next run" id="runs-heading">Anchors test regression. Fresh calibration waves test transfer. The sealed ring is for release only, never diagnosis.</SectionHead>
      <aside className="paper note-card"><TriangleAlert size={20} aria-hidden="true"/>
        <p><strong>Keep the evidence separate.</strong> Do not read a gate verdict from a score or count a measured zero as a missing run. The ledger below is not a matched {decision.candidate} result.</p></aside>
    </div>
    {!activity && <ActivityBanner runs={book.activity} telemetry={telemetry}/>}
    <div className="segmented runs-tabs" aria-label="Evidence views">
      <a href="#runs" aria-current={!matrix && !activity ? "page" : undefined}><History size={16}/> Run inventory</a>
      <a href="#runs/activity" aria-current={activity ? "page" : undefined}>Arena &amp; matched</a>
      <a href="#runs/coverage" aria-current={matrix ? "page" : undefined}><ChartNoAxesColumn size={16}/> Task ring matrix</a>
      <a href="#benchmarks">Benchmarks (A → A+B)</a>
      <a href="#benchmarks/trends">Score Trends</a>
    </div>
    {matrix ? <Matrix book={book}/> : activity ? <>
      <div className="filters paper activity-filter"><label>Run kind<select value={kind} onChange={event => setKind(event.target.value)}>
        <option value="">All activity</option><option value="arena">Synthetic Arena</option>
        <option value="open">Open-21 sweep</option>
        <option value="wave">Matched calibration</option><option value="anchor">Matched anchors</option>
      </select></label></div>
      <ActivityInventory runs={book.activity.filter(run => !kind || run.kind === kind)}/>
    </> : <Attempts key={selected} book={book} selected={selected} sources={sources}/>}
  </div>;
}
