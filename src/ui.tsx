import type {ReactNode} from "react";
import {ArrowRight, BookOpen, Check, CircleDashed, Clock3, Dot, GitBranch, TriangleAlert} from "lucide-react";
import type {Book, Ring, Run, Step} from "./model";

export const percent = (value: number | null | undefined) => value == null
  ? "Not scored" : new Intl.NumberFormat("en", {style: "percent", maximumFractionDigits: 2}).format(value);
export const points = (value: number | null) => value === null
  ? "Not compared" : `${value > 0 ? "+" : ""}${(value * 100).toFixed(2)} pp`;
export const human = (slug: string) => slug.replaceAll("-", " ");
export const utc = (value: string | null) => value
  ? new Intl.DateTimeFormat("en-GB", {dateStyle: "medium", timeStyle: "short", timeZone: "UTC"}).format(new Date(value)) + " UTC"
  : "Not recorded";
export const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;
export const shortDuration = (seconds: number | null) => {
  if (seconds === null) return "Not recorded";
  const mins = Math.floor(seconds / 60);
  return mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : mins
    ? `${mins}m ${Math.round(seconds % 60)}s` : `${Math.round(seconds)}s`;
};
export const trackName: Record<Run["track"], string> = {
  hermes: "Stock Hermes / Opus", ghcp: "ghcp Wind Tunnel", reference: "Controls & other",
};
export const outcome: Record<Run["state"], string> = {
  graded: "Graded", "harness-failure": "Harness failure", unmeasured: "Unmeasured",
  "measured-other": "Measured",
};

export function Badge({tone = "stone", children}: {
  tone?: "stone" | "green" | "amber" | "blue" | "purple" | "red"; children: ReactNode;
}) {
  return <span className={`tag tag-${tone}`}>{children}</span>;
}

export const ringName: Record<Ring, string> = {
  anchor: "Anchor", openWave: "Open Wave", sealedHoldout: "Sealed Holdout",
};

export function RingBadge({ring}: {ring: Ring}) {
  return <Badge tone={ring === "anchor" ? "blue" : ring === "openWave" ? "green" : "purple"}>{ringName[ring]}</Badge>;
}

export function ResearchGoal({book, brief = false}: {book: Book; brief?: boolean}) {
  const Heading = brief ? "h1" : "h2";
  const id = brief ? "brief-heading" : "goal-title";
  return <section className={`ink-panel goal${brief ? " brief-goal" : ""}`} aria-labelledby={id}>
    <div className="goal-label"><GitBranch size={19} aria-hidden="true"/> Shared research goal</div>
    <Heading className="goal-line" id={id}>{book.goal.headline}</Heading>
    <p>{book.goal.detail}</p>
    <div className="flex flex-wrap gap-2">
      <Badge tone="amber">Holdout is score-only</Badge>
      <Badge tone="blue">{book.ringSource === "factory" ? "Factory ring assignments" : "Provisional rings"}</Badge>
    </div>
    <div className="goal-footer">
      {(Object.keys(ringName) as Ring[]).map(ring => <span key={ring}>{book.rings[ring].length} {ringName[ring].toLowerCase()} tasks</span>)}
    </div>
  </section>;
}

export function StepBadge({step}: {step: Step}) {
  const report = step.update?.status ?? step.report;
  const stale = report === "running" && step.update &&
    Date.now() - Date.parse(step.update.verifiedAt) > 24 * 60 * 60 * 1000;
  if (stale) return <Badge tone="amber"><Clock3/> Stale report</Badge>;
  if (report === "complete") return <Badge tone="green"><Check/> Verified done</Badge>;
  if (report === "running") return <Badge tone="blue"><Dot/> Active · last report</Badge>;
  if (report === "blocked") return <Badge tone="red"><TriangleAlert/> Blocked</Badge>;
  if (step.guarded) return <Badge tone="purple">Guarded</Badge>;
  if (report === "unverified") return <Badge tone="amber"><CircleDashed/> Not verified</Badge>;
  return <Badge><CircleDashed/> Open</Badge>;
}

export function EvidenceTime({book, edition}: {book: Book; edition: string}) {
  return <p className="dateline"><Clock3 size={14} aria-hidden="true"/>
    <span>Last recorded {utc(book.verifiedAt)} <span aria-hidden="true">·</span> {edition}</span>
  </p>;
}

export function SectionHead({id, title, children}: {id: string; title: string; children?: ReactNode}) {
  return <header className="section-lead">
    <h1 id={id}>{title}</h1>
    {children && <p>{children}</p>}
  </header>;
}

export function Empty({children}: {children: ReactNode}) {
  return <div className="empty flex items-center gap-3"><BookOpen size={19} aria-hidden="true"/><p>{children}</p></div>;
}

export function LinkArrow({href, children, solid = false}: {href: string; children: ReactNode; solid?: boolean}) {
  return <a className={solid ? "primary-link" : "arrow-link"} href={href}>{children}<ArrowRight size={16} aria-hidden="true"/></a>;
}
