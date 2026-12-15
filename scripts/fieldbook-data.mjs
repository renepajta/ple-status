import {readFileSync} from "node:fs";
import {assembleFieldbook} from "../site/projection.mjs";
import {validateRingPlan, withoutHoldout} from "../site/rings.mjs";

export const readJson = file => JSON.parse(readFileSync(file, "utf8"));

export function readRingPlan(root) {
  let contents;
  try {
    contents = readFileSync(new URL("site/rings.json", root), "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return validateRingPlan();
  }
  return validateRingPlan(JSON.parse(contents), "factory");
}

export function readFieldbook(root, ringPlan = readRingPlan(root)) {
  const file = name => new URL(`site/${name}.json`, root);
  const runs = readJson(file("runs"));
  let benchmarkObservations;
  try {
    benchmarkObservations = readJson(file("benchmark_observations"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const book = assembleFieldbook(readJson(file("state")), runs, readJson(file("evidence")), new Date(),
    {...ringPlan, factoryEvidence: readJson(file("factory-evidence")), activity: readJson(file("activity")), benchmarkObservations});
  if (book.runs.length !== runs.length) throw new Error("Tracked inventory contains sealed holdout records");
  return book;
}
