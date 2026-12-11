import {ArrowUpRight, Check, Cpu, Database, Server, ShieldCheck} from "lucide-react";
import type {Book} from "./model";
import {Badge, EvidenceTime, LinkArrow, percent, points, ResearchGoal, utc} from "./ui";

export function Brief({book, edition, tasksLink}: {book: Book; edition: string; tasksLink: string}) {
  const {meter, evidence} = book;
  const lift = meter.mep?.score != null && meter.mepControl !== null ? meter.mep.score - meter.mepControl : null;
  const pilot = book.tasks.filter(task => task.coverage === "pilot").length;
  const baseline = book.tasks.filter(task => task.coverage === "baseline").length;
  const verdict = book.runs.some(run => run.gate === "pass" || run.gate === "fail");
  const loopBadges = [
    {tone: "blue", text: "Open tasks only"},
    {tone: "green", text: "Accept valid alternatives"},
    {tone: "amber", text: "One change at a time"},
  ] as const;
  const measures = [
    [`Roof deck · Stock Hermes${meter.roof?.version ? ` ${meter.roof.version}` : ""}`, percent(meter.roof?.score), "Normalized roof pilot score", meter.roof?.id],
    ["Hall routing · ghcp", points(lift), "Against the best recorded control", meter.mep?.id],
    ["Heat rejection · ghcp", percent(meter.heat?.score), "Best recorded Wind Tunnel result", meter.heat?.id],
    ["Site model · ghcp", percent(meter.site?.score), "Best recorded Wind Tunnel result", meter.site?.id],
  ];
  return <div className="page-frame space-y-9 md:space-y-12">
    <div>
      <EvidenceTime book={book} edition={edition}/>
      <ResearchGoal book={book} brief/>
      <div className="brief-spread" aria-label="Research loops">
        {book.chapters.slice(0, 3).map((chapter, i) => <article className="paper spread-card loop-card" key={chapter.id}>
          <div className="spread-header"><span>{chapter.tag}</span><Badge tone={loopBadges[i].tone}>{loopBadges[i].text}</Badge></div>
          <h2>{chapter.title}</h2><p>{chapter.description}</p>
        </article>)}
      </div>
      <div className="brief-spread" aria-label="Current standing">
        <article className="paper spread-card standing">
          <div className="spread-header"><h2>Now</h2><Badge tone="green">Current comparison</Badge></div>
          <p className="standing-lede">Incumbent: <strong>H6</strong>. Active candidate: <strong>H8</strong>.</p>
          <div className="flex flex-wrap gap-2">
            <Badge tone="blue">{book.runs.length} official records</Badge>
            <Badge tone="green">{pilot} of {book.tasks.length} pilot-scored</Badge>
            <Badge>{baseline} baseline-only</Badge>
          </div>
        </article>
        <article className="paper spread-card standing">
          <div className="spread-header"><h2>Not cleared</h2><Badge tone="purple">Admission separate</Badge></div>
          <p className="standing-lede">{verdict ? "A historical gate verdict is on record." : "No official gate verdict is recorded."} Passing a synthetic gate does not clear a candidate for the sealed holdout.</p>
          <LinkArrow href="#plan/eval-rc-gate">Open the promotion check</LinkArrow>
        </article>
        <aside className="ink-panel spread-card decision">
          <div className="spread-header"><h2>Next decision</h2></div>
          <p className="decision-point">Compare one change against the incumbent.</p>
          <p>Start with the synthetic gate. Advance only a candidate that improves under matched conditions without making the solver harder to use.</p>
          <LinkArrow href="#plan/distill-hypothesis" solid>Open this step in the plan</LinkArrow>
          <a className="ink-link" href="#plan">See the whole map</a>
        </aside>
      </div>
    </div>

    <section aria-labelledby="readiness-heading" className="brief-notes">
      <div className="section-row">
        <div><h2 id="readiness-heading">Working notes</h2><p>Reviewed pilot signals and operational checks, not release clearance.</p></div>
        <LinkArrow href={tasksLink}>Search the fieldbook</LinkArrow>
      </div>
      <div className="evidence-strip" aria-label="Recorded run highlights">
        {measures.map(([title, value, note, id]) => <article key={title}>
          <h3>{title}</h3>
          <p className="measure">{value}</p>
          <p className="measure-note">{note}</p>
          {id && <a className="source-link" href={`#runs/${id}`}>View result <ArrowUpRight size={13} aria-hidden="true"/></a>}
        </article>)}
      </div>
      <div className="mt-4"><LinkArrow href="#runs">Read the run inventory</LinkArrow></div>
      <div className="paper signal-grid mt-4">
        <article><ShieldCheck aria-hidden="true"/><div><h3>Principal Engineer Mentor</h3>
          <p>{evidence.mentor.passed}/{evidence.mentor.total} fixture tests passed across {evidence.mentor.modules} coverage areas; four independent verdicts.</p>
          {book.factoryEvidence && <p>Synthetic leakage audit: {book.factoryEvidence.leakage.matches} matches across {book.factoryEvidence.leakage.checkedTaskIds} task IDs and {book.factoryEvidence.leakage.checkedPrivateTerms} private terms.</p>}</div></article>
        <article><Cpu aria-hidden="true"/><div><h3>H7 package</h3>
          <p>{evidence.submission.present}/{evidence.submission.total} package checks. No freeze, submission or gate decision implied.</p></div></article>
        <article><Database aria-hidden="true"/><div><h3>Knowledge Vault</h3>
          <p>{evidence.vault.cards} documented cards and {evidence.vault.markdownFiles} Markdown files. Inventory does not establish runtime adoption.</p>
          <details className="mt-1"><summary className="cursor-pointer">Corpus workstreams</summary><p>{book.streams.join(" · ")}</p></details></div></article>
        <article><Server aria-hidden="true"/><div><h3>Azure runner</h3>
          <p>{evidence.runner.size ?? "Size not verified"}. Last power report: {evidence.runner.power} · {utc(evidence.runner.checkedAt)}. Not a worker heartbeat.</p></div></article>
      </div>
      <p className="margin-note"><Check size={16} aria-hidden="true"/> The Fieldbook is read-only. It does not start a run, authorize a submission, or promote a candidate.</p>
    </section>
  </div>;
}
