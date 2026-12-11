import {readFileSync, renameSync, writeFileSync, unlinkSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {validUpdate, validateState} from "../site/schema.mjs";

const prefix = "PLE_STATUS_V1 ";

export function applyEnvelope(state, input) {
  validateState(state);
  const line = input.trim();
  if (!line.startsWith(prefix) || /[\r\n]/.test(line) || line.length > 1024) {
    throw new Error("Supply one PLE_STATUS_V1 event on standard input");
  }
  const event = validUpdate(JSON.parse(line.slice(prefix.length)));
  const update = {node: event.node, status: event.status, execution: event.execution, verifiedAt: event.verifiedAt};
  const previous = state.updates[event.node];
  if (previous) {
    if (update.verifiedAt < previous.verifiedAt) throw new Error("An older event cannot overwrite a node");
    if (update.verifiedAt === previous.verifiedAt) {
      if (update.status === previous.status && update.execution === previous.execution) return state;
      throw new Error("Conflicting event at the same verification timestamp");
    }
  }
  const updates = Object.fromEntries(
    Object.entries({...state.updates, [update.node]: update}).sort(([a], [b]) => a.localeCompare(b)),
  );
  return validateState({schema: 1, revision: state.revision + 1, updates});
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const path = new URL("../site/state.json", import.meta.url);
  let temporary;
  try {
    const state = JSON.parse(readFileSync(path, "utf8"));
    const next = applyEnvelope(state, readFileSync(0, "utf8"));
    if (next !== state) {
      temporary = new URL(`../site/.state-${process.pid}.tmp`, import.meta.url);
      writeFileSync(temporary, `${JSON.stringify(next, null, 2)}\n`, {flag: "wx"});
      renameSync(temporary, path);
      temporary = undefined;
    }
    console.log(next === state ? "Exact replay; unchanged" : `Accepted revision ${next.revision}`);
  } catch (error) {
    if (temporary) {
      try { unlinkSync(temporary); } catch (cleanup) { console.error(`State cleanup: ${cleanup.message}`); }
    }
    console.error(`Update rejected: ${error.message}`);
    process.exitCode = 1;
  }
}
