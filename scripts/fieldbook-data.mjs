import {existsSync, readFileSync, readdirSync} from "node:fs";
import {assembleFieldbook} from "../site/projection.mjs";
import {validateRingPlan, withoutHoldout} from "../site/rings.mjs";

export const readJson = file => JSON.parse(readFileSync(file, "utf8"));

export function redactHoldoutIdentities(text, rings) {
  for (const [index, id] of rings.sealedHoldout.entries()) {
    const words = id.replaceAll("-", " ");
    const title = words.replace(/\b\w/g, char => char.toUpperCase());
    text = text.replaceAll(id, `sealed-holdout-${index + 1}`)
      .replaceAll(words, `sealed holdout ${index + 1}`)
      .replaceAll(title, `Sealed Holdout ${index + 1}`);
  }
  return text;
}

export function checkPublicArtifacts(root, rings) {
  const dist = new URL("dist/", root);
  if (!existsSync(dist)) return;
  for (const path of readdirSync(dist, {recursive: true})) {
    if (!/\.(?:html|json|js|css)$/.test(path)) continue;
    const body = readFileSync(new URL(path, dist), "utf8");
    if (redactHoldoutIdentities(body, rings) !== body) {
      throw new Error(`Sealed task identity in public build: ${path}`);
    }
  }
}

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
