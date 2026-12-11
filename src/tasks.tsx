import {useEffect, useState} from "react";
import {Search} from "lucide-react";
import type {Book} from "./model";
import {Badge, Empty, human, RingBadge, SectionHead, StepBadge} from "./ui";

export function Tasks({book, selected, home}: {book: Book; selected: string; home: string}) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("");
  const plan = book.chapters.flatMap(chapter => chapter.steps.map(step => ({chapter, step})));
  const match = (id: string, title: string) => {
    const text = query.toLowerCase().trim().replace(/^ple:\s*/, "");
    return !text || id.includes(text) || title.toLowerCase().includes(text);
  };
  const steps = kind === "dev" ? [] : plan.filter(({step}) => match(step.id, step.title));
  const tasks = kind === "workflow" ? [] : book.tasks.filter(task => match(task.id, human(task.id)));
  useEffect(() => {
    if (selected) document.getElementById(`index-${selected}`)?.scrollIntoView({block: "center"});
  }, [selected]);
  return <div className="page-frame index-page">
    <SectionHead title="Tasks" id="index-heading">
      Find a workflow step or one of the 29 development tasks by name, slug, or <code>PLE:</code> reference.
    </SectionHead>
    <div className="filters paper index-filters">
      <label>Search the index<span className="search-field"><Search size={16} aria-hidden="true"/>
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Name or PLE:record-gate-review"/></span></label>
      <label>Kind<select value={kind} onChange={event => setKind(event.target.value)}>
        <option value="">All entries</option><option value="workflow">Workflow steps</option><option value="dev">Development tasks</option>
      </select></label>
      <span className="list-count" role="status">{steps.length + tasks.length} of {plan.length + book.tasks.length} entries</span>
    </div>
    {!steps.length && !tasks.length && <Empty>No entries match this search.</Empty>}
    {!!steps.length && <section className="index-section" aria-label="Workflow steps">
      <h2>Workflow steps</h2>
      {steps.map(({step, chapter}) => <details className="paper index-record" id={`index-${step.id}`} key={step.id} open={selected === step.id || undefined}>
        <summary><strong>{step.title}</strong><code>PLE:{step.id}</code></summary>
        <div>
          <div className="flex flex-wrap gap-2"><Badge tone="purple">{chapter.title}</Badge><StepBadge step={step}/></div>
          <p>{step.text}</p><a className="text-link" href={`${home}#plan/${step.id}`}>Open in the plan</a>
        </div>
      </details>)}
    </section>}
    {!!tasks.length && <section className="index-section" aria-label="Development tasks">
      <h2>Development tasks</h2>
      {tasks.map(task => <details className="paper index-record" id={`index-${task.id}`} key={task.id} open={selected === task.id || undefined}>
        <summary><strong>{human(task.id)}</strong><RingBadge ring={task.ring}/><code>PLE:{task.id}</code></summary>
        <div><p>{task.domain} · {task.ring === "sealedHoldout" ? "Task-level results withheld" : `${task.count} official records`}</p>
          <a className="text-link" href={`${home}#runs/coverage`}>Open the task ring matrix</a></div>
      </details>)}
    </section>}
  </div>;
}
