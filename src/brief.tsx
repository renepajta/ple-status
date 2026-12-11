import {ArrowUpRight, Check, Cpu, Database, Server, ShieldCheck} from "lucide-react";
import type {Book} from "./model";
import {Badge, EvidenceTime, LinkArrow, percent, points, utc} from "./ui";

export function Brief({book, edition, tasksLink}: {book: Book; edition: string; tasksLink: string}) {
  const {meter, evidence} = book;
  const lift = meter.mep?.score != null && meter.mepControl !== null ? meter.mep.score - meter.mepControl : null;
  const pilot = book.tasks.filter(task => task.coverage === "pilot").length;
  const baseline = book.tasks.filter(task => task.coverage === "baseline").length;
  const verdict = book.runs.some(run => run.gate === "pass" || run.gate === "fail");
  const {passed, total} = evidence.mentor;
  const loopBadges = [
    {tone: total === 0 ? "stone" : passed === total ? "green" : "amber",
      text: total === 0 ? "No fixture checks recorded" : `${passed}/${total} fixture checks passed`},
    {tone: "amber", text: "Matched comparison planned"},
    {tone: "amber", text: `${book.tasks.length - pilot} without a pilot score`},
  ] as const;
  const measures = [
    ["Roof deck · Stock Hermes H6", percent(meter.roof?.score), "Normalized roof pilot score", meter.roof?.id],
    ["Hall routing · ghcp", points(lift), "Against the best recorded control", meter.mep?.id],
    ["Heat rejection · ghcp", percent(meter.heat?.score), "Best recorded Wind Tunnel result", meter.heat?.id],
    ["Site model · ghcp", percent(meter.site?.score), "Best recorded Wind Tunnel result", meter.site?.id],
  ];
  return <div className="page-frame space-y-9 md:space-y-12">
    <section aria-labelledby="brief-heading">
      <EvidenceTime book={book} edition={edition}/>
      <h1 className="brief-headline" id="brief-heading">{verdict ? "A gate verdict is on record." : "No gate verdict is recorded."}</h1>
      <div className="brief-spread" aria-label="Research loops">
        {book.chapters.slice(0, 3).map((chapter, i) => <article className="paper spread-card loop-card" key={chapter.id}>
          <div className="spread-header"><span>{chapter.tag}</span><Badge tone={loopBadges[i].tone}>{loopBadges[i].text}</Badge></div>
          <h2>{chapter.title}</h2><p>{chapter.description}</p>
        </article>)}
      </div>
      <div className="brief-spread" aria-label="Current standing">
        <article className="paper spread-card standing">
          <div className="spread-header"><h2>Now</h2><Badge tone="green">Measured pilots</Badge></div>
          <p className="standing-lede">Stock Hermes H6 roof: <strong>{percent(meter.roof?.score)}</strong>. In the ghcp Wind Tunnel: hall MEP <strong>{points(lift)}</strong> vs. the best recorded control; heat <strong>{percent(meter.heat?.score)}</strong>; site <strong>{percent(meter.site?.score)}</strong>.</p>
          <div className="flex flex-wrap gap-2">
            <Badge tone="blue">{book.runs.length} official records</Badge>
            <Badge tone="green">{pilot} of {book.tasks.length} pilot-scored</Badge>
            <Badge>{baseline} baseline-only</Badge>
          </div>
        </article>
        <article className="paper spread-card standing">
          <div className="spread-header"><h2>Not cleared</h2><Badge tone="purple">Admission separate</Badge></div>
          <p className="standing-lede">The score ledger, the H7 package check, and the mentor verdicts each answer a different question. None authorizes the next run.</p>
          <LinkArrow href="#plan/characterize-gate">Open gate review in the plan</LinkArrow>
        </article>
        <aside className="ink-panel spread-card decision">
          <div className="spread-header"><h2>Next decision</h2></div>
          <p className="decision-point">Use a matched pair to test one change.</p>
          <p>Freeze the control and candidate, record a separate verdict on the <strong>40/60 gate cliff</strong>, and pick one task without a pilot score.</p>
          <LinkArrow href="#plan/freeze-paired-run" solid>Open this step in the plan</LinkArrow>
          <a className="ink-link" href="#plan">See the whole map</a>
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
