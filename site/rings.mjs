import {domains, tasks} from "./workflow.mjs";

const sizes = {anchor: 8, openWave: 13, sealedHoldout: 8};
const taskDomains = new Map(tasks.map(({id, domain}) => [id, domain]));
const anchor = [
  "data-center-site-model", "data-hall-mep-routing", "data-hall-mep-routing-offset",
  "heat-rejection-life-cycle-cost", "mv-conveyance-study", "pre-application-capacity-response",
  "roof-deck-design", "wind-diaphragm-shear",
];

export function validateRings(input, balanced = true) {
  if (!input || typeof input !== "object" || Object.keys(input).length !== Object.keys(sizes).length) {
    throw new Error("Expected three task ring arrays");
  }
  const seen = new Set();
  for (const [ring, size] of Object.entries(sizes)) {
    const ids = input[ring];
    if (!Array.isArray(ids) || ids.length !== size) throw new Error(`Invalid task ring size: ${ring}`);
    for (const id of ids) {
      if (!taskDomains.has(id) || seen.has(id)) throw new Error("Unknown or repeated task in rings");
      seen.add(id);
    }
  }
  const holdout = input.sealedHoldout.map(id => taskDomains.get(id));
  if (balanced && domains.some(domain => holdout.filter(value => value === domain).length !== 2)) {
    throw new Error("Holdout must contain two tasks per discipline");
  }
  return {anchor: [...input.anchor], openWave: [...input.openWave], sealedHoldout: [...input.sealedHoldout]};
}

export function provisionalRings() {
  const candidates = tasks.filter(task => !anchor.includes(task.id));
  // This fallback is for display, not for admitting or scheduling tasks.
  const sealedHoldout = domains.flatMap(domain =>
    candidates.filter(task => task.domain === domain).map(task => task.id).sort().slice(0, 2));
  const openWave = candidates.map(task => task.id).filter(id => !sealedHoldout.includes(id)).sort();
  return validateRings({anchor, openWave, sealedHoldout});
}

export function validateRingPlan(rings, ringSource) {
  if (rings === undefined && ringSource === undefined) return {rings: provisionalRings(), ringSource: "provisional"};
  if (ringSource !== "provisional" && ringSource !== "factory") throw new Error("Invalid ring source");
  const checked = validateRings(rings, ringSource === "provisional");
  if (ringSource === "provisional" && JSON.stringify(checked) !== JSON.stringify(provisionalRings())) {
    throw new Error("Provisional task rings do not match the fixed fallback");
  }
  return {rings: checked, ringSource};
}

export function withoutHoldout(runs, rings) {
  const sealed = new Set(rings.sealedHoldout);
  return runs.filter(run => !sealed.has(run.task));
}
