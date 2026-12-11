import {useEffect, useRef} from "react";
import {ArrowUpRight, X} from "lucide-react";
import type {Book, Chapter, Step} from "./model";
import {StepBadge, utc} from "./ui";

const sourceLinks: Record<string, string> = {
  "Task ring matrix": "#runs/coverage",
  "Run inventory": "#runs",
  "Existing Mentor fixture baseline": "#plan/mentor-fixtures",
  "40/60 gate note": "#plan/characterize-gate",
  "Fictional suite receipt": "#plan/syn-discrimination-gate",
  "Stock Hermes release history": "#plan/stock-hermes",
  "Vault inventory": "#plan/vault-inventory",
  "H7 package check": "#plan/h7-readiness",
  "gate_report.json": "https://github.com/renepajta/ple-status/blob/main/site/factory-evidence.json",
  "leakage_report.json": "https://github.com/renepajta/ple-status/blob/main/site/factory-evidence.json",
};

export function StepInspector({book, lookup, selection, dismiss}: {
  book: Book; lookup: Map<string, {chapter: Chapter; step: Step}>;
  selection: {chapter: Chapter; step: Step}; dismiss: () => void;
}) {
  const drawer = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const {chapter, step} = selection;
  useEffect(() => {
    const element = drawer.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  useEffect(() => {
    title.current?.focus({preventScroll: true});
    drawer.current?.scrollTo(0, 0);
  }, [step.id]);
  const receipt = book.factoryEvidence;
  const source = step.session?.source;
  const sourceLink = source ? sourceLinks[source] : null;
  const holdout = step.id === "eval-stage-b-holdout" ? book.domains.map((domain, i) =>
    `${book.tasks.filter(task => task.domain === domain && task.ring === "sealedHoldout").length} ${["CE", "EE", "ME", "SE"][i]}`) : null;
  return <dialog ref={drawer} className="step-inspector" aria-labelledby="inspector-title"
    onCancel={event => {event.preventDefault(); dismiss();}}>
    <header className="inspector-head"><span>Step inspector</span>
      <button type="button" onClick={dismiss} aria-label="Close step inspector"><X size={21}/></button>
    </header>
    <div className="inspector-body">
      <p className="chapter-label">{chapter.tag} · {chapter.title}</p>
      <h2 id="inspector-title" ref={title} tabIndex={-1}>{step.title}</h2>
      <div className="inspector-meta"><code>PLE:{step.id}</code><StepBadge step={step}/></div>
      <p>{step.text}</p>
      {holdout && <p>{book.ringSource === "factory" ? "Pinned" : "Provisional"} holdout, stratified across all four disciplines: {holdout.join(", ")}.</p>}
      {step.update && <p className="small">Last reported {utc(step.update.verifiedAt)}</p>}
      {step.receipt === "synthetic" && receipt && <p className="inspector-receipt">
        <strong>{receipt.synthetic.verified}/{receipt.synthetic.total} verified in {receipt.synthetic.seconds.toFixed(2)} s.</strong>{" "}
        {receipt.synthetic.clean} clean passes, {receipt.synthetic.mutant} mutants correctly rejected, and {receipt.synthetic.alternative} valid alternatives passed.
        {" "}{receipt.synthetic.testsPassed} standalone Python tests passed.</p>}
      {step.receipt === "leakage" && receipt && <p className="inspector-receipt"><strong>{receipt.leakage.matches} matches</strong> across {receipt.leakage.checkedTaskIds} task IDs and {receipt.leakage.checkedPrivateTerms} private terms. Only counts are published.</p>}
      {step.session && <dl className="inspector-artifacts">
        <div><dt>Session / actor</dt><dd>{step.session.role}</dd></div>
        <div><dt>Input artifact</dt><dd>{step.session.input}</dd></div>
        <div><dt>Output artifact</dt><dd>{step.session.output}</dd></div>
      </dl>}
      <section>
        <h3>{step.join === "one" ? "Choose one prerequisite" : "Prerequisites"}</h3>
        {step.needs.length ? <ul>{step.needs.map(id =>
          <li key={id}><a href={`#plan/${id}`}>{lookup.get(id)?.step.title ?? id}<ArrowUpRight size={14} aria-hidden="true"/></a></li>)}</ul> :
          <p>No preceding session required.</p>}
      </section>
      {source && <section>
        <h3>Evidence and policy</h3>
        {sourceLink ? <p><a href={sourceLink} target={step.receipt ? "_blank" : undefined}
          rel={step.receipt ? "noreferrer" : undefined}>{step.receipt ? `Reviewed summary · ${source}` : source}<ArrowUpRight size={14} aria-hidden="true"/></a></p> : <p>{source}</p>}
        {!step.receipt && step.report !== "complete" && !step.update && <p>No execution evidence recorded for this step.</p>}
      </section>}
    </div>
  </dialog>;
}
