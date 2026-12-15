import {useEffect, useState} from "react";
import {createRoot} from "react-dom/client";
import {BookOpenText, CircleAlert} from "lucide-react";
import "@fontsource-variable/figtree";
import "./style.css";
import {parseFeed, mergeLocal, resolveStepId} from "../site/projection.mjs";
import {Benchmarks} from "./benchmarks";
import {Brief} from "./brief";
import {Plan} from "./plan";
import {Runs} from "./runs";
import {Tasks} from "./tasks";
import {useLiveTelemetry} from "./telemetry";
import type {Book} from "./model";

const taskPage = document.documentElement.dataset.page === "tasks";
const offline = location.protocol === "file:";
const local = !offline && document.querySelector<HTMLMetaElement>('meta[name="ple-local-feed"]')?.content === "./status.json";
const home = taskPage ? "./index.html" : "";
const tasksLink = offline && !taskPage ? "#tasks" : "./tasks.html";
type Page = "brief" | "plan" | "benchmarks" | "tasks" | "runs";
const pages: [Page, string][] = [
  ["brief", "Brief"],
  ["plan", "Plan"],
  ["benchmarks", "Benchmarks"],
  ["tasks", "Tasks"],
  ["runs", "Runs"],
];

function readHash() {
  const [section, selected = ""] = location.hash.slice(1).split("/");
  if (!taskPage && section === "runs" && selected === "benchmarks") {
    return {page: "benchmarks" as Page, selected: "", redirect: "#benchmarks"};
  }
  if (!taskPage && section === "trends") {
    return {page: "benchmarks" as Page, selected: "trends", redirect: "#benchmarks/trends"};
  }
  const page = taskPage ? "tasks" : pages.find(([id]) => id === section)?.[0] ?? "brief";
  const rawSelection = taskPage ? section.replace(/^(?:task-|PLE:)/, "") : selected;
  const valid = /^[a-z0-9-]+$/.test(rawSelection) ? rawSelection : "";
  const selection = page === "plan" || page === "tasks" ? resolveStepId(valid) : valid;
  const redirect = selection === valid ? null : taskPage ? `#${selection}` : `#${page}/${selection}`;
  return {page, selected: selection, redirect};
}

function initial() {
  try {
    const data = document.getElementById("fieldbook-data")?.textContent;
    return data ? parseFeed(JSON.parse(data)) : null;
  } catch (error) {
    console.warn("The embedded Fieldbook could not be validated", error);
    return null;
  }
}

async function json(url: string) {
  const response = await fetch(url, {cache: "no-cache", signal: AbortSignal.timeout(7000)});
  if (!response.ok) throw new Error("Status feed not available");
  return response.json();
}

function useFieldbook() {
  const [data, setData] = useState<Book | null>(initial);
  const [sources, setSources] = useState<Record<string, string>>({});
  const [warning, setWarning] = useState("");
  useEffect(() => {
    if (offline) return;
    let active = true;
    let refreshing = false;
    let lastBook = initial();
    const refresh = async () => {
      if (!active || refreshing || document.visibilityState === "hidden") return;
      refreshing = true;
      try {
        const published = parseFeed(await json("./fieldbook.json"));
        if (lastBook && published.revision < lastBook.revision) throw new Error("Older workflow revision");
        const snapshot = local ? mergeLocal(published, await json("./status.json")) : {data: published, sources: {}};
        if (active) {
          lastBook = snapshot.data;
          setData(snapshot.data);
          setSources(snapshot.sources);
          setWarning("");
        }
      } catch (error) {
        console.warn("Fieldbook refresh failed", error);
        if (active) setWarning(lastBook ? "Could not refresh the Fieldbook. Showing the last valid edition." : "The Fieldbook could not be loaded.");
      } finally {
        refreshing = false;
      }
    };
    void refresh();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    const timer = window.setInterval(refresh, 60_000);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return {data, sources, warning};
}

function App() {
  const [route, setRoute] = useState(readHash);
  const {data, sources, warning} = useFieldbook();
  const liveTelemetry = useLiveTelemetry(data?.rings?.sealedHoldout ?? []);
  const edition = offline ? "Offline edition" : local ? "Local evidence" : "Public edition";
  useEffect(() => {
    let activePage = readHash().page;
    const read = () => {
      const next = readHash();
      if (next.redirect) window.history.replaceState(window.history.state, "", next.redirect);
      if (!next.selected && next.page !== activePage) window.scrollTo(0, 0);
      activePage = next.page;
      setRoute(next);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  return <div className="notebook">
    <a className="skip-link" href="#content" onClick={event => {
      event.preventDefault();
      document.getElementById("content")?.focus();
    }}>Skip to content</a>
    <header className="mast">
      <a href={`${home}#brief`} className="brand"><span><BookOpenText size={20} aria-hidden="true"/></span> PLE Status <small>Fieldbook</small></a>
      <nav aria-label="Fieldbook sections">
        {pages.map(([id, label]) => <a key={id} href={id === "tasks" ? tasksLink : `${home}#${id}`}
          aria-current={route.page === id && !(id === "benchmarks" && route.selected === "trends") ? "page" : undefined}>{label}</a>)}
        <a href={`${home}#benchmarks/trends`}
          aria-current={route.page === "benchmarks" && route.selected === "trends" ? "page" : undefined}>Trends</a>
      </nav>
    </header>
    <main id="content" tabIndex={-1}>
      {warning && <p className="warning page-frame" role="status"><CircleAlert size={16}/>{warning}</p>}
      {!data && <p className="page-frame loading">{warning ? "Retry by reloading this page." : offline ? "This edition is missing its embedded data." : "Opening the Fieldbook…"}</p>}
      {data && route.page === "brief" && <Brief book={data} edition={edition} selected={route.selected} telemetry={liveTelemetry.telemetry}/>}
      {data && route.page === "plan" && <Plan book={data} edition={edition} selected={route.selected} tasksLink={tasksLink}/>}
      {data && route.page === "benchmarks" && <Benchmarks book={data} edition={edition} selected={route.selected} liveTelemetry={liveTelemetry}/>}
      {data && route.page === "runs" && <Runs book={data} sources={sources} selected={route.selected} telemetry={liveTelemetry.telemetry}/>}
      {data && route.page === "tasks" && <Tasks key={route.selected} book={data} home={home} selected={route.selected}/>}
    </main>
    <footer className="page-frame footer">
      <span><BookOpenText size={16} aria-hidden="true"/> PLE Status Fieldbook</span>
      <span>{edition} · read-only evidence</span>
    </footer>
  </div>;
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing Fieldbook root");
createRoot(root).render(<App/>);
