import {useEffect, useState} from "react";
import {ArrowRight, Check, CircleDashed, GitBranch, Minus, Plus} from "lucide-react";
import type {Book, Chapter} from "./model";
import {Badge, count, EvidenceTime, LinkArrow, SectionHead, StepBadge, utc} from "./ui";

const center = [100, 300, 500, 700, 900];

function PlanWiring() {
  return <div className="wiring" aria-hidden="true">
    <svg viewBox="0 0 1000 100" preserveAspectRatio="none">
      <defs><marker id="plan-arrow" markerWidth="7" markerHeight="7" refX="5.6" refY="3.5" orient="auto" markerUnits="userSpaceOnUse">
        <path d="M0 0 L6 3.5 L0 7 Z" fill="currentColor"/>
      </marker></defs>
      <circle cx="500" cy="3" r="3" fill="currentColor"/>
      {center.map(x => <path key={x} className="plan-connector" d={x === 500 ? "M500 3 V96" :
        `M500 3 V19 Q500 26 ${x < 500 ? 492 : 508} 26 H${x < 500 ? x + 12 : x - 12} Q${x} 26 ${x} 38 V96`}
      markerEnd="url(#plan-arrow)"/>)}
      <path className="plan-feedback" d="M300 88 V57 Q300 47 312 47 H688 Q700 47 700 59 V96" markerEnd="url(#plan-arrow)"/>
      <path className="plan-feedback" d="M900 88 V77 Q900 69 888 69 H512 Q500 69 500 81 V96" markerEnd="url(#plan-arrow)"/>
    </svg>
    <span className="wire-label wire-first">Comparison evidence → curriculum</span>
    <span className="wire-label wire-second">Coverage gaps → mentor calibration</span>
  </div>;
}

function ChapterCard({chapter, expanded, selected, book, toggle}: {
  chapter: Chapter; expanded: boolean; selected: string; book: Book; toggle: () => void;
}) {
  const recorded = chapter.steps.filter(step => (step.update?.status ?? step.report) === "complete").length;
  const waiting = chapter.steps.length - recorded;
  const target = `chapter-${chapter.id}`;
  const titles = new Map(book.chapters.flatMap(part => part.steps).map(step => [step.id, step.title]));
  return <article className={`chapter-card paper ${expanded ? "chapter-open" : ""}`}>
    <div className="chapter-head">
      <div className="chapter-label">{chapter.tag}</div>
      <h3>{chapter.title}</h3><p>{chapter.description}</p>
      <div className="chapter-totals">
        {recorded > 0 && <Badge tone="green"><Check/> {recorded} recorded</Badge>}
        {waiting > 0 && <Badge tone="amber"><CircleDashed/> {waiting} open</Badge>}
      </div>
      <button className="fold-button" type="button" onClick={toggle} aria-expanded={expanded} aria-controls={target}>
        <span className="fold-mark">{expanded ? <Minus size={14}/> : <Plus size={14}/>}</span>
        {expanded ? "Fold this chapter" : `Show ${count(chapter.steps.length, "step")}`}
      </button>
    </div>
    <div className="steps" id={target} hidden={!expanded}>
      {chapter.steps.map(step => <details className="step" key={step.id} id={step.id} open={selected === step.id || undefined}>
        <summary>{step.title}</summary>
        <div className="step-body">
          <div className="flex flex-wrap items-center gap-2"><StepBadge step={step}/><code>PLE:{step.id}</code></div>
          <p>{step.text}</p>
          {step.update && <p className="small">Verified {utc(step.update.verifiedAt)}</p>}
          {step.needs.length > 0 && <div className="dependencies"><b>Prerequisites</b>
            {step.needs.map(id => <a key={id} href={`#plan/${id}`}>{titles.get(id)} <ArrowRight size={12}/></a>)}
          </div>}
        </div>
      </details>)}
      {chapter.id === "vault" && <details className="step"><summary>Ten-stream catalog</summary>
        <ol className="stream-list">{book.streams.map(stream => <li key={stream}>{stream}</li>)}</ol>
      </details>}
      {chapter.id === "coverage" && <a className="text-link inline-block px-4 py-3" href="#runs/coverage">Open the task matrix</a>}
    </div>
  </article>;
}

export function Plan({book, selected, edition, tasksLink}: {book: Book; selected: string; edition: string; tasksLink: string}) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const all = book.chapters.flatMap(chapter => chapter.steps);
  const activeChapter = book.chapters.find(chapter => chapter.steps.some(step => step.id === selected))?.id;
  useEffect(() => {
    if (!selected || !activeChapter) return;
    setExpanded(prior => prior.has(activeChapter) ? prior : new Set([...prior, activeChapter]));
    const element = document.getElementById(selected);
    if (element && element instanceof HTMLDetailsElement) {
      element.open = true;
      requestAnimationFrame(() => element.scrollIntoView({block: "nearest"}));
    }
  }, [selected, activeChapter]);

  const toggle = (id: string) => setExpanded(prior => {
    const next = new Set(prior);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  return <div className="page-frame plan-page">
    <SectionHead title="How the work fits together" id="plan-heading">
      Open a chapter for the steps, prerequisites, and public evidence it needs. Dashed connectors show how evidence moves, not what has been cleared.
    </SectionHead>
    <div className="plan-toolbar flex flex-wrap items-center justify-between gap-3">
      <div className="segmented" aria-label="Map controls">
        <button type="button" aria-pressed={expanded.size === 0} onClick={() => setExpanded(new Set())}>Overview</button>
        <button type="button" aria-pressed={expanded.size === book.chapters.length} onClick={() => setExpanded(new Set(book.chapters.map(chapter => chapter.id)))}>Expand chapters</button>
        <a href={tasksLink}>Find a step</a>
      </div>
      <EvidenceTime book={book} edition={edition}/>
    </div>
    <section className="plan-map" aria-labelledby="goal-title">
      <div className="ink-panel goal">
        <h2 id="goal-title"><GitBranch size={21} aria-hidden="true"/> Shared research goal</h2>
        <p className="goal-line">Improve the harness without confusing better scores with a cleared gate.</p>
        <p>Use an unchanged control, independent mentor review, and deliberately wider task coverage.</p>
        <div className="flex flex-wrap gap-2"><Badge tone="amber">Admission separate</Badge><Badge tone="blue">Workflow view · read only</Badge></div>
        <div className="goal-footer"><span>{count(all.length, "step")}</span><span>{count(book.chapters.length, "chapter")}</span><span>{count(book.runs.length, "record")}</span></div>
      </div>
      <PlanWiring/>
      <div className="chapter-grid">
        {book.chapters.map(chapter => <ChapterCard key={chapter.id} chapter={chapter} book={book}
          expanded={expanded.has(chapter.id)} toggle={() => toggle(chapter.id)} selected={selected}/>)}
      </div>
      <div className="plan-margin">
        <span><GitBranch size={16} aria-hidden="true"/> Prerequisites are listed inside each step.</span>
        <LinkArrow href="#runs/coverage">See what is still unmeasured</LinkArrow>
      </div>
    </section>
  </div>;
}
