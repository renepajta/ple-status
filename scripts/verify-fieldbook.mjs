import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {existsSync} from "node:fs";
import {mkdir, mkdtemp, readFile, rm, writeFile} from "node:fs/promises";
import {join, resolve} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import {pathToFileURL} from "node:url";
import {computeOpen21Benchmarks, formatBenchmarkScore, formatRepairDelta, formatUsdCost} from "../site/projection.mjs";
import {validateActivity} from "../site/schema.mjs";
import {benchmarkRelease, benchmarkTakeaways, completedBenchmarkRuns} from "../site/benchmarks.mjs";

const [site, offlinePath, output = ".receipts/fieldbook-screenshots"] = process.argv.slice(2);
assert(site && offlinePath, "Usage: node verify_fieldbook.mjs URL OFFLINE_INDEX [SCREENSHOTS]");
const base = await (await fetch(new URL("fieldbook.json", site))).json();
const open = [...base.rings.anchor, ...base.rings.openWave];
await mkdir(output, {recursive: true});
const profile = await mkdtemp(join(resolve(output), ".chromium-"));
const chrome = spawn(process.env.CHROME_BIN || "chromium", [
  "--headless=new", "--no-sandbox", "--disable-gpu", "--no-first-run",
  "--disable-background-networking", "--disable-extensions",
  `--user-data-dir=${profile}`, "--remote-debugging-port=0", "about:blank",
], {stdio: "ignore"});
let launchError;
chrome.on("error", error => {launchError = error;});
let socket;
let closeBrowser;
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
  let count = 0;
  let running = false;
  let missingTokens = false;
  let grading = false;
  let actualTelemetry = null;
  let relayCycle = null;
  let telemetryRequests = 0;
  let visits = 0;
  const pending = new Map();
  const failures = [];
  const offlineRequests = [];
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq;
    const timer = setTimeout(() => {pending.delete(id); reject(new Error(`${method} timed out`));}, 12000);
    pending.set(id, {resolve, reject, timer});
    socket.send(JSON.stringify({id, method, params}));
  });
  closeBrowser = () => send("Browser.close");
  const run = index => ({
    id: `activity-${index.toString(16).padStart(16, "0")}`, benchmarkRunId: `open21-f2${index}-benchmark${index}`,
    kind: "open", wave: null, at: `2026-12-${15 + index}T20:00:00Z`, state: "completed",
    wallSeconds: 15077, workerWallSeconds: 2100,
    factoryLoop: "Open21-AB-v2",
    harnessBundle: {label: `FreeHand F2.${index}`, commit: "abcdef0", image: "serve:example", packs: []},
    modelConfig: {model: "Pinned model", solveEffort: "high", fixEffort: "medium"},
    trials: open.map(task => ({
      arm: "candidate", slot: 1, task, release: null, state: "completed", at: `2026-12-${15 + index}T20:00:00Z`,
      seconds: 100, dispatches: 7, tools: 12, checks: null, score: index === 1 ? 0.75 : 0.8, kb: null, toolkit: "observed",
    })),
    abBenchmarks: open.map(task => ({
      arm: "candidate", slot: 1, task, state: "completed", snapshotAScore: 0.5,
      finalABScore: index === 1 ? 0.75 : 0.8, repairDelta: index === 1 ? 0.25 : 0.3,
      compactions: 0, compactionViolation: false, zeroCompactionBadge: "verified_zero_compactions",
      repairOutcome: "repaired_verified", stageTelemetry: null, inputTokens: 1000, outputTokens: 500,
      cachedInputTokens: 800, wallSeconds: 100, calls: 7,
      blindInterview: {confidence: 0.12, hardestJudgment: "Choose the governing source.",
        conflicts: ["The earlier memo conflicts with the addendum."], weakPoints: ["Verify cached formulas."]},
    })),
  });
  const feed = () => ({
    ...base,
    activity: Array.from({length: count}, (_, i) => run(i + 1)),
    benchmarkObservations: count ? {
      schema: "PLE_BENCHMARK_TAKEAWAYS_V2", runs: Object.fromEntries(Array.from({length: count}, (_, i) => {
        const id = run(i + 1).benchmarkRunId;
        return [id, {run_id: id, recipe: "Full Open-21",
          takeaways: Array.from({length: 4}, () => ({
            tag: "Architecture", title: `Completed sweep finding ${i + 1}`, summary: "All open lanes finished.",
          }))}];
      })),
    } : null,
  });
  const fixture = () => ({
    schema_version: 1, vm_size: "Standard_D48s_v5", vcpus: 48, ram_gib: 189,
    status: running ? "running" : "idle", cycle: relayCycle ?? (missingTokens ? "open21-unknown-usage" : "open21-f21-browser"),
    captured_at_utc: new Date().toISOString(), ...(!relayCycle && {
      factory_loop: "Open21-AB-v2",
      harness_bundle: {name: "FreeHand F2.1", commit: "abcdef0", image: "serve:example"},
    }),
    model_name: "Pinned model", solve_effort: "high", fix_effort: "medium",
    started_at_utc: new Date(Date.now() - 15540000).toISOString(),
    sweep_elapsed_sec: 15540, slot_429_signals: 390,
    lanes: running ? [
      {lane: "data-center-site-model", phase: "completed", score_a: 0, score_ab: 1, repair_outcome: "repaired_verified",
        finished_at_utc: new Date(Date.now() - 360000).toISOString(),
        stages_activated: {s1: true, s2: true, s3: true, s5: true, grade: true},
        stage_durations_sec: {s1: 2460, s2: null, s3: 2220, s5: 1260, grade: 60},
        stage_states: {s1: "completed", s2: "completed", s3: "completed", s5: "modified", grade: "completed"}, s2_findings_count: 1},
      {lane: "pre-application-capacity-response", phase: "held"},
      {lane: "roof-deck-design", phase: "queued", completed_calls: 0, turns: 0, total_wall_sec: 0},
      {lane: "foundation-strategy", phase: grading ? "grading" : "fix", queue_sec: 65},
    ].map(lane => ({
      stage: 5, completed_calls: 99, turns: 7, http_429s: 99, total_wall_sec: 1094, stage_wall_sec: 60,
      cumulative_input_tokens: missingTokens ? 0 : 1000, cumulative_output_tokens: missingTokens ? 0 : 500,
      started_at_utc: new Date(Date.now() - 15540000).toISOString(),
      compactions: 0, ...lane,
    })) : [],
    totals: {active_lanes: running ? 1 : 0, completed_lanes: running ? 1 : 0, completed_calls: running ? 21 : 0,
      cumulative_input_tokens: missingTokens ? 0 : 3000, cumulative_output_tokens: missingTokens ? 0 : 1500, compactions: 0},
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
      const telemetry = message.params.request.url.includes("telemetry");
      if (telemetry) telemetryRequests++;
      void send("Fetch.fulfillRequest", {
        requestId: message.params.requestId, responseCode: 200,
        responseHeaders: [{name: "Content-Type", value: "application/json"}, {name: "Access-Control-Allow-Origin", value: "*"}],
        body: Buffer.from(JSON.stringify(telemetry ? actualTelemetry ?? fixture() : feed())).toString("base64"),
      }).catch(error => failures.push(error.message));
    }
  });
  const evaluate = async expression => {
    const result = await send("Runtime.evaluate", {expression, awaitPromise: true, returnByValue: true});
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  const until = async expression => {
    for (let i = 0; i < 120; i++) {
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
  await Promise.all(["Page", "Network", "Runtime"].map(domain => send(`${domain}.enable`)));
  await send("Fetch.enable", {patterns: [{urlPattern: "*telemetry*"}, {urlPattern: "*fieldbook.json"}]});
  await mkdir(output, {recursive: true});
  const pure = async () => {
    assert.deepEqual(await evaluate("[...document.querySelectorAll('.mast nav a')].map(a => a.firstChild.textContent.trim())"), ["Benchmarks", "Live"]);
    assert.equal(await evaluate("document.querySelectorAll('svg, .mast svg, .badge svg, .tag svg, .stage-pill svg').length"), 0);
    assert.match(await evaluate("getComputedStyle(document.body).fontFamily"), /Figtree/i);
    assert.equal(await evaluate("getComputedStyle(document.documentElement).getPropertyValue('--folio').trim()"), "#fbf9f5");
    assert(!await evaluate("/[✓✔✕✖●⏳]|[\\u{1F300}-\\u{1FAFF}]/u.test(document.body.innerText)"));
    assert(!await evaluate("/Active Workstreams|Command Graph|Standing Crew|Historical Pre-F2|Canary F2.0/.test(document.body.innerText)"));
    assert(await evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth"),
      `Page overflow: ${JSON.stringify(await evaluate(
        "[...document.querySelectorAll('.paper, .takeaway-list')].filter(e => e.getBoundingClientRect().right > innerWidth).slice(0, 5).map(e => ({class: e.className, width: e.getBoundingClientRect().width, text: e.textContent.slice(0, 100)}))",
      ))}`);
  };
  const visit = async (hash, selector, width = 1440) => {
    await send("Emulation.setDeviceMetricsOverride", {width, height: 1000, deviceScaleFactor: 1, mobile: false});
    const url = new URL(hash, site);
    url.searchParams.set("verification", String(++visits));
    await send("Page.navigate", {url: url.href});
    await until(`!!document.querySelector(${JSON.stringify(selector)})`);
    await evaluate("document.fonts.ready.then(() => true)");
    await pure();
  };
  const screenshot = async name => {
    const shot = await send("Page.captureScreenshot", {format: "png"});
    await writeFile(join(output, name), Buffer.from(shot.data, "base64"));
  };
  await visit("", "[data-benchmark-empty]");
  assert.equal(await evaluate("document.querySelectorAll('[data-benchmark-row]').length"), 21);
  assert.equal(await evaluate("document.querySelectorAll('[data-benchmark-row] td:nth-child(5)').length"), 21);
  for (const old of ["progress", "tasks", "brief", "plan", "runs", "trends", "benchmarks/trends"]) {
    await evaluate(`location.hash = '#${old}'`);
    await until("location.hash === '#benchmarks' && !!document.querySelector('[data-benchmark-empty]')");
  }
  await screenshot("benchmarks-empty.png");
  await visit("#live", "[data-live-standby]");
  assert.match(await evaluate("document.querySelector('[data-live-standby]').textContent"), /No active Open-21 sweep running.*48 vCPU \/ 189 GiB ready/);
  assert.equal(await evaluate("document.querySelectorAll('[data-live-lane]').length"), 0);
  await screenshot("live-standby.png");
  running = true;
  await visit("#live", "[data-live-lane]");
  await until("document.querySelector('.nav-live-pill')?.textContent === '1 active'");
  assert.equal(await evaluate("document.querySelectorAll('.live-totals-strip > div').length"), 7);
  assert.equal(await evaluate("document.querySelectorAll('.live-lanes-table thead th').length"), 6);
  assert.deepEqual(await evaluate("[...document.querySelectorAll('.stage-pill')].map(p => p.textContent)"), ["5 Cold-Eyes Review", "Finished", "Held", "Queued"]);
  assert.match(await evaluate("document.querySelector('[data-live-lane=data-center-site-model] [data-live-score]').textContent"), /0.0% → 100.0% \(\+100.0 pp\)/);
  assert.match(await evaluate("document.querySelector('[data-sweep-clock]').textContent"), /Sweep Clock4h 19m.*Started/);
  assert.match(await evaluate("document.querySelector('[data-live-mean]').textContent"), /100.0% · 1\/21 scored/);
  assert.match(await evaluate("document.querySelector('[data-pool-429s]').textContent"), /390/);
  assert.match(await evaluate("document.querySelector('[data-live-lane=data-center-site-model] [data-stage-trail]').textContent"), /S1 41m 0s.*S2\(1\).*S3 37m 0s.*S5 21m 0s · modified.*Gr 1m 0s/);
  assert.match(await evaluate("document.querySelector('[data-live-lane=data-center-site-model] [data-live-clock]').textContent"), /Finished 6m ago/);
  await evaluate("document.querySelector('[data-stage-filter=s3]').click()");
  await until("document.querySelectorAll('[data-live-lane]').length === 1");
  assert.equal(await evaluate("document.querySelector('[data-live-lane]').dataset.liveLane"), "data-center-site-model");
  await evaluate("document.querySelector('[data-stage-filter=s3]').click()");
  await until("document.querySelectorAll('[data-live-lane]').length === 4");
  await evaluate("document.querySelector('[data-live-order=launch]').click()");
  await until("document.querySelector('[data-live-lane]').dataset.liveLane === 'data-center-site-model'");
  await evaluate("document.querySelector('[data-live-order=runtime]').click()");
  await until("document.querySelector('[data-live-order=runtime]').getAttribute('aria-pressed') === 'true'");
  await evaluate("document.querySelector('[data-live-order=latest]').click()");
  await until("document.querySelector('[data-live-lane]').dataset.liveLane === 'foundation-strategy'");
  grading = true;
  await until("!!document.querySelector('.stage-pill-grading')");
  assert.match(await evaluate("document.querySelector('[data-stage-filter=grade]').textContent"), /Grading \(1\)/);
  grading = false;
  assert.equal(await evaluate("document.querySelector('[data-live-lane=data-center-site-model] [data-live-turns]').firstChild.textContent"), "7");
  assert.equal(await evaluate("(document.querySelector('[data-live-runner]').innerText.match(/Compactions/g) || []).length"), 1);
  await evaluate("document.querySelector('[data-live-view-toggle=full]').click()");
  await until("document.querySelectorAll('.live-lanes-table thead th').length === 9");
  assert.match(await evaluate("document.querySelector('.live-lanes-table').textContent"), /HTTP 429s: 99/);
  await screenshot("live-running.png");
  const polls = telemetryRequests;
  missingTokens = true;
  await until("document.querySelector('[data-live-sweep-cost]').textContent === '—'");
  assert(telemetryRequests > polls, "Telemetry did not poll");
  assert.equal(await evaluate("document.querySelector('[data-live-task-cost]').textContent"), "—");
  for (const [cycle, label, commit, loop] of [
    ["F22 (83386d9) · Open21-AB-v2 (10-Lane LPT)", "Pure 3-Phase FreeHand F2.2", "83386d9", "Open21-AB-v2 · Dual-Snapshot A→A+B · 10-Lane LPT"],
    ["F23 (abc1234) · All29-AB-v2 (14-Lane LPT)", "FreeHand Candidate F23", "abc1234", "All29-AB-v2 · Dual-Snapshot A→A+B · 14-Lane LPT"],
  ]) {
    relayCycle = cycle;
    await until(`document.querySelector('[data-harness-bundle]')?.textContent.includes(${JSON.stringify(commit)})`);
    assert.equal(await evaluate("document.querySelector('[data-factory-loop]').textContent"), loop);
    assert.equal(await evaluate("document.querySelector('[data-harness-bundle]').textContent"), `${label} · ${commit} · Image not recorded`);
    assert(!await evaluate("/1968399|FreeHand-5Stage F2\\.0|481fd8f9dde4213c/.test(document.querySelector('[data-bundle-provenance]').textContent)"));
  }
  relayCycle = null;
  running = false;
  await until("!!document.querySelector('[data-live-standby]')");
  count = 1;
  validateActivity(feed().activity, base.rings);
  await visit("#benchmarks", ".benchmark-selector");
  await until("document.querySelector('.benchmark-selector').textContent.includes('Benchmark #1 · F2.1')");
  assert.equal(await evaluate("document.querySelectorAll('[data-benchmark-row]').length"), 21);
  assert.match(await evaluate("document.querySelector('[data-benchmark-observations]').textContent"), /Completed sweep finding/);
  assert.equal(await evaluate("document.querySelectorAll('.progress-summary > article').length"), 6);
  assert.match(await evaluate("document.querySelector('[data-benchmark-distribution]').textContent"), /SD \[A\+B\] 0.00 pp/);
  assert.match(await evaluate("document.querySelector('[data-benchmark-distribution]').textContent"), /Median \[A\+B\] 75.00% · IQR 75.00%–75.00%/);
  assert.match(await evaluate("document.querySelector('[data-stage2-estimate]').textContent"), /50.00% → 75.00%/);
  assert.match(await evaluate("document.querySelector('[data-benchmark-runtime]').textContent"), /4h 11m.*251.3m elapsed.*Summed Worker Time 35m 0s/);
  assert.equal(await evaluate("document.querySelector('[data-benchmark-cache-hit]').textContent"), "Prompt-Cache Hit 80.0%");
  assert.match(await evaluate("document.querySelector('[data-benchmark-cohorts]').textContent"), /File Room \(13\).*MCP Room \(8\).*Applied Repairs.*21 tasks/);
  assert.match(await evaluate("document.querySelector('[data-benchmark-task-cost]').textContent"), /Cache 80.0%/);
  assert.equal(await evaluate("document.querySelector('[data-benchmark-task-clock]').textContent"), "1m 40s");
  assert.match(await evaluate("document.querySelector('[data-benchmark-progression]').textContent"), /SD \[A\+B\] 0.00 pp · 4h 11m/);
  for (const [index, expected] of [[1, 7], [2, 6], [3, 5], [4, 3]]) {
    await evaluate(`document.querySelector('[data-benchmark-disciplines] button:nth-child(${index})').click()`);
    await until(`document.querySelectorAll('[data-benchmark-row]').length === ${expected}`);
    assert.equal(await evaluate(`document.querySelector('[data-benchmark-disciplines] button:nth-child(${index})').getAttribute('aria-pressed')`), "true");
    await evaluate(`document.querySelector('[data-benchmark-disciplines] button:nth-child(${index})').click()`);
    await until("document.querySelectorAll('[data-benchmark-row]').length === 21");
  }
  count = 2;
  await visit("#benchmarks", ".benchmark-selector");
  await until("document.querySelectorAll('.benchmark-selector option').length === 2");
  await input(".benchmark-selector select", run(1).id);
  await until("document.querySelector('.progress-summary').textContent.includes('75.00%')");
  assert.match(await evaluate("document.querySelector('[data-benchmark-observations]').textContent"), /Completed sweep finding 1/);
  await evaluate("document.querySelector('.task-interview-toggle').click()");
  await until("document.querySelector('.task-interview-toggle').getAttribute('aria-expanded') === 'true'");
  assert.match(await evaluate("document.querySelector('.task-interview-drawer:not([hidden])').textContent"),
    /Self-Confidence.*12%.*Hardest Engineering Judgment.*Top Risks/);
  await evaluate("document.querySelector('[data-benchmark-row]').click()");
  await until("document.querySelector('.task-interview-toggle').getAttribute('aria-expanded') === 'false'");
  await input(".benchmark-selector select", run(2).id);
  await until("document.querySelector('.progress-summary').textContent.includes('80.00%')");
  assert.match(await evaluate("document.querySelector('[data-benchmark-observations]').textContent"), /Completed sweep finding 2/);
  assert(!await evaluate("/[{}]|\\|\\s*\\|/.test(document.body.innerText)"));
  await evaluate("document.querySelector('.benchmark-selector button').click()");
  assert.match(await evaluate("document.querySelector('.progress-summary').textContent"), /Previous benchmark: \+5.00 pp/);
  for (const [cohort, expected] of [["standalone", 13], ["live-mcp", 8], ["", 21]]) {
    await input(".benchmark-filters label:nth-child(2) select", cohort);
    await until(`document.querySelectorAll('[data-benchmark-row]').length === ${expected}`);
  }
  await input("input[type=search]", "roof-deck");
  await until("document.querySelectorAll('[data-benchmark-row]').length === 1");
  await input("input[type=search]", "");
  await pure();
  await screenshot("benchmarks-completed.png");
  for (const hash of ["#benchmarks", "#live"]) await visit(hash, hash === "#live" ? "[data-live-standby]" : ".benchmark-selector", 390);
  await screenshot("mobile.png");
  await send("Fetch.disable");
  if (new URL(site).protocol === "http:") {
    const endpoint = await evaluate("document.querySelector('meta[name=ple-telemetry-url]').content");
    const response = await fetch(endpoint);
    assert(response.ok, "Actual telemetry unavailable");
    actualTelemetry = await response.json();
    // The relay allows Pages' origin, not a local preview's origin.
    await send("Fetch.enable", {patterns: [{urlPattern: "*telemetry*"}]});
  }
  for (const width of [1440, 390]) {
    await visit("#live", "[data-live-runner]", width);
    await until("document.querySelectorAll('[data-live-lane]').length === 21");
    assert.match(await evaluate("document.querySelector('[data-sweep-clock]').textContent"), /Sweep Clock\d+h \d+m.*Started \d\d:\d\d UTC/);
    assert.match(await evaluate("document.querySelector('[data-live-mean]').textContent"), /\d+\.\d+% · \d+\/21 scored/);
    assert(!await evaluate("document.querySelector('[data-pool-429s]').textContent.includes('Not recorded')"));
    assert.equal(await evaluate("[...document.querySelectorAll('[data-stage-filter] strong')].reduce((sum, e) => sum + Number(e.textContent.replace(/[()]/g, '')), 0)"), 21);
    assert(await evaluate("document.querySelectorAll('[data-stage-trail] [data-trail-stage]').length > 21"));
    assert(!await evaluate("/Stage 0s|t2:|~2:/.test(document.querySelector('[data-live-runner]').innerText)"));
    assert(await evaluate(`(() => {
      const finished = [...document.querySelectorAll('[data-live-lane]')].filter(row => row.querySelector('.stage-pill-finished'));
      const times = finished.map(row => Date.parse(row.querySelector('[data-live-clock] time')?.dateTime));
      return times.length > 0 && times.every((time, index) => Number.isFinite(time) && (!index || times[index - 1] >= time));
    })()`));
    await screenshot(`live-actual-${width}.png`);
  }
  await send("Fetch.disable");
  const actualRuns = completedBenchmarkRuns(base);
  const actualRun = actualRuns.at(-1);
  if (actualRun) {
    const actual = computeOpen21Benchmarks({...base, activity: [actualRun]});
    for (const width of [1440, 390]) {
      await visit("#benchmarks", ".benchmark-selector", width);
      assert.equal(await evaluate("document.querySelector('.benchmark-selector select').selectedOptions[0].textContent"),
        `Benchmark #${actualRuns.length} · ${benchmarkRelease(actualRun)}`);
      assert.match(await evaluate("document.querySelector('.progress-summary').textContent"),
        new RegExp(formatBenchmarkScore(actual.summary.afterRepairMean, 2).replace(".", "\\.")));
      if (actual.summary.comparableCount < actual.summary.scoredCount) {
        assert.match(await evaluate("document.querySelector('.progress-summary article').textContent"),
          new RegExp(`Draft \\[A\\].*${actual.summary.comparableCount} comparable tasks.*Paired lift`));
      }
      const visible = await evaluate("[...document.querySelectorAll('[data-benchmark-row]')].map(row => ({task: row.dataset.task, cells: [...row.querySelectorAll('td')].map(cell => cell.textContent)}))");
      assert.equal(visible.length, 21);
      for (const row of actual.rows) {
        const cells = visible.find(item => item.task === row.id)?.cells;
        const entry = actualRun.abBenchmarks.find(entry => entry.arm === "candidate" && entry.task === row.id);
        const trial = actualRun.trials.find(trial => trial.arm === "candidate" && trial.task === row.id);
        assert(cells, `Missing open task ${row.id}`);
        assert.equal(cells[0], formatBenchmarkScore(row.snapshotAScore));
        assert.equal(cells[1], formatBenchmarkScore(row.finalABScore));
        assert.equal(cells[2], formatRepairDelta(row.repairDelta));
        assert.equal(cells[5], String(entry.calls ?? trial?.dispatches ?? "—"));
        const mins = Math.floor(row.wallSeconds / 60);
        const clock = mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m`
          : mins ? `${mins}m ${Math.round(row.wallSeconds % 60)}s` : `${Math.round(row.wallSeconds)}s`;
        assert.equal(cells[6], row.wallSeconds === null ? "Not recorded" : clock);
        const cache = row.cachedInputTokens === null ? "" : `Cache ${row.inputTokens
          ? `${(row.cachedInputTokens / row.inputTokens * 100).toFixed(1)}%` : "Not recorded"}`;
        assert.equal(cells[7], formatUsdCost(row.estCostUsd) + cache);
      }
      assert.equal(await evaluate("document.querySelectorAll('.takeaway-list > li').length"),
        benchmarkTakeaways(base, actualRun.benchmarkRunId).length);
      await screenshot(`benchmarks-actual-${width}.png`);
    }
  }
  await send("Page.navigate", {url: pathToFileURL(resolve(offlinePath)).href});
  await until("!!document.querySelector('#benchmarks-heading')");
  await pure();
  assert.deepEqual(offlineRequests, []);
  assert.deepEqual(failures, []);
  console.log("Verified two pure tabs, redirects, empty/full21 benchmarks, selector/compare, live/standby, actual published scores/turns/costs/observations, mobile and offline.");
} finally {
  if (socket?.readyState === WebSocket.OPEN) await closeBrowser();
  socket?.close();
  const exited = new Promise(resolve => chrome.once("exit", resolve));
  if (chrome.exitCode === null) {chrome.kill("SIGTERM"); await exited;}
  await rm(profile, {recursive: true, force: true, maxRetries: 10, retryDelay: 200});
}
