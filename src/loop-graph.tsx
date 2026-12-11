import {useEffect, useRef, useState} from "react";
import {ArrowRight, CornerUpLeft, FileText, Minus} from "lucide-react";
import type {Chapter} from "./model";
import {StepBadge} from "./ui";

type Point = [number, number];
type Edge = {id: string; path: string; feedback?: true};

function rounded(points: Point[]) {
  const distinct = points.filter(([x, y], i) => i === 0 || x !== points[i - 1][0] || y !== points[i - 1][1]);
  function toward([x, y]: Point, [u, v]: Point): Point {
    const distance = Math.min(7, (Math.abs(u - x) + Math.abs(v - y)) / 2);
    return [x + Math.sign(u - x) * distance, y + Math.sign(v - y) * distance];
  }
  return distinct.map((point, i) => i === 0 ? `M${point}` : i === distinct.length - 1 ? `L${point}` :
    `L${toward(point, distinct[i - 1])} Q${point} ${toward(point, distinct[i + 1])}`).join(" ");
}

function useWires(chapter: Chapter) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState<Edge[]>([]);
  const rows = chapter.lanes;
  const {from, to} = chapter.feedback;
  const layoutKey = rows.map(row => row.ids.join(",")).join(";");
  const dependencies = JSON.stringify(chapter.steps.filter(step => step.session).map(step => [step.id, step.needs]));

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const cards = [...root.querySelectorAll<HTMLElement>("[data-step-tile]")];
    const lanes = layoutKey.split(";").flatMap((row, i) => row.split(",").map(id => [id, i] as const));
    const rank = new Map(lanes);
    const prereqs: [string, string[]][] = JSON.parse(dependencies);
    const measure = () => {
      const {x, y, width} = root.getBoundingClientRect();
      const boxes = new Map(cards.map(tile => {
        const r = tile.getBoundingClientRect();
        return [tile.id, {left: r.left - x, right: r.right - x, top: r.top - y, bottom: r.bottom - y, mid: r.left - x + r.width / 2}];
      }));
      const mobile = window.matchMedia("(max-width: 38rem)").matches;
      const routes = prereqs.flatMap(([id, needs]) => {
        const b = boxes.get(id);
        if (!b) return [];
        return needs.flatMap((source, i) => {
          const a = boxes.get(source);
          if (!a) return [];
          const start: Point = [a.mid, a.bottom];
          const end: Point = [b.mid, b.top - 3];
          const context = lanes.filter(([, n]) => n === rank.get(id) || n === rank.get(source));
          const multi = context.length > 2;
          const gutter = width - 9 - i * 5;
          const mid = a.bottom + (b.top - a.bottom) / 2;
          const points: Point[] = mobile && multi ? [
            start, [start[0], a.bottom + 5], [gutter, a.bottom + 5],
            [gutter, b.top - 9], [end[0], b.top - 9], end,
          ] : [start, [start[0], mid], [end[0], mid], end];
          return [{id: `${source}/${id}`, path: rounded(points)}];
        });
      });
      const start = boxes.get(from);
      const end = boxes.get(to);
      const feedback: Edge[] = start ? [{
        id: `${from}/${to}`, feedback: true,
        path: end ? rounded([
          [start.left, (start.top + start.bottom) / 2], [12, (start.top + start.bottom) / 2],
          [12, (end.top + end.bottom) / 2], [end.left - 3, (end.top + end.bottom) / 2],
        ]) : rounded([
          [start.right, (start.top + start.bottom) / 2], [width - 7, (start.top + start.bottom) / 2], [width - 7, root.clientHeight - 3],
        ]),
      }] : [];
      setEdges([...routes, ...feedback]);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    cards.forEach(card => observer.observe(card));
    measure();
    return () => observer.disconnect();
  }, [dependencies, from, layoutKey, to]);
  return {ref, edges};
}

export function LoopGraph({chapter, streams, selected, fold}: {
  chapter: Chapter; streams: string[]; selected: string; fold: () => void;
}) {
  const {ref, edges} = useWires(chapter);
  const steps = new Map(chapter.steps.map(step => [step.id, step]));
  const normal = `arrow-${chapter.id}`;
  const dashed = `feedback-${chapter.id}`;
  return <section className="loop-graph" id={`chapter-${chapter.id}`} aria-labelledby={`graph-title-${chapter.id}`}>
    <header className="graph-head">
      <div><p className="chapter-label">{chapter.tag} · Session map</p><h3 id={`graph-title-${chapter.id}`}>{chapter.title}</h3></div>
      <button type="button" className="fold-button graph-fold" onClick={fold}><Minus size={16}/> Fold chapter</button>
    </header>
    <div className="graph-plot" ref={ref}>
      <svg className="graph-wires" aria-hidden="true">
        <defs>
          <marker id={normal} markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto" markerUnits="userSpaceOnUse">
            <path d="M0 0 L7 4 L0 8 Z" className="wire-tip"/>
          </marker>
          <marker id={dashed} markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto" markerUnits="userSpaceOnUse">
            <path d="M0 0 L7 4 L0 8 Z" className="wire-tip wire-tip-feedback"/>
          </marker>
        </defs>
        {edges.map(edge => <path key={edge.id} d={edge.path} className={edge.feedback ? "graph-return" : "graph-edge"}
          markerEnd={`url(#${edge.feedback ? dashed : normal})`}/>)}
      </svg>
      {chapter.lanes.map(lane => <section key={lane.label} aria-label={lane.label} className="graph-stage">
        <h4>{lane.label}</h4>
        <div className="graph-tiles" data-tiles={lane.ids.length}>
          {lane.ids.map(id => {
            const step = steps.get(id);
            if (!step?.session) return null;
            return <a className="step-tile paper" key={id} id={id} href={`#plan/${id}`} data-step-tile
              aria-current={selected === id ? "step" : undefined} aria-haspopup="dialog">
              <span className="tile-meta"><span className="session-role">{step.session.role}</span><StepBadge step={step}/></span>
              <strong>{step.title}</strong>
              <span className="tile-end"><code>PLE:{id}</code><ArrowRight size={16} aria-hidden="true"/></span>
            </a>;
          })}
        </div>
      </section>)}
    </div>
    <footer className="graph-foot">
      <span className="graph-key"><span aria-hidden="true"/> Prerequisite</span>
      <a href={`#plan/${chapter.feedback.to}`} className="feedback-link"><CornerUpLeft size={16} aria-hidden="true"/>{chapter.feedback.label}</a>
    </footer>
    <details className="graph-references">
      <summary><FileText size={16} aria-hidden="true"/> Checks and earlier references</summary>
      <ul>{chapter.steps.filter(step => step.reference).map(step =>
        <li key={step.id}><a href={`#plan/${step.id}`} id={step.id} aria-haspopup="dialog">{step.title}</a></li>)}</ul>
      {chapter.id === "vault" && <p>Vault streams: {streams.join(" · ")}</p>}
      {chapter.id === "research" && <a className="text-link" href="#runs/coverage">Open the task ring matrix</a>}
    </details>
  </section>;
}
