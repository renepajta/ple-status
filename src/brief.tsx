import {useEffect} from "react";
import {ArrowUpRight, GitBranch} from "lucide-react";
import {ActivityBanner} from "./activity";
import {capabilities, decision, failureClasses, thinkingPivot} from "./decision";
import type {Book, LiveTelemetryState, Run} from "./model";
import {Badge, EvidenceTime, LinkArrow, percent, points, utc} from "./ui";

function Pilot({name, value, note, run}: {name: string; value: string; note: string; run: Run | null}) {
  return <article className="paper spread-card decision-pilot">
    <h2>{name}</h2>
    <p className="measure">{value}</p>
    <p>{run ? note : "No reviewed result in this edition."}</p>
    {run && <a className="source-link" href={`#runs/${run.id}`}>Open official result <ArrowUpRight size={13} aria-hidden="true"/></a>}
  </article>;
}

export function Brief({
  book,
  edition,
  selected,
  telemetry = null,
}: {
  book: Book;
  edition: string;
  selected: string;
  telemetry?: LiveTelemetryState | null;
}) {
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
      <ActivityBanner runs={book.activity} telemetry={telemetry}/>
      <section className="ink-panel goal brief-goal" aria-labelledby="brief-heading">
        <h1 className="goal-line" id="brief-heading">Unlock the gate. Prove it transfers.</h1>
        <p>Win across Civil, Electrical, Mechanical and Structural by governing the engineering thinking process, clean context boundaries, and deterministic byte verification—not static textbook bloat.</p>
        <div className="decision-equation">
          <strong aria-label="Score equals zero point four p plus zero point six times G times O prime">0.4p + 0.6 · G · O′</strong>
          <span>The gate <b>G</b> controls up to <b>60 percentage points</b>—headroom, not a forecast. Across coupled checks, small per-step drift compounds steeply (an illustrative independent-gate effect, not a claim of universal statistical independence).</span>
        </div>
        <div className="goal-footer">
          <span><GitBranch size={16} aria-hidden="true"/> Incumbent {decision.incumbent} retained vs. {decision.candidate} · <code>{decision.revision}</code> · 0/{decision.waves} waves burned</span>
          <LinkArrow href="#plan">See the reusable factory</LinkArrow>
        </div>
      </section>
      <div className="brief-spread" aria-label="Historical pilot evidence">
        <Pilot name="Civil · BIM" value={percent(meter.site?.score)} run={meter.site}
          note="Above the 40% ceiling without the gate. Evidence that an individual BIM case can unlock the gated term, not a discipline-wide verdict."/>
        <Pilot name="Mechanical · Thermal LCC" value={percent(meter.heat?.score)} run={meter.heat}
          note="Above the ungated ceiling on a thermal life-cycle-cost pilot. Matched anchor checks prevent regressing multi-plant compliance."/>
        <Pilot name="Mechanical · 3D coordination" value={points(lift)} run={meter.mep}
          note="Lift over the best recorded control in a spatial coordination case. The runs were not matched."/>
      </div>
      <div className="brief-spread" aria-label="Current position and decision">
        <article className="paper spread-card standing">
          <div className="spread-header"><h2>Where to win</h2><Badge tone="amber">Gate headroom</Badge></div>
          <p className="standing-lede">3W/3T/2L on 8 anchors; voluntary delegation was 0/8.</p>
          <p>{meter.roof && <>The incumbent roof result is <strong>{percent(meter.roof.score)}</strong>. </>}Trajectory forensics across 34 open trials showed 0% static prose reads and 0% optional subagent calls on Harbor, while deterministic byte checks drove wins. Separate bounded multi-case envelopes from formal authority holds; never infer a gate verdict from a score.</p>
          <LinkArrow href="#runs">Read the run evidence</LinkArrow>
        </article>
        <article className="paper spread-card standing">
          <div className="spread-header"><h2>Protect the comparison</h2><Badge tone="purple">Holdout sealed</Badge></div>
          <p className="standing-lede">{waveTasks} fresh calibration tasks in {decision.waves} unconsumed waves. {holdouts} sealed holdouts stay untouched.</p>
          <p>Freeze score-blind pre-score interviews before score calibration, suppress partial active-run scores via fail-closed projection, and export post-score open-wave misses only through the station taint ledger.</p>
          <LinkArrow href="#runs/coverage">See the task rings</LinkArrow>
        </article>
        <aside className="ink-panel spread-card decision">
          <div className="spread-header"><h2>Next decision</h2><Badge tone="amber">Outer-loop H14</Badge></div>
          <p className="decision-point">Enforce outer-loop cold-eyes &amp; byte verification before spending Wave 1.</p>
          <p>Retain {decision.incumbent} after {decision.candidate} trailed on anchor mean (35.0% vs. 36.3%). Move cold-eyes primary-source critique and closure audits into mandatory outer-loop runtime hooks (H14 &amp; FreeHand, unmeasured), then re-test anchors and Wave 1 at <strong>k = {decision.replicates}</strong>, up to {decision.jobs} jobs.</p>
          <a className="primary-link" href="#brief/admission">Read the release criteria <ArrowUpRight size={16} aria-hidden="true"/></a>
        </aside>
      </div>
    </div>

    <section aria-labelledby="thinking-pivot">
      <div className="section-row">
        <div><h2 id="thinking-pivot">Thinking-process &amp; clean-context pivot</h2><p>Overnight trajectory forensics, live funnel results, and next outer-loop gate.</p></div>
        <LinkArrow href="#plan">Trace across the four loops</LinkArrow>
      </div>
      <div className="paper signal-grid decision-notes">
        {thinkingPivot.map(item => <article key={item.title}><div><h3>{item.title}</h3><p>{item.detail}</p></div></article>)}
      </div>
    </section>

    <section aria-labelledby="admission" className="brief-admission">
      <div className="section-row">
        <div><h2 id="admission" tabIndex={-1}>What must work in the Arena</h2><p>Packaged features and optional prompt advice are not Harbor runtime guarantees. Enforce critical checks on the exact pin.</p></div>
        <LinkArrow href="#plan/distill-hypothesis">Open the factory gate</LinkArrow>
      </div>
      <div className="paper arena-note">
        <h3>5-case Arena cleared 20/20; 60-minute Harbor exposed optional-tool drop-off</h3>
        <p>Both single-lever challengers passed {arena.passedChecks}/{arena.totalChecks} checks across {arena.completed}/{arena.total} Arena cases ({faster}% faster in clean-context mode) and 11/12 Rung 2 micro-cases (0.0085 Brier, 0 blind spots). On 60-minute Harbor anchors, however, optional subagent critique dropped from 3/4 diagnostic rooms to 0/8—proving pre-exit cold-eyes and byte verification must be harness-enforced rather than prompt-optional.</p>
      </div>
      <div className="paper capability-matrix" aria-label="Capability and admission matrix">
        {capabilities.map(row => <article className="capability-row" key={row.name}>
          <div className="capability-name"><h3>{row.name}</h3><Badge tone="blue">{row.status}</Badge></div>
          <dl>
            <div><dt>In the pinned package</dt><dd>{row.packaged}</dd></div>
            <div><dt>Measured runtime finding</dt><dd>{row.runtime}</dd></div>
            <div><dt>Admission rule</dt><dd>{row.admission}</dd></div>
          </dl>
        </article>)}
      </div>
      <p className="matrix-note">The single-lever and subtraction rules govern every proposal: H8.4 remains incumbent after H13 (4967508) posted 3W/3T/2L on 8 anchors; outer-loop harness enforcement (H14, unmeasured) and the FreeHand runtime challenger (13/13 offline parity, unmeasured on PLE) claim zero benchmark lift until matched evaluation.</p>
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
        <div><h2 id="working-notes">Working notes</h2><p>Offline validation, fail-closed projection, and runner readiness. None substitutes for matched outcomes.</p></div>
      </div>
      <div className="paper signal-grid decision-notes">
        <article><div><h3>Promotion &amp; projection guard</h3>
          <p>{decision.guardTests}/{decision.guardTests} guard tests passed. Fail-closed projection suppresses partial active-run scores and requires read-only pre-score and post-score receipts; advance only exact commits with positive mean, median and trimmed-mean paired deltas.</p></div></article>
        <article><div><h3>Replicate runner</h3>
          <p>{decision.runnerTests}/{decision.runnerTests} tests passed. <code>--trials {decision.replicates} --jobs {decision.jobs}</code> bounds matched runs one ring at a time without retrying consumed first shots. Last VM power report: {evidence.runner.power} · {utc(evidence.runner.checkedAt)}.</p></div></article>
        <article><div><h3>Fictional &amp; context-rot gate</h3>
          {receipts ? <p>{receipts.synthetic.verified}/{receipts.synthetic.total} expected outcomes in {receipts.synthetic.seconds.toFixed(2)} s, paired with offline context-rot stress checks before live spend. The fixture audit recorded {receipts.leakage.matches} matches across {receipts.leakage.checkedTaskIds} task IDs and {receipts.leakage.checkedPrivateTerms} private terms.</p> :
            <p>No reviewed fixture receipt available in this edition.</p>}</div></article>
        <article><div><h3>Principal Engineer Mentor</h3>
          <p>{evidence.mentor.passed}/{evidence.mentor.total} fixture tests across {evidence.mentor.modules} areas: report fidelity, method applicability, physical margin across bounded multi-case envelopes, and formal authority traceability.</p></div></article>
      </div>
    </section>
  </div>;
}
