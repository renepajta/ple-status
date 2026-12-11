import {readFileSync} from "node:fs";
import {assembleFieldbook} from "../site/projection.mjs";

export const readJson = file => JSON.parse(readFileSync(file, "utf8"));

export function readFieldbook(root) {
  const file = name => new URL(`site/${name}.json`, root);
  return assembleFieldbook(readJson(file("state")), readJson(file("runs")), readJson(file("evidence")));
}
