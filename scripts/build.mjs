import {execFileSync} from "node:child_process";
import {mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {isAbsolute, resolve} from "node:path";
import {build} from "vite";
import {checkPublicArtifacts, readFieldbook, readJson, redactHoldoutIdentities} from "./fieldbook-data.mjs";

const root = new URL("../", import.meta.url);
const output = process.argv[2] === "--offline" && process.argv.length === 4 ? resolve(process.argv[3]) : null;
if (process.argv.length > 2 && !output) throw new Error("Usage: node scripts/build.mjs [--offline OUTPUT_DIRECTORY]");
const book = readFieldbook(root);
const publicJson = data => redactHoldoutIdentities(JSON.stringify(data), book.rings);
const json = publicJson(book).replace(/[<>&]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
const embed = `<script type="application/json" id="fieldbook-data">${json}</script>`;

process.chdir(fileURLToPath(root));
execFileSync(process.execPath, ["node_modules/typescript/bin/tsc", "--noEmit"], {stdio: "inherit"});
await build({plugins: [{
  name: "public-holdout-identities",
  enforce: "pre",
  transform(source, id) {
    if (id.startsWith(fileURLToPath(root)) && !id.includes("/node_modules/")) {
      return redactHoldoutIdentities(source, book.rings);
    }
  },
}]});
for (const [name, data] of Object.entries({
  fieldbook: book, state: readJson(new URL("site/state.json", root)), runs: book.runs,
})) writeFileSync(new URL(`dist/${name}.json`, root), `${publicJson(data)}\n`);

function asset(path) {
  if (isAbsolute(path) || !/^\.\/assets\/[\w-]+\.(?:js|css)$/.test(path)) {
    throw new Error("Unexpected asset in offline build");
  }
  return readFileSync(new URL(`dist/${path.slice(2)}`, root), "utf8");
}

for (const name of ["index.html", "tasks.html"]) {
  const page = new URL(`dist/${name}`, root);
  const html = readFileSync(page, "utf8");
  const marker = "<!-- FIELD_BOOK_BOOTSTRAP -->";
  if (!html.includes(marker)) throw new Error(`Missing Fieldbook data marker in ${name}`);
  const bundled = html.replace(marker, () => embed);
  writeFileSync(page, bundled);
  if (output) {
    const standalone = bundled
      .replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/g, (_, path) =>
        `<script type="module">${asset(path).replace(/<\/script/gi, "<\\/script")}</script>`)
      .replace(/<link rel="stylesheet" crossorigin href="([^"]+)">/g, (_, path) => `<style>${asset(path)}</style>`);
    if (!standalone.includes("<script type=\"module\">") || !standalone.includes("<style>") ||
        /<script[^>]+src=|<link[^>]+rel="stylesheet"/.test(standalone)) throw new Error("Offline assets were not inlined");
    mkdirSync(output, {recursive: true});
    writeFileSync(resolve(output, name), standalone);
  }
}
checkPublicArtifacts(root, book.rings);
