import {useEffect} from "react";
import {ArrowUpRight, GitBranch} from "lucide-react";
import {ActivityBanner} from "./activity";
import {capabilities, decision, failureClasses} from "./decision";
import type {Book, Run} from "./model";
import {Badge, EvidenceTime, LinkArrow, percent, points, utc} from "./ui";

function Pilot({name, value, note, run}: {name: string; value: string; note: string; run: Run | null}) {
  return <article className="paper spread-card decision-pilot">
    <h2>{name}</h2>
    <p className="measure">{value}</p>
    <p>{run ? note : "No reviewed result in this edition."}</p>
    {run && <a className="source-link" href={`#runs/${run.id}`}>Open official result <ArrowUpRight size={13} aria-hidden="true"/></a>}
  </article>;
}

export function Brief({book, edition, selected}: {book: Book; edition: string; selected: string}) {
  const {meter, evidence, factoryEvidence: receipts} = book;
  const lift = meter.mep?.score != null && meter.mepControl !== null ? meter.mep.score - meter.mepControl : null;
  const waveTasks = book.rings.openWave.length;
  const holdouts = book.rings.sealedHoldout.length;
  const {arena} = decision;
  const faster = Math.round((1 - arena.candidateSeconds / arena.controlSeconds) * 100);
  useEffect(() => {
    if (selected !== "admission") return;
    const heading = document.getElementById(selected);
    heading?.focus({preventScroll: true});
    heading?.scrollIntoView({block: "start"});
  }, [selected]);
  return <div className="page-frame decision-brief space-y-9 md:space-y-12">
    <div>
      <EvidenceTime book={book} edition={edition}/>
      <ActivityBanner runs={book.activity}/>
      <section className="ink-panel goal brief-goal" aria-labelledby="brief-heading">
        <h1 className="goal-line" id="brief-heading">Unlock the gate. Prove it transfers.</h1>
        <p>Win across Civil, Electrical, Mechanical and Structural by improving the engineering that controls the gate, not the score around it.</p>
        <div className="decision-equation">
          <strong aria-label="Score equals zero point four p plus zero point six times G times O prime">0.4p + 0.6 · G · O′</strong>
          <span>The gate <b>G</b> controls up to <b>60 percentage points</b>. That is headroom, not a forecast.</span>
        </div>
        <div className="goal-footer">
          <span><GitBranch size={16} aria-hidden="true"/> {decision.candidate} · <code>{decision.revision}</code> vs. {decision.incumbent}</span>
          <LinkArrow href="#plan">See the reusable factory</LinkArrow>
        </div>
      </section>
      <div className="brief-spread" aria-label="Historical pilot evidence">
        <Pilot name="Civil · BIM" value={percent(meter.site?.score)} run={meter.site}
          note="Above the 40% ceiling without the gate. Evidence that an individual BIM case can unlock the gated term, not a discipline-wide verdict."/>
        <Pilot name="Mechanical · Thermal LCC" value={percent(meter.heat?.score)} run={meter.heat}
          note="Above the ungated ceiling on a thermal life-cycle-cost pilot. A transfer signal, not a matched H8.3 result."/>
        <Pilot name="Mechanical · 3D coordination" value={points(lift)} run={meter.mep}
          note="Lift over the best recorded control in a spatial coordination case. The runs were not matched."/>
      </div>
      <div className="brief-spread" aria-label="Current position and decision">
        <article className="paper spread-card standing">
          <div className="spread-header"><h2>Where to win</h2><Badge tone="amber">Gate headroom</Badge></div>
          <p className="standing-lede">Structural and Electrical anchors still have low-30s results.</p>
          <p>{meter.roof && <>The incumbent roof result is <strong>{percent(meter.roof.score)}</strong>. </>}Look for missing installed-capacity or governing-limit evidence before changing the solver. The ledger does not infer a gate verdict from a score.</p>
          <LinkArrow href="#runs">Read the run evidence</LinkArrow>
        </article>
        <article className="paper spread-card standing">
          <div className="spread-header"><h2>Protect the comparison</h2><Badge tone="purple">Holdout sealed</Badge></div>
          <p className="standing-lede">{waveTasks} fresh calibration tasks in {decision.waves} waves. {holdouts} sealed holdouts stay untouched.</p>
          <p>Use anchors to detect regressions and Wave 1 to measure first-shot transfer. Freeze the model, runtime and evaluator settings. Inspect open-wave misses only after scoring both arms.</p>
          <LinkArrow href="#runs/coverage">See the task rings</LinkArrow>
        </article>
        <aside className="ink-panel spread-card decision">
          <div className="spread-header"><h2>Next decision</h2><Badge tone="amber">Arena first</Badge></div>
          <p className="decision-point">Verify all four capabilities before spending a real wave.</p>
          <p>Prove activation on the pinned {decision.candidate} build. Then run Wave 1 and the cliff anchors against {decision.incumbent}: <strong>k = {decision.replicates} per arm and task</strong>, up to {decision.jobs} concurrent jobs on the dedicated runner.</p>
          <a className="primary-link" href="#brief/admission">Read the release criteria <ArrowUpRight size={16} aria-hidden="true"/></a>
        </aside>
      </div>
    </div>

    <section aria-labelledby="admission" className="brief-admission">
      <div className="section-row">
        <div><h2 id="admission" tabIndex={-1}>What must work in the Arena</h2><p>Packaged features are not runtime evidence. Verify the four capabilities on the same pin.</p></div>
        <LinkArrow href="#plan/distill-hypothesis">Open the factory gate</LinkArrow>
      </div>
      <div className="paper arena-note">
        <h3>The first synthetic exercise exposed a staging blocker</h3>
        <p>Both earlier arms passed {arena.passedChecks}/{arena.totalChecks} checks in the only completed case ({arena.completed}/{arena.total}). The challenger took {faster}% less time, but the read-only runtime prevented its binder from loading. The case prompted a writable tmpfs staging fix and a cue to optimize the governing cost or length within feasible limits. No benchmark tasks were exposed. This is not a matched runtime proof for {decision.candidate}.</p>
      </div>
      <div className="paper capability-matrix" aria-label="Capability and admission matrix">
        {capabilities.map(row => <article className="capability-row" key={row.name}>
          <div className="capability-name"><h3>{row.name}</h3><Badge tone="blue">{row.status}</Badge></div>
          <dl>
            <div><dt>In the pinned package</dt><dd>{row.packaged}</dd></div>
            <div><dt>Runtime proof still needed</dt><dd>{row.runtime}</dd></div>
            <div><dt>Admission rule</dt><dd>{row.admission}</dd></div>
          </dl>
        </article>)}
      </div>
      <p className="matrix-note">The one-change rule governs future proposals. This candidate activates four capabilities together, so its matched result cannot credit any single change.</p>
    </section>

    <section aria-labelledby="physical-failures">
      <div className="section-row">
        <div><h2 id="physical-failures">What breaks in the field</h2><p>Failure mechanisms and release checks that transfer to new projects.</p></div>
      </div>
      <div className="paper">
        <table className="physical-table" aria-labelledby="physical-failures">
          <thead><tr><th scope="col">Failure mechanism</th><th scope="col">Independent check before release</th></tr></thead>
          <tbody>{failureClasses.map(row => <tr key={row.failure}><th scope="row">{row.failure}</th><td>{row.check}</td></tr>)}</tbody>
        </table>
      </div>
    </section>

    <section aria-labelledby="working-notes">
      <div className="section-row">
        <div><h2 id="working-notes">Working notes</h2><p>Offline validation and runner readiness. Neither substitutes for matched outcomes.</p></div>
      </div>
      <div className="paper signal-grid decision-notes">
        <article><div><h3>Promotion guard</h3>
          <p>{decision.guardTests}/{decision.guardTests} guard tests passed. Advance only if the mean, median and trimmed mean of paired wave deltas are all positive, with no anchor collapse or unjustified slowdown.</p></div></article>
        <article><div><h3>Replicate runner</h3>
          <p>{decision.runnerTests}/{decision.runnerTests} tests passed. <code>--trials {decision.replicates} --jobs {decision.jobs}</code> bounds the comparison; <code>--resume</code> preserves completed measurements. Last VM power report: {evidence.runner.power} · {utc(evidence.runner.checkedAt)}.</p></div></article>
        <article><div><h3>Fictional gate</h3>
          {receipts ? <p>{receipts.synthetic.verified}/{receipts.synthetic.total} expected outcomes in {receipts.synthetic.seconds.toFixed(2)} s. The fixture audit recorded {receipts.leakage.matches} matches across {receipts.leakage.checkedTaskIds} task IDs and {receipts.leakage.checkedPrivateTerms} private terms.</p> :
            <p>No reviewed fixture receipt available in this edition.</p>}</div></article>
        <article><div><h3>Principal Engineer Mentor</h3>
          <p>{evidence.mentor.passed}/{evidence.mentor.total} fixture tests across {evidence.mentor.modules} areas: report fidelity, method applicability, physical margin and authority traceability.</p></div></article>
      </div>
    </section>
  </div>;
}
