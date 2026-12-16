import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {checkPublicArtifacts, readFieldbook} from "./fieldbook-data.mjs";

const root = new URL("../", import.meta.url);
const book = readFieldbook(root);
checkPublicArtifacts(root, book.rings);
const paths = execFileSync("git", ["ls-files", "-z"], {cwd: root}).toString().split("\0").filter(Boolean);
const patterns = [
  /(?:[a-z]:[\\/](?:Users|Windows)[\\/]|\/(?:home|mnt|Users)\/)[^"' ]+/i,
  /\b(?:\d{1,3}\.){3}\d{1,3}\b/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b(?:gh[pousr]_[a-z0-9]{20,}|github_pat_[a-z0-9_]{20,}|xox[baprs]-[a-z0-9-]{20,})/i,
];
for (const path of paths) {
  const allowed = /^(?:\.git(?:attributes|ignore)|\.github\/workflows\/pages\.yml|(?:README|DESIGN)\.md|(?:index|tasks)\.html|package(?:-lock)?\.json|tsconfig\.json|vite\.config\.mjs|(?:src|site|scripts|test)\/[\w.-]+)$/.test(path);
  if (!allowed) throw new Error(`Not on the public path allowlist: ${path}`);
  const body = readFileSync(new URL(path, root), "utf8");
  if (patterns.some(pattern => pattern.test(body))) throw new Error(`Potentially private value in ${path}`);
}
console.log(`Checked ${paths.length} public-tracked files and validated the complete data projection`);
