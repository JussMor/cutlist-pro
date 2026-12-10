/**
 * scripts/mcp-guides.mjs
 * Copies the photo guide (lib/mcp/guide.ts) into the Claude skill and the
 * ChatGPT instructions, between their `guide:start` / `guide:end` markers.
 * tests/mcp.test.ts fails when a copy drifts from the source.
 *
 *   npm run mcp:guides
 */
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { build } from "esbuild";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, ".guide-build.mjs");

await build({
  entryPoints: [join(root, "lib/mcp/guide.ts")],
  outfile: out,
  bundle: true,
  platform: "node",
  format: "esm",
  logLevel: "warning",
});
const { PHOTO_GUIDE } = await import(pathToFileURL(out).href);
rmSync(out, { force: true });

const START = "<!-- guide:start (generated from lib/mcp/guide.ts by npm run mcp:guides) -->";
const END = "<!-- guide:end -->";
const files = ["integrations/claude/skills/photo-to-cutlist/SKILL.md", "integrations/chatgpt/instructions.md"];

for (const file of files) {
  const path = join(root, file);
  const text = readFileSync(path, "utf8");
  const a = text.indexOf(START);
  const b = text.indexOf(END);
  if (a < 0 || b < a) throw new Error(`${file}: guide markers not found`);
  const next = `${text.slice(0, a + START.length)}\n\n${PHOTO_GUIDE.trim()}\n\n${text.slice(b)}`;
  if (next !== text) {
    writeFileSync(path, next);
    console.log(`updated ${file}`);
  } else {
    console.log(`up to date ${file}`);
  }
}
