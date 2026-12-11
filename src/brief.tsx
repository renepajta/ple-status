import {ArrowUpRight, BookOpen, Check, Cpu, Database, Server, ShieldCheck} from "lucide-react";
import type {Book} from "./model";
import {Badge, EvidenceTime, LinkArrow, percent, points, utc} from "./ui";

export function Brief({book, edition, tasksLink}: {book: Book; edition: string; tasksLink: string}) {
  const {meter, evidence} = book;
  const lift = meter.mep?.score != null && meter.mepControl !== null ? meter.mep.score - meter.mepControl : null;
  const pilot = book.tasks.filter(task => task.coverage === "pilot").length;
  const baseline = book.tasks.filter(task => task.coverage === "baseline").length;
  const measures = [
    ["Roof deck · Stock Hermes H6", percent(meter.roof?.score), "Normalized roof pilot score", meter.roof?.id],
    ["Hall routing · ghcp", points(lift), "Against the best recorded control", meter.mep?.id],
    ["Heat rejection · ghcp", percent(meter.heat?.score), "Best recorded Wind Tunnel result", meter.heat?.id],
    ["Site model · ghcp", percent(meter.site?.score), "Best recorded Wind Tunnel result", meter.site?.id],
  ];
  return <div className="page-frame space-y-9 md:space-y-12">
    <section aria-labelledby="brief-heading">
      <EvidenceTime book={book} edition={edition}/>
      <div className="brief-grid">
        <div className="opening">
          <div className="book-rule" aria-hidden="true"><BookOpen size={19}/><span/></div>
          <h1 id="brief-heading">PLE competition<br className="desktop-break"/> Fieldbook</h1>
          <p>Keep the scores, the decisions, and the evidence behind them in one place. A higher score does not clear a gate.</p>
          <div className="flex flex-wrap gap-2">
            <Badge tone="blue">{book.runs.length} official records</Badge>
            <Badge tone="green">{pilot} of {book.tasks.length} pilot-scored</Badge>
            <Badge>{baseline} baseline-only</Badge>
          </div>
        </div>
        <aside className="ink-panel decision">
          <h2>Next decision</h2>
          <p className="decision-point">Use a matched pair to test one change.</p>
          <p>Freeze the control and candidate, record a separate verdict on the <strong>40/60 gate cliff</strong>, and pick one task without a pilot score. Historical scores do not establish eligibility.</p>
          <LinkArrow href="#plan/freeze-paired-run" solid>Open the decision step</LinkArrow>
        </aside>
      </div>
    </section>

    <section aria-labelledby="evidence-heading">
      <div className="section-row">
        <div><h2 id="evidence-heading">What the runs show</h2><p>Four recorded signals, not a head-to-head leaderboard.</p></div>
        <LinkArrow href="#runs">Read the run inventory</LinkArrow>
      </div>
      <div className="evidence-strip">
        {measures.map(([title, value, note, id]) => <article key={title}>
          <h3>{title}</h3>
          <p className="measure">{value}</p>
          <p className="measure-note">{note}</p>
          {id && <a className="source-link" href={`#runs/${id}`}>View result <ArrowUpRight size={13} aria-hidden="true"/></a>}
        </article>)}
      </div>
    </section>

    <section aria-labelledby="readiness-heading" className="brief-notes">
      <div className="section-row">
        <div><h2 id="readiness-heading">In the working notes</h2><p>Operational checks do not substitute for evaluator evidence.</p></div>
        <LinkArrow href={tasksLink}>Search the fieldbook</LinkArrow>
      </div>
      <div className="paper signal-grid">
        <article><ShieldCheck aria-hidden="true"/><div><h3>Principal Engineer Mentor</h3>
          <p>{evidence.mentor.passed}/{evidence.mentor.total} fixture tests passed across {evidence.mentor.modules} coverage areas; four independent verdicts.</p></div></article>
        <article><Cpu aria-hidden="true"/><div><h3>H7 package</h3>
          <p>{evidence.submission.present}/{evidence.submission.total} package checks. No freeze, submission or gate decision implied.</p></div></article>
        <article><Database aria-hidden="true"/><div><h3>Knowledge Vault</h3>
          <p>{evidence.vault.cards} documented cards and {evidence.vault.markdownFiles} Markdown files. A ten-stream plan is tracked separately.</p></div></article>
        <article><Server aria-hidden="true"/><div><h3>Azure runner</h3>
          <p>{evidence.runner.size ?? "Size not verified"}. Last power report: {evidence.runner.power} · {utc(evidence.runner.checkedAt)}. Not a worker heartbeat.</p></div></article>
      </div>
      <p className="margin-note"><Check size={16} aria-hidden="true"/> The Fieldbook is read-only. It does not start a run, authorize a submission, or promote a candidate.</p>
    </section>
  </div>;
}
