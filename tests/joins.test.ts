/**
 * tests/joins.test.ts
 * A join between two columns is offered only when the boards it makes fit
 * the sheet in one piece. Separating is always allowed.
 */
import assert from "node:assert/strict";
import test from "node:test";

import { createStudioDocument, toggleOpenJoint, type StudioDocument } from "@/lib/studio/document";
import { canJoin, joinSize, joinSizeNote } from "@/lib/studio/joins";

const two = (width: number, height = 80): StudioDocument => ({
  ...createStudioDocument(),
  globals: { depth: 60, thickness: 15, overhang: 0 },
  columns: ["A", "B"].map((id) => ({ id, width, cells: [{ id: `${id}1`, height, interior: "shelf" as const, front: "none" as const }] })),
});

test("two 60 cm columns join: every shared board fits the sheet", () => {
  const doc = two(60);
  assert.equal(canJoin(doc, "floor", "A", "B"), true);
  assert.equal(canJoin(doc, "group", "A", "B"), true);
  assert.equal(joinSizeNote(joinSize(doc, "group", "A", "B")), null);
});

test("two 130 cm columns do not: the floor would be 258.5 cm on a 244 cm sheet", () => {
  const doc = two(130);
  const size = joinSize(doc, "floor", "A", "B");
  assert.equal(size.oversizeCm, 258.5);
  assert.deepEqual(size.sheetCm, [244, 215]);
  assert.equal(canJoin(doc, "floor", "A", "B"), false);
  assert.equal(joinSizeNote(size), "No se puede unir: mediría 258.5 cm y la plancha es de 244 × 215.");
});

test("grouping checks the shared back too, not only the floor", () => {
  // 218.5 cm wide floor fits lengthwise (218.5 × 60), but the back is 218.5 × 237.
  const doc = two(110, 240);
  assert.equal(canJoin(doc, "floor", "A", "B"), true);
  assert.equal(canJoin(doc, "group", "A", "B"), false);
});

test("a saved join that is too big can still be separated, and says so", () => {
  const doc = toggleOpenJoint(two(130), "A", "B");
  const size = joinSize(doc, "group", "A", "B");
  assert.equal(size.on, true);
  assert.ok(size.oversizeCm != null);
  assert.equal(canJoin(doc, "group", "A", "B"), true, "turning it off is allowed");
  assert.match(joinSizeNote(size) ?? "", /^Unido mide .* Toca para separar\.$/);
});

test("the sheet of the project's cut setup is the one checked", () => {
  const doc = { ...two(130), cutSetup: { sheetL: 280, sheetW: 207, split: "vertical-first" as const, grain: "none" as const } };
  assert.equal(canJoin(doc, "floor", "A", "B"), true, "258.5 cm fits a 280 cm sheet");
});
