/**
 * scripts/test.mjs
 * Zero-dependency test runner: bundles tests/*.test.ts with esbuild (resolving
 * the "@/..." alias) and runs them with Node's built-in test runner.
 *
 *   npm test             compare against tests/golden/*.json
 *   npm run test:update  rewrite the golden files (review the git diff after)
 */
import { spawnSync } from "node:child_process";
import { readdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { build } from "esbuild";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outdir = join(root, ".test-build");

const entryPoints = readdirSync(join(root, "tests"))
  .filter((name) => name.endsWith(".test.ts"))
  .map((name) => join(root, "tests", name));

rmSync(outdir, { recursive: true, force: true });
await build({
  entryPoints,
  outdir,
  bundle: true,
  platform: "node",
  format: "esm",
  outExtension: { ".js": ".mjs" },
  alias: { "@": root },
  logLevel: "warning",
});

const outputs = readdirSync(outdir).map((name) => join(outdir, name));
const run = spawnSync(process.execPath, ["--test", ...outputs], {
  cwd: root,
  stdio: "inherit",
});
rmSync(outdir, { recursive: true, force: true });
process.exit(run.status ?? 1);
