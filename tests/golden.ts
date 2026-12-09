/**
 * tests/golden.ts
 * Golden-file helper. A golden file is the recorded output of the current code;
 * a test fails when the output drifts from it. Run `npm run test:update` to
 * record intended changes, then review the diff in git.
 */
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const GOLDEN_DIR = join(process.cwd(), "tests", "golden");
const UPDATE = process.env.UPDATE_GOLDEN === "1";

export function expectGolden(name: string, value: unknown): void {
  const file = join(GOLDEN_DIR, `${name}.json`);
  const actual = `${JSON.stringify(value, null, 2)}\n`;

  if (UPDATE) {
    mkdirSync(GOLDEN_DIR, { recursive: true });
    writeFileSync(file, actual);
    return;
  }
  assert.ok(
    existsSync(file),
    `Missing golden file tests/golden/${name}.json. Run "npm run test:update".`,
  );
  assert.equal(
    actual,
    readFileSync(file, "utf8"),
    `Output changed for "${name}". If intended, run "npm run test:update" and review the diff.`,
  );
}
