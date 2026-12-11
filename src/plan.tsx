import {useEffect, useRef, useState} from "react";
import {Check, CircleDashed, GitBranch, Minus, Plus} from "lucide-react";
import {LoopGraph} from "./loop-graph";
import type {Book, Chapter} from "./model";
import {StepInspector} from "./step-inspector";
import {Badge, count, EvidenceTime, LinkArrow, ResearchGoal, SectionHead} from "./ui";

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

function ChapterCard({chapter, expanded, toggle}: {
  chapter: Chapter; expanded: boolean; toggle: () => void;
}) {
  const primary = chapter.steps.filter(step => !step.reference);
  const recorded = primary.filter(step => (step.update?.status ?? step.report) === "complete").length;
  const waiting = primary.length - recorded;
  return <article className={`chapter-card paper ${expanded ? "chapter-open" : ""}`}>
    <button className="chapter-head" type="button" id={`toggle-${chapter.id}`} onClick={toggle}
      aria-expanded={expanded} aria-controls={expanded ? `chapter-${chapter.id}` : undefined}>
      <span className="chapter-label">{chapter.tag}</span>
      <strong className="chapter-title">{chapter.title}</strong><span className="chapter-description">{chapter.description}</span>
      <span className="chapter-totals">
        {recorded > 0 && <Badge tone="green"><Check/> {recorded} verified</Badge>}
        {waiting > 0 && <Badge tone="amber"><CircleDashed/> {waiting} open</Badge>}
      </span>
      <span className="fold-button">
        <span className="fold-mark">{expanded ? <Minus size={14}/> : <Plus size={14}/>}</span>
        {expanded ? "Fold this chapter" : `Show ${count(primary.length, "step")}`}
      </span>
    </button>
  </article>;
}

export function Plan({book, selected, edition, tasksLink}: {book: Book; selected: string; edition: string; tasksLink: string}) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const pendingScroll = useRef("");
  const lookup = new Map(book.chapters.flatMap(chapter => chapter.steps.map(step => [step.id, {chapter, step}] as const)));
  const selection = lookup.get(selected);
  const activeChapter = selection?.chapter.id;
  useEffect(() => {
    if (selected === "goal-title") document.getElementById(selected)?.closest(".goal")?.scrollIntoView({block: "start"});
    if (!selected || !activeChapter) return;
    setExpanded(prior => prior.has(activeChapter) ? prior : new Set([...prior, activeChapter]));
    pendingScroll.current = selected;
  }, [selected, activeChapter]);
  useEffect(() => {
    const target = pendingScroll.current;
    if (!target) return;
    const tile = document.getElementById(target);
    if (!tile) return;
    pendingScroll.current = "";
    if (tile.closest("details")?.open === false) tile.closest("details")?.setAttribute("open", "");
    tile.scrollIntoView({block: "start"});
  }, [expanded, selected]);

  const toggle = (id: string, fromGraph = false) => {
    if (!expanded.has(id)) pendingScroll.current = `chapter-${id}`;
    setExpanded(prior => {
      const next = new Set(prior);
      if (!next.delete(id)) next.add(id);
      return next;
    });
    if (fromGraph) document.getElementById(`toggle-${id}`)?.focus();
  };
  const dismiss = () => {
    window.history.replaceState(window.history.state, "", "#plan");
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    requestAnimationFrame(() => document.getElementById(selected)?.focus({preventScroll: true}));
  };
  const allExpanded = expanded.size === book.chapters.length;
  return <div className="page-frame plan-page">
    <SectionHead title="PLE Solver Factory" id="plan-heading">
      Open a chapter for its steps and handoff. Dashed links show how evidence moves, not what has been cleared.
    </SectionHead>
    <div className="plan-toolbar flex flex-wrap items-center justify-between gap-3">
      <div className="segmented" aria-label="Map controls">
        <button type="button" onClick={() => setExpanded(allExpanded ? new Set() : new Set(book.chapters.map(chapter => chapter.id)))}>
          {allExpanded ? "Fold all loops" : "Expand all loops"}
        </button>
        <a href="#plan/goal-title">Shared goal</a>
        <a href={tasksLink}>Find a step</a>
      </div>
      <EvidenceTime book={book} edition={edition}/>
    </div>
    <section className="plan-map" aria-labelledby="goal-title">
      <ResearchGoal book={book}/>
      <PlanWiring/>
      <div className="chapter-grid">
        {book.chapters.map(chapter => <ChapterCard key={chapter.id} chapter={chapter}
          expanded={expanded.has(chapter.id)} toggle={() => toggle(chapter.id)}/>)}
      </div>
      <div className="expanded-graphs">
        {book.chapters.filter(chapter => expanded.has(chapter.id)).map(chapter =>
          <LoopGraph key={chapter.id} chapter={chapter} streams={book.streams} selected={selected} fold={() => toggle(chapter.id, true)}/>)}
      </div>
      <div className="plan-margin">
        <span><GitBranch size={16} aria-hidden="true"/> Diagnose anchors and post-score open-wave misses. No holdout feedback.</span>
        <LinkArrow href="#runs/coverage">Browse the task rings</LinkArrow>
      </div>
    </section>
    {selection && <StepInspector book={book} lookup={lookup} selection={selection} dismiss={dismiss}/>}
  </div>;
}
