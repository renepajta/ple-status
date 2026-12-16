import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {createServer} from "node:http";
import {mkdir, mkdtemp, readFile, rm} from "node:fs/promises";
import {join} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import {fileURLToPath} from "node:url";

const root = new URL("../", import.meta.url);
const book = JSON.parse(await readFile(new URL("dist/fieldbook.json", root), "utf8"));
const server = createServer(async (request, response) => {
  const path = new URL(request.url, "http://localhost").pathname;
  if (!/^\/(?:index\.html|fieldbook\.json|assets\/[\w.-]+)$/.test(path) && path !== "/") {
    response.writeHead(404).end();
    return;
  }
  try {
    const body = await readFile(new URL(`dist/${path === "/" ? "index.html" : path.slice(1)}`, root));
    response.setHeader("Content-Type", path.endsWith(".js") ? "text/javascript" : path.endsWith(".css") ? "text/css" :
      path.endsWith(".json") ? "application/json" : "text/html");
    response.end(body);
  } catch (error) {
    response.writeHead(error.code === "ENOENT" ? 404 : 500).end(String(error.code));
  }
});
await new Promise(resolve => server.listen(0, "localhost", resolve));
const url = `http://localhost:${server.address().port}/#benchmarks`;
await mkdir(new URL("../.receipts/", import.meta.url), {recursive: true});
const profile = await mkdtemp(fileURLToPath(new URL("../.receipts/interview-browser-", import.meta.url)));
const chrome = spawn(process.env.CHROME_BIN || "chromium", [
  "--headless=new", "--no-sandbox", "--disable-gpu", "--no-first-run",
  "--disable-background-networking", "--disable-extensions",
  `--user-data-dir=${profile}`, "--remote-debugging-port=0", "about:blank",
], {stdio: "ignore"});
let socket;
let send;
let launchError;
chrome.on("error", error => {launchError = error;});
const exited = new Promise(resolve => chrome.once("exit", resolve));
try {
  let port;
  for (let i = 0; i < 100 && !port && !launchError; i++) {
    try { [port] = (await readFile(join(profile, "DevToolsActivePort"), "utf8")).split("\n"); }
    catch (error) { if (error.code !== "ENOENT") throw error; await delay(100); }
  }
  if (launchError) throw launchError;
  assert(port, "Chromium did not become ready");
  const targets = await (await fetch(`http://localhost:${port}/json/list`)).json();
  socket = new WebSocket(targets.find(target => target.type === "page").webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, {once: true});
    socket.addEventListener("error", reject, {once: true});
  });
  let seq = 0;
  const pending = new Map(), exceptions = [];
  send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq;
    const timer = setTimeout(() => {pending.delete(id); reject(new Error(`${method} timed out`));}, 15000);
    pending.set(id, {resolve, reject, timer});
    socket.send(JSON.stringify({id, method, params}));
  });
  socket.addEventListener("message", event => {
    const message = JSON.parse(event.data), call = pending.get(message.id);
    if (call) {
      clearTimeout(call.timer); pending.delete(message.id);
      if (message.error) call.reject(new Error(message.error.message)); else call.resolve(message.result);
    } else if (message.method === "Runtime.exceptionThrown") {
      exceptions.push(message.params.exceptionDetails.text);
    } else if (message.method === "Fetch.requestPaused") {
      // Do not contact any running benchmark's telemetry service during this check.
      void send("Fetch.fulfillRequest", {requestId: message.params.requestId, responseCode: 503,
        responseHeaders: [{"name": "Access-Control-Allow-Origin", "value": "*"}], body: ""});
    }
  });
  const evaluate = async expression => {
    const result = await send("Runtime.evaluate", {expression, returnByValue: true, awaitPromise: true});
    assert(!result.exceptionDetails, JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  const until = async expression => {
    for (let i = 0; i < 120; i++) {
      if (await evaluate(expression)) return;
      await delay(50);
    }
    throw new Error(`Not observed: ${expression}`);
  };
  await Promise.all(["Page", "Runtime"].map(domain => send(`${domain}.enable`)));
  await send("Fetch.enable", {patterns: [{urlPattern: "*telemetry*"}]});
  await send("Page.navigate", {url});
  await send("Page.bringToFront");
  await until("document.querySelectorAll('.benchmark-selector option').length >= 2");
  const labels = await evaluate("[...document.querySelectorAll('.benchmark-selector option')].map(e => e.textContent)");
  assert(labels.includes("Benchmark #1 · F2.1") && labels.includes("Benchmark #2 · F2.2"));
  const findings = [];
  for (const label of ["Benchmark #1 · F2.1", "Benchmark #2 · F2.2"]) {
    await evaluate(`(() => {
      const select = document.querySelector('.benchmark-selector select');
      select.value = [...select.options].find(option => option.textContent === ${JSON.stringify(label)}).value;
      select.dispatchEvent(new Event('change', {bubbles: true}));
    })()`);
    await until(`document.querySelector('.takeaway-run-label').textContent === ${JSON.stringify(label)}`);
    const cards = await evaluate("[...document.querySelectorAll('.takeaway-list > li')].map(e => e.innerText)");
    assert(cards.length >= 4 && cards.length <= 5);
    findings.push(cards.join("\n"));
    const task = await evaluate("document.querySelector('[data-benchmark-row][data-task=heat-rejection-life-cycle-cost]').dataset.task");
    const selector = `[data-benchmark-row][data-task=${task}]`;
    await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
    await until(`document.querySelector(${JSON.stringify(selector + " button")}).getAttribute('aria-expanded') === 'true'`);
    assert.equal(await evaluate("document.querySelectorAll('.task-interview-drawer:not([hidden]) h3').length"), 3);
    assert(await evaluate("document.querySelector('.task-interview-drawer:not([hidden]) li') !== null"));
    const confidence = await evaluate("document.querySelector('.task-interview-drawer:not([hidden]) .interview-confidence').textContent");
    assert.equal(confidence, label.includes("F2.2") ? "12%" : "0%");
    await evaluate(`document.querySelector(${JSON.stringify(selector + " button")}).focus()`);
    assert.equal(await evaluate("document.activeElement.className"), "task-interview-toggle");
    await send("Input.dispatchKeyEvent", {type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13,
      text: "\r", unmodifiedText: "\r"});
    await send("Input.dispatchKeyEvent", {type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13});
    await until("document.querySelectorAll('.task-interview-drawer:not([hidden])').length === 0");
    await evaluate("document.querySelector('[data-benchmark-row][data-task=data-hall-device-takeoff] button').click()");
    await until("document.querySelector('.task-interview-drawer:not([hidden]) .interview-hold') !== null");
    if (label.includes("F2.2")) assert.match(await evaluate("document.querySelector('.interview-hold').textContent"), /Model HTTP 500/);
    for (const width of [1440, 390]) {
      await send("Emulation.setDeviceMetricsOverride", {width, height: 1000, deviceScaleFactor: 1, mobile: false});
      assert(await evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth"));
      assert(!await evaluate("/[{}]|\\|\\s*\\||Post-Run Observations/.test(document.body.innerText)"));
      assert.equal(await evaluate("document.querySelectorAll('svg').length"), 0);
      assert(!await evaluate("/[✓✔✕✖●]|[\\u{1F300}-\\u{1FAFF}]/u.test(document.body.innerText)"));
      assert.match(await evaluate("getComputedStyle(document.body).fontFamily"), /Figtree/i);
      assert.equal(await evaluate("getComputedStyle(document.documentElement).getPropertyValue('--folio').trim()"), "#fbf9f5");
      assert.deepEqual(await evaluate("[...document.querySelectorAll('.mast nav a')].map(a => a.firstChild.textContent.trim())"), ["Benchmarks", "Live"]);
    }
    await evaluate("document.querySelector('[data-benchmark-row][data-task=data-hall-device-takeoff] button').click()");
  }
  assert.notEqual(findings[0], findings[1]);
  assert.match(findings[1], /5\.45 pp.*61\.2 pp/s);
  assert.match(findings[1], /424/);
  assert.equal(book.benchmarkObservations.schema, "PLE_BENCHMARK_TAKEAWAYS_V2");
  assert.deepEqual(exceptions, []);
  console.log("Verified real F2.1/F2.2 switching, four/five takeaways, row/keyboard drawers, confidence/hold reasons, mobile, typography and zero raw dumps/icons.");
} finally {
  if (socket?.readyState === WebSocket.OPEN) await send("Browser.close");
  socket?.close();
  if (chrome.exitCode === null && chrome.pid) {chrome.kill("SIGTERM"); await exited;}
  await new Promise(resolve => server.close(resolve));
  await rm(profile, {recursive: true, force: true, maxRetries: 10, retryDelay: 200});
}
