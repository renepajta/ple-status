import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {existsSync} from "node:fs";
import {mkdir, mkdtemp, readFile, rm, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join, resolve} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import {pathToFileURL} from "node:url";

const [site, offlinePath, output = ".receipts/fieldbook-screenshots"] = process.argv.slice(2);
assert(site && offlinePath, "Usage: node verify_fieldbook.mjs URL OFFLINE_INDEX [SCREENSHOTS]");
const browser = process.env.CHROME_BIN || "chromium";
const profile = await mkdtemp(join(tmpdir(), "fieldbook-chromium-"));
const chrome = spawn(browser, [
  "--headless=new", "--no-sandbox", "--disable-gpu", "--no-first-run",
  "--disable-background-networking", "--disable-extensions",
  `--user-data-dir=${profile}`, "--remote-debugging-port=0", "about:blank",
], {stdio: "ignore"});
let launchError;
chrome.on("error", error => {launchError = error;});
let socket;
try {
  const ready = join(profile, "DevToolsActivePort");
  for (let i = 0; i < 100 && !existsSync(ready) && !launchError; i++) await delay(100);
  if (launchError) throw launchError;
  assert(existsSync(ready), "Chromium did not start");
  const [port] = (await readFile(ready, "utf8")).split(/\r?\n/);
  const targets = await (await fetch(`http://localhost:${port}/json/list`)).json();
  socket = new WebSocket(targets.find(row => row.type === "page").webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, {once: true});
    socket.addEventListener("error", reject, {once: true});
  });
  let seq = 0;
  let telemetryRequests = 0;
  let omitCommandGraph = false;
  let engineeringIdle = false;
  let scoreUpdated = false;
  let missingTokens = false;
  let laneStates = false;
  const pending = new Map();
  const failures = [];
  const offlineRequests = [];
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq;
    const timer = setTimeout(() => {pending.delete(id); reject(new Error(`${method} timed out`));}, 12000);
    pending.set(id, {resolve, reject, timer});
    socket.send(JSON.stringify({id, method, params}));
  });
  const fixture = () => ({
    schema_version: 1, vm_size: "Verification VM", vcpus: 48, ram_gib: 188, status: "running",
    cycle: missingTokens ? "open21-f20-missing-tokens" : "open21-f20-verification", model_name: "claude-opus-5-5", solve_effort: "high", fix_effort: "medium",
    factory_loop: "Open21-AB-v2 · Dual-Snapshot A→A+B · ReplayAgent · 14-Lane LPT",
    harness_bundle: {name: "FreeHand-5Stage F2.0", commit: "1968399", image: "plebench-serve:481fd8f9dde4213c"},
    captured_at_utc: new Date().toISOString(),
    command_graph: {
      schema: "PLE_COMMAND_GRAPH_V1", updated_at_utc: new Date().toISOString(),
      nodes: [
        {id: "session:master", kind: "session", topic: "Master Session", status: "blocked_steering", session_id: "master-verification"},
        {id: "flock:eric", kind: "collaborator", flock: "erjadi/kaggle-ple", machine: "DESKTOP-2R3PAUG", status: "online"},
        {id: "worker:a", kind: "worker", lane: "ui/verify-feed", area: "ui", current_action: "Checking live workstream actions", commit_sha: "abcdef1234567",
          recent_steps: ["Tool: inspect public graph", "Edit: flatten activity feed", "Test: reject unsafe metadata", "Test: compact idle state", "Commit: publish verified feed"],
          repo_scope: "ple-status", status: engineeringIdle ? "completed" : "running", heartbeat_age_sec: telemetryRequests, runtime_sec: 60, depends_on: [], exit_code: engineeringIdle ? 0 : null},
        {id: "worker:b", kind: "worker", lane: "harness/verify-safety", area: "harness", current_action: "Checking public metadata safety",
          repo_scope: "ple-status", state: engineeringIdle ? "completed" : "running", depends_on: ["ui/verify-feed"], exit_code: engineeringIdle ? 0 : null},
        {id: "worker:old", kind: "worker", lane: "factory/verify-schema", area: "factory", current_action: "Delivered public schema",
          repo_scope: "solver-factory", state: "completed", heartbeat_age_sec: 100, exit_code: 0},
        {id: "worker:latest", kind: "worker", lane: "ui/verify-mobile", area: "ui", current_action: "Delivered mobile feed",
          repo_scope: "ple-status", state: "completed", heartbeat_age_sec: 10, exit_code: 0},
        {id: "worker:bench", kind: "worker", lane: "bench/run-sweep", area: "bench", current_action: "Running benchmark lanes",
          repo_scope: "candidate-f20", state: "running", exit_code: null},
        {id: "benchmark:sweep", kind: "benchmark", run_id: "open21-f20-bench1-aimd", status: "running", active_lanes: 14, effective_llm_limit: 6},
      ],
      edges: [{source: "worker:a", target: "worker:b", kind: "depends_on"}], collisions: [],
    },
    lanes: laneStates ? [
      {lane: "data-center-site-model", phase: "completed", stage: 5},
      {lane: "pre-application-capacity-response", phase: "held", stage: 5},
      {lane: "roof-deck-design", phase: "queued", stage: 0, completed_calls: 0, total_wall_sec: 0},
      {lane: "engineers-estimate-check", phase: "fix", stage: 5},
      {lane: "foundation-strategy", phase: "solve", stage: 5, score_ab: 0, repair_outcome: "repaired_verified"},
    ].map(lane => ({
      completed_calls: 2, total_wall_sec: 10, cumulative_input_tokens: 1000, cumulative_output_tokens: 500,
      ...lane,
    })) : ["data-center-site-model", "pre-application-capacity-response"].map((lane, i) => ({
      lane, mode: i ? "live-mcp" : "standalone", discipline: "Engineering", stage: i + 1,
      phase: i ? "s1:0.230769:0.230769:n" : scoreUpdated ? "s1:0.000000:0.500000:v" : "s1:0.000000:1.000000:v",
      completed_calls: 2, cumulative_input_tokens: missingTokens ? 0 : 1000, cumulative_output_tokens: missingTokens ? 0 : 500, compactions: 0,
      stage_wall_sec: 5, total_wall_sec: 10, worker_cpu_pct: 10, worker_ram_mib: 100,
    })),
    totals: {active_lanes: 2, completed_lanes: 0, completed_calls: 4, cumulative_input_tokens: missingTokens ? 0 : 2000,
      cumulative_output_tokens: missingTokens ? 0 : 1000, compactions: 0, host_cpu_pct: 20, host_ram_used_gib: 4},
  });
  socket.addEventListener("message", event => {
    const message = JSON.parse(event.data);
    if (pending.has(message.id)) {
      const {resolve, reject, timer} = pending.get(message.id);
      clearTimeout(timer);
      pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message)); else resolve(message.result);
    } else if (message.method === "Runtime.exceptionThrown") {
      failures.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    } else if (message.method === "Network.requestWillBeSent") {
      const {documentURL, request} = message.params;
      if (documentURL.startsWith("file:") && /^https?:/.test(request.url)) offlineRequests.push(request.url);
    } else if (message.method === "Fetch.requestPaused") {
      telemetryRequests++;
      const payload = fixture();
      if (omitCommandGraph) delete payload.command_graph;
      void send("Fetch.fulfillRequest", {
        requestId: message.params.requestId, responseCode: 200,
        responseHeaders: [{name: "Content-Type", value: "application/json"}, {name: "Access-Control-Allow-Origin", value: "*"}],
        body: Buffer.from(JSON.stringify(payload)).toString("base64"),
      }).catch(error => failures.push(error.message));
    }
  });
  const evaluate = async expression => {
    const result = await send("Runtime.evaluate", {expression, awaitPromise: true, returnByValue: true});
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  const until = async expression => {
    for (let i = 0; i < 100; i++) {
      if (await evaluate(`Boolean(${expression})`)) return;
      await delay(75);
    }
    throw new Error(`Not observed: ${expression}; ${failures.join("; ")}`);
  };
  const input = (selector, value) => evaluate(`(() => {
    const control = document.querySelector(${JSON.stringify(selector)});
    const type = control instanceof HTMLInputElement ? HTMLInputElement : HTMLSelectElement;
    Object.getOwnPropertyDescriptor(type.prototype, "value").set.call(control, ${JSON.stringify(value)});
    control.dispatchEvent(new Event(type === HTMLInputElement ? "input" : "change", {bubbles: true}));
  })()`);
  const path = name => new URL(name, site).href;
  await Promise.all(["Page", "Network", "Runtime"].map(domain => send(`${domain}.enable`)));
  await send("Fetch.enable", {patterns: [{urlPattern: "*telemetry*"}]});
  await mkdir(output, {recursive: true});
  async function visit(url, selector, width = 1440, height = 1000) {
    await send("Emulation.setDeviceMetricsOverride", {width, height, deviceScaleFactor: 1, mobile: false});
    const page = await send("Page.navigate", {url});
    assert(!page.errorText, page.errorText);
    await until(`!!document.querySelector(${JSON.stringify(selector)})`);
    await evaluate("document.fonts.ready.then(() => true)");
    assert(await evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth"), `Overflow: ${url} at ${width}`);
    assert.deepEqual(await evaluate("[...document.querySelectorAll('.mast nav a')].map(a => a.textContent.split('●')[0].trim())"), ["Progress", "Tasks", "Live"]);
    assert.match(await evaluate("document.querySelector('[data-bundle-provenance]').textContent"), /Factory Loop[\s\S]*Harness Bundle/);
  }
  async function screenshot(name) {
    const shot = await send("Page.captureScreenshot", {format: "png"});
    await writeFile(join(output, name), Buffer.from(shot.data, "base64"));
  }
  await visit(path(""), "#progress-heading");
  assert.equal(await evaluate("document.querySelectorAll('.progress-summary > article').length"), 4);
  assert.match(await evaluate("document.querySelector('[data-milestone-ledger]').textContent"), /H6[\s\S]*H8.4[\s\S]*H13[\s\S]*Canary F2.0[\s\S]*F2.0/);
  assert.match(await evaluate("document.querySelector('[data-milestone-ledger]').textContent"), /11.54%[\s\S]*61.54%[\s\S]*\+50.00 pp/);
  await until("document.querySelector('.nav-live-pill')?.textContent === '● 2 live'");
  await screenshot("progress.png");
  assert(await evaluate("document.documentElement.scrollHeight <= 1500"), "Progress exceeds 1.5 desktop screens");
  for (const [old, target] of [
    ["brief", "progress"], ["plan", "progress"], ["trends", "progress"], ["benchmarks/trends", "progress"],
    ["benchmarks", "tasks"], ["runs", "tasks"],
  ]) {
    await evaluate(`location.hash = ${JSON.stringify(`#${old}`)}`);
    await until(`location.hash === '#${target}' && !!document.querySelector('#${target}-heading')`);
  }
  assert.equal(await evaluate("document.querySelectorAll('[data-benchmark-row]').length"), 21);
  assert.equal(await evaluate("document.querySelectorAll('[data-benchmark-task-cost]').length"), 21);
  assert.equal(await evaluate("document.querySelectorAll('details').length"), 0);
  assert.match(await evaluate("document.querySelector('.historical-inventory').textContent"), /36.32%[\s\S]*35.04%/);
  await until("document.querySelector('[data-task=\"data-center-site-model\"]').textContent.includes('Live F2.0')");
  assert.match(await evaluate("document.querySelector('[data-task=\"data-center-site-model\"]').textContent"), /0.00%[\s\S]*100.0%/);
  assert.match(await evaluate("document.querySelector('[data-task=\"pre-application-capacity-response\"]').textContent"), /23.1%[\s\S]*23.1%/);
  assert.match(await evaluate("document.querySelector('[data-sealed-holdout-strip]').textContent"), /8 Sealed Holdouts/);
  assert.equal(await evaluate("document.querySelectorAll('[data-benchmark-row][data-ring=sealedHoldout]').length"), 0);
  assert.equal(await evaluate("document.querySelectorAll('[data-legend-state]').length"), 4);
  await screenshot("tasks.png");
  assert(await evaluate("document.querySelector('.historical-inventory').getBoundingClientRect().top <= 1500"), "Task matrix exceeds 1.5 desktop screens");
  for (const [cohort, count] of [["standalone", 13], ["live-mcp", 8], ["", 21]]) {
    await input(".benchmark-filters label:nth-child(3) select", cohort);
    await until(`document.querySelectorAll('[data-benchmark-row]').length === ${count}`);
  }
  await input("input[type=search]", "roof-deck");
  await until("document.querySelectorAll('[data-benchmark-row]').length === 1");
  await visit(path("#live"), "#live-heading");
  await until("document.querySelectorAll('[data-live-lane]').length === 2");
  await until("!!document.querySelector('[data-command-node=\"worker:a\"]')");
  assert.match(await evaluate("document.querySelector('#command-graph-title').textContent"), /^Active Workstreams$/);
  assert.match(await evaluate("document.querySelector('[data-command-health]').textContent"), /(?:strategy\/main|Standing crew)[\s\S]*erjadi\/kaggle-ple[\s\S]*1 repo collision/);
  assert.equal(await evaluate("document.querySelectorAll('[data-command-graph]').length"), 1);
  assert.equal(await evaluate("document.querySelector('[data-command-filter=active]').getAttribute('aria-pressed')"), "true");
  assert.equal(await evaluate("document.querySelectorAll('[data-command-node]').length"), 2);
  assert.equal(await evaluate("document.querySelectorAll('[data-command-node=\"worker:old\"]').length"), 0);
  assert.equal(await evaluate("document.querySelectorAll('[data-command-edge], .command-node, .command-graph-canvas').length"), 0);
  assert.match(await evaluate("document.querySelector('[data-command-node=\"worker:a\"]').textContent"), /ui\/verify-feed[\s\S]*Checking live workstream actions[\s\S]*abcdef1[\s\S]*● Running/);
  assert.equal(await evaluate("document.querySelector('[data-command-log=\"worker:a\"]').open"), false);
  await evaluate("document.querySelector('[data-command-log=\"worker:a\"] summary').click()");
  assert.equal(await evaluate("document.querySelector('[data-command-log=\"worker:a\"]').open"), true);
  assert.equal(await evaluate("document.querySelectorAll('[data-command-log=\"worker:a\"] li').length"), 5);
  assert.match(await evaluate("document.querySelector('[data-command-log=\"worker:a\"]').textContent"), /Tool: inspect public graph[\s\S]*Commit: publish verified feed/);
  await evaluate("document.querySelector('[data-command-filter=all]').click()");
  await until("!!document.querySelector('[data-command-node=\"worker:old\"]')");
  assert.match(await evaluate("document.querySelector('[data-command-node=\"worker:old\"]').textContent"), /Delivered public schema[\s\S]*✓ Done/);
  await evaluate("document.querySelector('[data-command-filter=active]').click()");
  assert.equal(await evaluate("document.querySelectorAll('.live-lanes-table thead th').length"), 6);
  assert.match(await evaluate("document.querySelector('[data-live-score]').textContent"), /0.0% → 100.0% \(\+100.0 pp\)/);
  assert.match(await evaluate("document.querySelector('[data-live-scored-mean]').textContent"), /61.5%[\s\S]*2\/21 done/);
  assert.match(await evaluate("document.querySelector('[data-live-task-cost]').textContent"), /\$0.02/);
  assert.deepEqual(await evaluate("[...document.querySelectorAll('[data-live-lane] .stage-pill')].map(pill => [pill.className, pill.textContent])"),
    [["stage-pill stage-pill-finished", "✓ Finished"], ["stage-pill stage-pill-finished", "✓ Finished"]]);
  assert.match(await evaluate("document.querySelector('[data-live-sweep-cost]').textContent"), /\$0.04/);
  assert.match(await evaluate("document.querySelector('[data-live-host-bar]').textContent"), /CPU 20.0%[\s\S]*RAM 4.0 GiB/);
  await evaluate("document.querySelector('[data-live-view-toggle=full]').click()");
  await until("document.querySelectorAll('.live-lanes-table thead th').length === 8");
  assert.match(await evaluate("document.querySelector('[data-live-lane=\"pre-application-capacity-response\"] [data-live-score]').textContent"), /23.1% \(reused A\)/);
  await evaluate("document.querySelector('[data-live-view-toggle=compact]').click()");
  await screenshot("live.png");
  const pollCount = telemetryRequests;
  const heartbeat = await evaluate("document.querySelector('[data-command-node=\"worker:a\"]').textContent");
  scoreUpdated = true;
  await delay(5400);
  assert(telemetryRequests > pollCount, "Live telemetry did not refresh after five seconds");
  assert.notEqual(await evaluate("document.querySelector('[data-command-node=\"worker:a\"]').textContent"), heartbeat, "Command graph did not refresh with telemetry");
  await until("document.querySelector('[data-live-score]').textContent.includes('50.0%')");
  assert.match(await evaluate("document.querySelector('[data-live-scored-mean]').textContent"), /36.5%/);
  missingTokens = true;
  await until("[...document.querySelectorAll('[data-live-task-cost]')].every(cell => cell.textContent.includes('Est. Cost ~—'))");
  assert.doesNotMatch(await evaluate("document.querySelector('[data-live-sweep-cost]').textContent"), /\$0.00/);
  assert.match(await evaluate("document.querySelector('[data-live-sweep-cost]').textContent"), /—/);
  laneStates = true;
  await until("document.querySelectorAll('[data-live-lane]').length === 5");
  for (const [lane, pillClass, label] of [
    ["data-center-site-model", "stage-pill-finished", "✓ Finished"],
    ["pre-application-capacity-response", "stage-pill-held", "Held"],
    ["roof-deck-design", "stage-pill-queued", "Queued"],
    ["engineers-estimate-check", "stage-pill-5", "5 Arbitrated Fix [A+B]"],
    ["foundation-strategy", "stage-pill-finished", "✓ Finished"],
  ]) {
    const selector = `[data-live-lane="${lane}"] .stage-pill`;
    assert.deepEqual(await evaluate(`(() => {const pill = document.querySelector(${JSON.stringify(selector)}); return [pill.className, pill.textContent];})()`),
      [`stage-pill ${pillClass}`, label]);
  }
  assert.match(await evaluate("document.querySelector('[data-live-lane=\"engineers-estimate-check\"] [data-live-score]').textContent"), /In progress/);
  await screenshot("live-lane-states.png");
  missingTokens = false;
  laneStates = false;
  engineeringIdle = true;
  await until("!!document.querySelector('[data-command-idle]')");
  assert.equal(await evaluate("document.querySelectorAll('[data-command-node]').length"), 0);
  assert.match(await evaluate("document.querySelector('[data-command-idle]').textContent"), /All engineering workstreams idle · 4 recent deliveries[\s\S]*Show recent doers/);
  assert.match(await evaluate("document.querySelector('[data-command-filter=all]').textContent"), /Recent Doers \(4\)/);
  assert(await evaluate("document.querySelector('[data-command-idle]').getBoundingClientRect().height < 110"), "Idle feed is not compact");
  await evaluate("document.querySelector('[data-command-idle] button').click()");
  await until("document.querySelectorAll('[data-command-node]').length === 4");
  await evaluate("document.querySelector('[data-command-filter=active]').click()");
  await until("!!document.querySelector('[data-command-idle]')");
  await screenshot("live-idle.png");
  engineeringIdle = false;
  if (await evaluate("!!document.querySelector('meta[name=ple-local-feed]')")) {
    omitCommandGraph = true;
    await until("!document.querySelector('[data-command-node=\"worker:a\"]') && !!document.querySelector('[data-command-graph]').dataset.commandUpdated");
    const updated = await evaluate("document.querySelector('[data-command-graph]').dataset.commandUpdated");
    await delay(5400);
    assert.notEqual(await evaluate("document.querySelector('[data-command-graph]').dataset.commandUpdated"), updated, "Same-origin graph fallback did not refresh after five seconds");
    omitCommandGraph = false;
  }
  await visit(path("tasks.html"), "#tasks-heading");
  await until("document.querySelector('.nav-live-pill')?.textContent === '● 2 live'");
  const offline = pathToFileURL(resolve(offlinePath)).href;
  for (const page of ["progress", "tasks", "live"]) {
    await visit(`${offline}#${page}`, `#${page}-heading`, 410, 900);
    if (page === "live") {
      assert(await evaluate("!!document.querySelector('[data-command-graph]')"));
      assert(await evaluate("!!document.querySelector('[data-command-idle], .workstream-table')"), "Embedded workstream feed did not render offline");
      await evaluate("document.querySelector('[data-command-filter=all]').click()");
      assert(await evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth"), "Recent workstreams overflow mobile viewport");
    }
    await screenshot(`${page}-mobile.png`);
  }
  await visit(new URL("tasks.html", offline).href, "#tasks-heading", 410, 900);
  assert.deepEqual(offlineRequests, [], "Offline edition requested network resources");
  assert.deepEqual(failures, [], "Browser runtime exceptions");
  console.log(`Verified 3 tabs, legacy redirects, bundle provenance, costs, sealed holdouts, 5-second telemetry, desktop density and offline/mobile; screenshots: ${output}`);
} finally {
  socket?.close();
  chrome.kill();
  await delay(500);
  await rm(profile, {recursive: true, force: true, maxRetries: 5, retryDelay: 200});
}
