import {constants, readFileSync, renameSync, writeFileSync} from "node:fs";
import {readRingPlan} from "./fieldbook-data.mjs";
import {mergeActivity} from "../site/projection.mjs";
import {validateActivity} from "../site/schema.mjs";

const root = new URL("../", import.meta.url);
const {rings, ringSource} = readRingPlan(root);
if (ringSource !== "factory") throw new Error("Publishing activity requires a reviewed roster");
const target = new URL("site/activity.json", root);
const current = validateActivity(JSON.parse(readFileSync(target, "utf8")), rings);
const latest = validateActivity(JSON.parse(readFileSync(0, "utf8")), rings);
const merged = mergeActivity(current, latest);
if (JSON.stringify(current) !== JSON.stringify(merged)) {
  const tmp = new URL(`site/.activity-${process.pid}.json`, root);
  writeFileSync(tmp, `${JSON.stringify(merged, null, 2)}\n`, {flag: constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL});
  renameSync(tmp, target);
}
console.log(`Reviewed activity: ${merged.length} run groups (${latest.length} observed on this host)`);
