import {readFileSync, writeFileSync} from "node:fs";
import {reviewedProjection, validateBenchmarkObservations} from "../site/projection.mjs";
import {withoutHoldout} from "../site/rings.mjs";
import {readRingPlan} from "./fieldbook-data.mjs";

const input = process.argv[2];
if (!input || process.argv[3] !== "--reviewed-public") {
  throw new Error("Usage: node scripts/import-cleared.mjs REVIEWED_PUBLIC_HTML_OR_JSON --reviewed-public");
}
const text = readFileSync(input, "utf8");
const embedded = text.match(/<script type="application\/json" id="status-data">([^<]+)<\/script>/)?.[1];
const root = new URL("../", import.meta.url);
const payload = JSON.parse(embedded ?? text);
const {rings} = readRingPlan(root);
if (payload?.schema === "PLE_BENCHMARK_OBSERVATIONS_V1") {
  const report = validateBenchmarkObservations(payload, rings);
  writeFileSync(new URL("../site/benchmark_observations.json", import.meta.url), `${JSON.stringify(report, null, 2)}\n`);
  console.log(`Imported reviewed benchmark observations for ${report.run_id}`);
} else {
  const inventory = reviewedProjection(payload);
  inventory.runs = withoutHoldout(inventory.runs, rings);
  for (const [name, data] of Object.entries(inventory)) {
    writeFileSync(new URL(`../site/${name}.json`, import.meta.url), `${JSON.stringify(data, null, 2)}\n`);
  }
  console.log(`Imported ${inventory.runs.length} reviewed run records`);
}
