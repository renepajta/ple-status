import {writeFileSync} from "node:fs";
import {readFieldbook, readJson} from "./fieldbook-data.mjs";
import {validateRingPlan} from "../site/rings.mjs";

const [, , path, approval] = process.argv;
if (!path || approval !== "--reviewed-public" || process.argv.length !== 4) {
  throw new Error("Usage: node scripts/sync-rings.mjs REVIEWED_RINGS_JSON --reviewed-public");
}
const root = new URL("../", import.meta.url);
const ringPlan = validateRingPlan(readJson(path), "factory");
readFieldbook(root, ringPlan);
writeFileSync(new URL("site/rings.json", root), `${JSON.stringify(ringPlan.rings, null, 2)}\n`);
console.log("Prepared the reviewed 8/13/8 partition for publication");
