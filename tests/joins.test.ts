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

// ── Joins and gaps ───────────────────────────────────────────────────────────
import { buildAssembly, type Box3D } from "@/lib/studio/geometry";
import { setJointGaps } from "@/lib/studio/document";
import { gapsOversizeCm, joinIncludesGaps } from "@/lib/studio/joins";
import { boardsInsideEachOther } from "./overlaps";

const kitchenColumns = (width: number, gapB = 55): StudioDocument => ({
  ...createStudioDocument(),
  globals: { depth: 60, thickness: 15, overhang: 0 },
  columns: ["A", "B"].map((id) => ({
    id,
    width,
    cells: [
      { id: `${id}b`, height: 85, interior: "drawer" as const, drawerCount: 2, front: "none" as const },
      { id: `${id}g`, height: id === "B" ? gapB : 55, active: false },
      { id: `${id}u`, height: id === "B" ? 145 - gapB : 90, interior: "shelf" as const, shelfCount: 2, front: "left" as const },
    ],
  })),
});
const cm = (v: number) => Math.round(v * 1000) / 10;
const shared = (doc: StudioDocument) =>
  buildAssembly(doc)
    .filter((b) => b.id.includes("back-grouped-") || b.meta?.merged)
    .map((b: Box3D) => `${b.role} ${cm(b.pos[1] - b.size[1] / 2)}-${cm(b.pos[1] + b.size[1] / 2)}`)
    .sort();

test("a new join follows the gaps: each part is one body, the gap stays open", () => {
  const doc = toggleOpenJoint(kitchenColumns(60), "A", "B");
  assert.equal(joinIncludesGaps(doc, "A", "B"), false);
  assert.deepEqual(shared(doc), [
    "back 1.5-83.5", "back 141.5-228.5",
    "deck 0-1.5", "deck 140-141.5", "deck 228.5-230", "deck 83.5-85",
  ]);
  assert.deepEqual(boardsInsideEachOther(buildAssembly(doc)), []);
});

test("including the gaps makes one body with one back over the open wall", () => {
  const doc = setJointGaps(toggleOpenJoint(kitchenColumns(60), "A", "B"), "A", "B", true);
  assert.deepEqual(shared(doc), ["back 1.5-228.5", "deck 0-1.5", "deck 228.5-230"]);
  assert.deepEqual(boardsInsideEachOther(buildAssembly(doc)), []);
});

test("a join saved before the choice keeps running over the gaps", () => {
  const base = kitchenColumns(60);
  const saved = { ...base, globals: { ...base.globals, openJoints: ["A:B"] } };
  assert.equal(joinIncludesGaps(saved, "A", "B"), true);
  assert.deepEqual(shared(saved), ["back 1.5-228.5", "deck 0-1.5", "deck 228.5-230"]);
});

test("gaps at different heights: only the parts that line up are joined; separating clears the choice", () => {
  // The bases line up (0–85); the uppers do not (140–230 against 130–230).
  const doc = toggleOpenJoint(kitchenColumns(60, 45), "A", "B");
  assert.deepEqual(shared(doc), ["back 1.5-83.5", "deck 0-1.5", "deck 83.5-85"]);
  assert.deepEqual(boardsInsideEachOther(buildAssembly(doc)), []);
  const off = toggleOpenJoint(doc, "A", "B");
  assert.equal(off.globals.jointGaps, undefined);
});

test("the size check measures the join as chosen: parts fit where one body over the gap does not", () => {
  // 110 + 110 cm: each part's back is 218.5 × 82 / 87 (fits), over the gap 218.5 × 227 (does not).
  const base = kitchenColumns(110);
  assert.equal(canJoin(base, "group", "A", "B"), true);
  const joined = toggleOpenJoint(base, "A", "B");
  assert.equal(gapsOversizeCm(joined, "A", "B"), 227);
});

test("parts join by height, whatever blocks they hold: an upper of 90 joins an upper of 45 + 45", () => {
  const base = kitchenColumns(60);
  const split: StudioDocument = {
    ...base,
    columns: [
      base.columns[0],
      {
        ...base.columns[1],
        cells: [
          base.columns[1].cells[0],
          base.columns[1].cells[1],
          { id: "Bu1", height: 45, interior: "shelf", shelfCount: 0, front: "flip-up" },
          { id: "Bu2", height: 45, interior: "shelf", shelfCount: 0, front: "flip-up" },
        ],
      },
    ],
  };
  const doc = toggleOpenJoint(split, "A", "B");
  assert.deepEqual(shared(doc), [
    "back 1.5-83.5", "back 141.5-228.5",
    "deck 0-1.5", "deck 140-141.5", "deck 228.5-230", "deck 83.5-85",
  ]);
  const boxes = buildAssembly(doc);
  assert.deepEqual(boardsInsideEachOther(boxes), []);
  // Each column keeps no back of its own where the part is joined.
  assert.equal(boxes.filter((b) => b.role === "back").length, 2);
  // The 45 + 45 upper keeps its middle board, stopped at the shared back.
  const middle = boxes.find((b) => b.role === "deck" && !b.meta?.merged && Math.abs(b.pos[1] - 1.85) < 0.01);
  assert.ok(middle && cm(middle.size[2]) === 58.5);
});

// ── Boards joined by hand in the exploded view ───────────────────────────────
import { previewBoardJoin, joinedBoardKey } from "@/lib/studio/geometry";
import { joinBoards, separateBoards } from "@/lib/studio/document";
import { computeDespiece } from "@/lib/studio/despiece";

const keyOf = (doc: StudioDocument, test: (b: Box3D) => boolean) => buildAssembly(doc).find(test)?.key as string;

test("two floors across a side join into one; the side stands on it", () => {
  const doc = two(60);
  const floorA = keyOf(doc, (b) => b.role === "deck" && b.meta?.column === 0 && b.pos[1] < 0.01);
  const floorB = keyOf(doc, (b) => b.role === "deck" && b.meta?.column === 1 && b.pos[1] < 0.01);
  const preview = previewBoardJoin(doc, floorA, floorB);
  assert.ok(preview.ok);
  assert.deepEqual(preview.ok && preview.sizeCm, [118.5, 60]);
  const joined = joinBoards(doc, floorA, floorB);
  const boxes = buildAssembly(joined);
  const floor = boxes.find((b) => b.key === joinedBoardKey(floorA, floorB));
  assert.ok(floor && cm(floor.size[0]) === 118.5);
  assert.deepEqual(boardsInsideEachOther(boxes), []);
  const middle = boxes.filter((b) => b.role === "side" && Math.abs(b.pos[0] - 0.6) < 0.01);
  assert.equal(middle.length, 1);
  assert.equal(cm(middle[0].pos[1] - middle[0].size[1] / 2), 1.5, "the side starts on the joined floor");
  // The cut list: one floor of 118.5 instead of two of 58.5.
  const decks = (d: StudioDocument) => computeDespiece(d).panels.filter((p) => p.role === "horizontal-deck");
  assert.ok(decks(joined).some((p) => p.height === 118.5));
  // Separated: as before.
  assert.deepEqual(computeDespiece(separateBoards(joined, joinedBoardKey(floorA, floorB))).panels, computeDespiece(doc).panels);
});

test("two backs one over the other join over the shelf between them; the shelf stops at it", () => {
  const doc: StudioDocument = {
    ...two(60, 40),
    columns: [{ id: "A", width: 60, cells: [
      { id: "a1", height: 40, interior: "empty", front: "none" },
      { id: "a2", height: 40, interior: "empty", front: "none" },
    ] }],
  };
  const [b1, b2] = buildAssembly(doc).filter((b) => b.role === "back").sort((x, y) => x.pos[1] - y.pos[1]).map((b) => b.key as string);
  const joined = joinBoards(doc, b1, b2);
  const boxes = buildAssembly(joined);
  assert.equal(boxes.filter((b) => b.role === "back").length, 1);
  assert.deepEqual(boardsInsideEachOther(boxes), []);
  const deck = boxes.find((b) => b.role === "deck" && Math.abs(b.pos[1] - 0.4) < 0.01);
  assert.ok(deck && cm(deck.size[2]) === 58.5, "the middle deck stops at the joined back");
});

test("boards that cannot be one say why", () => {
  const wide = two(130);
  const fa = keyOf(wide, (b) => b.role === "deck" && b.meta?.column === 0 && b.pos[1] < 0.01);
  const fb = keyOf(wide, (b) => b.role === "deck" && b.meta?.column === 1 && b.pos[1] < 0.01);
  const big = previewBoardJoin(wide, fa, fb);
  assert.equal(big.ok, false);
  assert.match(!big.ok ? big.reason : "", /^Unidas medirían 258\.5 × 60 cm/);
  assert.equal(buildAssembly(joinBoards(wide, fa, fb)).some((b) => b.key?.startsWith("join:")), false, "an oversized join is never built");

  const doc = two(60);
  const floor = keyOf(doc, (b) => b.role === "deck" && b.meta?.column === 0 && b.pos[1] < 0.01);
  const side = keyOf(doc, (b) => b.role === "side");
  const ceiling = keyOf(doc, (b) => b.role === "deck" && b.meta?.column === 1 && b.pos[1] > 0.5);
  assert.deepEqual(previewBoardJoin(doc, floor, side), { ok: false, reason: "Solo se unen tablas del mismo tipo." });
  assert.equal(previewBoardJoin(doc, floor, ceiling).ok, false, "not in the same plane");
});

test("a joined board can be joined again, and separating it undoes both", () => {
  const doc: StudioDocument = { ...two(50), columns: ["A", "B", "C"].map((id) => ({ id, width: 50, cells: [{ id: `${id}1`, height: 80, interior: "shelf" as const, front: "none" as const }] })) };
  const floor = (i: number) => keyOf(doc, (b) => b.role === "deck" && b.meta?.column === i && b.pos[1] < 0.01);
  const ab = joinBoards(doc, floor(0), floor(1));
  const abc = joinBoards(ab, joinedBoardKey(floor(0), floor(1)), floor(2));
  const boxes = buildAssembly(abc);
  assert.ok(boxes.some((b) => b.role === "deck" && cm(b.size[0]) === 148.5));
  assert.deepEqual(boardsInsideEachOther(boxes), []);
  assert.equal(separateBoards(abc, joinedBoardKey(floor(0), floor(1))).globals.joinedBoards, undefined);
});

test("two boxes side by side: their tops join over the two sides between them", () => {
  // Wall cabinets of their own depth (35 cm): each block is a box with two sides.
  const doc: StudioDocument = {
    ...two(60, 70),
    columns: ["A", "B"].map((id) => ({ id, width: 60, cells: [{ id: `${id}1`, height: 70, interior: "shelf" as const, shelfCount: 1, front: "none" as const, depth: 35 }] })),
  };
  const top = (col: number) => keyOf(doc, (b) => b.role === "deck" && b.meta?.column === col && b.pos[1] > 0.6);
  const preview = previewBoardJoin(doc, top(0), top(1));
  assert.ok(preview.ok, !preview.ok ? preview.reason : "");
  const boxes = buildAssembly(joinBoards(doc, top(0), top(1)));
  assert.deepEqual(boardsInsideEachOther(boxes), []);
  const joined = boxes.find((b) => b.key === joinedBoardKey(top(0), top(1)));
  assert.ok(joined && cm(joined.size[0]) > 114, "one top over both boxes and the sides between them");
  // The two sides in the middle now stop under the joined top.
  const inner = boxes.filter((b) => b.role === "side" && b.pos[0] > 0.55 && b.pos[0] < 0.65);
  assert.equal(inner.length, 2);
  for (const s of inner) assert.ok(s.pos[1] + s.size[1] / 2 <= joined.pos[1] - joined.size[1] / 2 + 1e-6);
});

test("boards of different widths join: the narrower one grows to the wider one's width", () => {
  const doc: StudioDocument = {
    ...two(60, 70),
    columns: [
      { id: "A", width: 60, cells: [{ id: "A1", height: 70, interior: "shelf" as const, shelfCount: 1, front: "none" as const }] },
      { id: "B", width: 60, cells: [{ id: "B1", height: 70, interior: "shelf" as const, shelfCount: 1, front: "none" as const, depth: 35 }] },
    ],
  };
  const floor = (col: number) => keyOf(doc, (b) => b.role === "deck" && b.meta?.column === col && b.pos[1] < 0.01);
  const preview = previewBoardJoin(doc, floor(0), floor(1));
  assert.ok(preview.ok, !preview.ok ? preview.reason : "");
  assert.deepEqual(preview.ok && preview.grows, { fromCm: 35, toCm: 60 });
  assert.deepEqual(boardsInsideEachOther(buildAssembly(joinBoards(doc, floor(0), floor(1)))), []);
});

test("boards too far apart say how far", () => {
  const doc: StudioDocument = { ...two(50), columns: ["A", "B", "C"].map((id) => ({ id, width: 50, cells: [{ id: `${id}1`, height: 80, interior: "shelf" as const, front: "none" as const }] })) };
  const floor = (i: number) => keyOf(doc, (b) => b.role === "deck" && b.meta?.column === i && b.pos[1] < 0.01);
  const far = previewBoardJoin(doc, floor(0), floor(2));
  assert.equal(far.ok, false);
  assert.match(!far.ok ? far.reason : "", /^Hay 51\.5 cm entre ellas/);
});
