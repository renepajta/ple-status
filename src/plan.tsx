import {useEffect, useState} from "react";
import {ArrowRight, Check, CircleDashed, GitBranch, Minus, Plus} from "lucide-react";
import type {Book, Chapter} from "./model";
import {Badge, count, EvidenceTime, LinkArrow, ResearchGoal, SectionHead, StepBadge, utc} from "./ui";

const center = [125, 375, 625, 875];

function PlanWiring() {
  return <div className="wiring" aria-hidden="true">
    <svg viewBox="0 0 1000 100" preserveAspectRatio="none">
      <defs><marker id="plan-arrow" markerWidth="7" markerHeight="7" refX="5.6" refY="3.5" orient="auto" markerUnits="userSpaceOnUse">
        <path d="M0 0 L6 3.5 L0 7 Z" fill="currentColor"/>
      </marker></defs>
      <circle cx="500" cy="3" r="3" fill="currentColor"/>
      {center.map(x => <path key={x} className="plan-connector"
        d={`M500 3 V19 Q500 26 ${x < 500 ? 492 : 508} 26 H${x < 500 ? x + 12 : x - 12} Q${x} 26 ${x} 38 V96`}
      markerEnd="url(#plan-arrow)"/>)}
      <path className="plan-feedback" d="M134 98 V58 Q134 47 147 47 H355 Q368 47 368 58 V96" markerEnd="url(#plan-arrow)"/>
      <path className="plan-feedback" d="M385 98 V78 Q385 68 398 68 H602 Q615 68 615 78 V96" markerEnd="url(#plan-arrow)"/>
      <path className="plan-feedback" d="M635 98 V78 Q635 68 648 68 H852 Q865 68 865 78 V96" markerEnd="url(#plan-arrow)"/>
    </svg>
    <span className="wire-label wire-first">Case-free failure mechanism</span>
    <span className="wire-label wire-second">Fictional benchmark</span>
    <span className="wire-label wire-third">Pinned candidate</span>
  </div>;
}

function ChapterCard({chapter, expanded, selected, book, toggle}: {
  chapter: Chapter; expanded: boolean; selected: string; book: Book; toggle: () => void;
}) {
  const primary = chapter.steps.filter(step => !step.reference);
  const recorded = primary.filter(step => (step.update?.status ?? step.report) === "complete").length;
  const waiting = primary.length - recorded;
  const target = `chapter-${chapter.id}`;
  const titles = new Map(book.chapters.flatMap(part => part.steps).map(step => [step.id, step.title]));
  const stepCard = (step: Chapter["steps"][number]) =>
    <details className="step" key={step.id} id={step.id} open={selected === step.id || undefined}>
      <summary>{step.title}</summary>
      <div className="step-body">
        <div className="flex flex-wrap items-center gap-2"><StepBadge step={step}/><code>PLE:{step.id}</code></div>
        <p>{step.text}</p>
        {step.update && <p className="small">Verified {utc(step.update.verifiedAt)}</p>}
        {step.needs.length > 0 && <div className="dependencies"><b>Prerequisites</b>
          {step.needs.map(id => <a key={id} href={`#plan/${id}`}>{titles.get(id)} <ArrowRight size={12}/></a>)}
        </div>}
      </div>
    </details>;
  const references = chapter.steps.filter(step => step.reference);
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
        {expanded ? "Fold this chapter" : `Show ${count(primary.length, "step")}`}
      </button>
    </div>
    <div className="steps" id={target} hidden={!expanded}>
      {primary.map(stepCard)}
      {references.length > 0 && <><p className="reference-label">Checks & references</p>{references.map(stepCard)}</>}
      {chapter.id === "vault" && <details className="step"><summary>Ten-stream catalog</summary>
        <ol className="stream-list">{book.streams.map(stream => <li key={stream}>{stream}</li>)}</ol>
      </details>}
      {chapter.id === "research" && <a className="text-link inline-block px-4 py-3" href="#runs/coverage">Open the task ring matrix</a>}
    </div>
  </article>;
}

export function Plan({book, selected, edition, tasksLink}: {book: Book; selected: string; edition: string; tasksLink: string}) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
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
    <SectionHead title="PLE Solver Factory" id="plan-heading">
      Open a chapter for its steps and handoff. Dashed links show how evidence moves, not what has been cleared.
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
      <ResearchGoal book={book}/>
      <PlanWiring/>
      <div className="chapter-grid">
        {book.chapters.map(chapter => <ChapterCard key={chapter.id} chapter={chapter} book={book}
          expanded={expanded.has(chapter.id)} toggle={() => toggle(chapter.id)} selected={selected}/>)}
      </div>
      <div className="plan-margin">
        <span><GitBranch size={16} aria-hidden="true"/> Diagnose anchors and post-score open-wave misses. No holdout feedback.</span>
        <LinkArrow href="#runs/coverage">Browse the task rings</LinkArrow>
      </div>
    </section>
  </div>;
}
