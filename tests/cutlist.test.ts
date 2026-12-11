/**
 * tests/cutlist.test.ts
 * Safety net for the unified-builder work: the 3D boxes, the cut list and the
 * list preview of each fixture must stay exactly as recorded.
 */
import assert from "node:assert/strict";
import test from "node:test";

import { computeDespiece, type DespieceResult } from "@/lib/studio/despiece";
import { findUnsupportedBoards } from "@/lib/studio/checks";
import {
  createStudioDocument,
  addColumn,
  columnRuns,
  hasTurns,
  isValidStudioTitle,
  normalizeStudioTitle,
  planShape,
  removeWideFront,
  canSplitDoors,
  setBlockDoors,
  updateCells,
  runDepthCm,
  runWidthCm,
  setBoardsRemoved,
  setPlanShape,
  setRunDepth,
  setRunWidth,
  setTotalWidth,
  setWideFront,
  toggleColumnTurn,
  toggleSpanningFront,
  toggleWideJoint,
  wideFrontRows,
  wideLeafWidths,
  wideNeighbor,
  totalWidthCm,
  type StudioDocument,
} from "@/lib/studio/document";
import {
  assemblyBounds,
  blockLeafWidths,
  buildAssembly,
  planAssembly,
  planFootprints,
  withoutRemovedBoards,
  type Box3D,
} from "@/lib/studio/geometry";
import { migrateStudioDocument } from "@/lib/studio/migrate";
import { buildStudioPreview } from "@/lib/studio/preview";
import { casingParts, doorFrameParts } from "@/lib/studio/doorParts";
import {
  applyStarter,
  columnStarter,
  deskStarter,
  hasDoorFrame,
  isDoorPiece,
  setDoorFrame,
} from "@/lib/studio/starters";

import { GRID_FIXTURES } from "./fixtures";
import { expectGolden } from "./golden";

// A tenth of a millimeter: stable against float noise, tight enough to catch drift.
const round = (v: number) => Math.round(v * 10_000) / 10_000;
const triple = (v: [number, number, number]) => v.map(round);

function describeBoxes(boxes: Box3D[]) {
  return boxes.map((b) => ({
    id: b.id,
    role: b.role,
    pos: triple(b.pos),
    size: triple(b.size),
    ...(b.rotation ? { rotation: triple(b.rotation) } : {}),
    ...(b.yaw ? { yaw: round(b.yaw) } : {}),
  }));
}

function describeAssembly(boxes: Box3D[], despiece: DespieceResult) {
  return {
    bounds: boxes.length > 0 ? triple(assemblyBounds(boxes).size) : null,
    panels: despiece.panels,
    operations: despiece.operations,
    boxes: describeBoxes(boxes),
  };
}

for (const doc of GRID_FIXTURES) {
  test(`grid: ${doc.id}`, () => {
    const built = (state: "closed" | "open") => withoutRemovedBoards(doc, buildAssembly(doc, state));
    expectGolden(`grid-${doc.id}`, {
      closed: describeAssembly(built("closed"), computeDespiece(doc)),
      openBoxes: describeBoxes(built("open")),
      preview: buildStudioPreview(doc),
      // Pieces with a corner also record where each board stands in plan view.
      ...(hasTurns(doc) ? { plan: describeBoxes(planAssembly(doc, built("closed"))) } : {}),
    });
  });
}

const fixture = (id: string) => {
  const found = GRID_FIXTURES.find((d) => d.id === id);
  assert.ok(found, `missing fixture ${id}`);
  return found;
};
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
const lo = (b: Box3D, axis: 0 | 1 | 2) => b.pos[axis] - b.size[axis] / 2;
const hi = (b: Box3D, axis: 0 | 1 | 2) => b.pos[axis] + b.size[axis] / 2;
const CARCASS = new Set(["side", "deck", "back"]);

/** Outer extent of the carcass boards whose key starts with `prefix`. */
function extent(boxes: Box3D[], prefix: string) {
  const own = boxes.filter((b) => b.key?.startsWith(prefix) && CARCASS.has(b.role));
  assert.ok(own.length > 0, `no carcass boards for ${prefix}`);
  const size = ([0, 1, 2] as const).map(
    (a) => Math.max(...own.map((b) => hi(b, a))) - Math.min(...own.map((b) => lo(b, a))),
  );
  return { size, back: Math.max(...own.map((b) => hi(b, 2))), boards: own.length };
}

test("every board has a unique key", () => {
  for (const doc of GRID_FIXTURES) {
    const boxes = buildAssembly(doc);
    const keys = boxes.map((b) => b.key);
    assert.ok(keys.every((k) => typeof k === "string" && k.length > 0), `${doc.id}: board without key`);
    assert.equal(new Set(keys).size, keys.length, `${doc.id}: duplicate key`);
    assert.equal(new Set(boxes.map((b) => b.id)).size, boxes.length, `${doc.id}: duplicate id`);
  }
});

test("independent block: exact own size, flush with the back", () => {
  const doc = fixture("own-size-blocks");
  const boxes = buildAssembly(doc);
  const D = doc.globals.depth / 100;

  // a2: own depth only. Height is exact, width fills the slot, 5 carcass boards.
  const a2 = extent(boxes, "A/a2/");
  assert.equal(a2.boards, 5);
  assert.ok(near(a2.size[1], 0.4), `a2 height ${a2.size[1]}`);
  assert.ok(near(a2.size[2], 0.3), `a2 depth ${a2.size[2]}`);
  assert.ok(near(a2.back, D), "a2 sits flush with the back");

  // a3: own width, centered.
  const a3 = extent(boxes, "A/a3/");
  assert.ok(near(a3.size[0], 0.4), `a3 width ${a3.size[0]}`);
  assert.ok(near(a3.size[1], 0.3), `a3 height ${a3.size[1]}`);
  assert.ok(near(a3.size[2], D), "a3 keeps the global depth");

  // b2: deeper than the piece, so it sticks out at the front.
  const b2 = extent(boxes, "B/b2/");
  assert.ok(near(b2.size[0], 0.3) && near(b2.size[2], 0.6), `b2 size ${b2.size}`);
  assert.ok(near(b2.back, D));
});

test("independent blocks never overlap another carcass board", () => {
  for (const id of ["own-size-blocks", "own-size-neighbors"]) {
    const boxes = buildAssembly(fixture(id)).filter((b) => CARCASS.has(b.role));
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const overlap = ([0, 1, 2] as const).every(
          (a) => Math.min(hi(boxes[i], a), hi(boxes[j], a)) - Math.max(lo(boxes[i], a), lo(boxes[j], a)) > 1e-6,
        );
        assert.ok(!overlap, `${id}: ${boxes[i].id} overlaps ${boxes[j].id}`);
      }
    }
  }
});

test("a document without own sizes is untouched by the block rules", () => {
  const base = fixture("wardrobe-fronts");
  const same = { ...base, columns: base.columns.map((c) => ({ ...c, cells: c.cells.map((x) => ({ ...x, align: "right" as const })) })) };
  assert.deepEqual(describeBoxes(buildAssembly(same)), describeBoxes(buildAssembly(base)));
});

test("removed boards: only the named boards disappear", () => {
  const doc = fixture("removed-boards");
  const all = buildAssembly(doc);
  const kept = withoutRemovedBoards(doc, all);
  const gone = all.filter((b) => !kept.includes(b)).map((b) => b.key).sort();
  assert.deepEqual(gone, ["A/a1/shelf/1", "A/a2/back/0", "deck/A/a2~_"]);

  const untouched = { ...doc, globals: { ...doc.globals, removedBoards: [] } };
  const qty = (d: typeof doc) => computeDespiece(d).panels.reduce((n, p) => n + p.qty, 0);
  assert.equal(qty(untouched) - qty(doc), 3);
  // Every surviving board is exactly where it was.
  assert.deepEqual(
    describeBoxes(kept),
    describeBoxes(buildAssembly(untouched).filter((b) => !gone.includes(b.key ?? ""))),
  );
});

const panelsOf = (id: string) =>
  computeDespiece(fixture(id)).panels.map((p) => `${p.role} ${p.width}x${p.height}x${p.thickness} q${p.qty}`);

test("desk: two legs and a top, 140 x 75 x 70", () => {
  const boxes = buildAssembly(fixture("desk"));
  assert.deepEqual(triple(assemblyBounds(boxes).size), [1.4, 0.75, 0.7]);
  // Legs stop under the 25 mm top; the top is the full outer size.
  assert.deepEqual(panelsOf("desk"), [
    "vertical-side 70x72.5x1.8 q2",
    "fixed-panel 70x140x2.5 q1",
  ]);
  // A top has no shelf-rail or hinge machining.
  assert.ok(computeDespiece(fixture("desk")).operations.every((o) => o.targetRole !== "fixed-panel"));
});

test("desk with pedestal: one top over both columns, with overhang", () => {
  const doc = fixture("desk-pedestal");
  const top = buildAssembly(doc).filter((b) => b.role === "top");
  assert.equal(top.length, 1);
  // 90 + 45 + one board thickness (136.8), plus 20 mm on both sides; depth 60 + 20 at the front.
  assert.deepEqual(triple(top[0].size), [1.408, 0.025, 0.62]);
  assert.ok(near(hi(top[0], 2), doc.globals.depth / 100), "top is flush at the back");
  assert.ok(buildAssembly(doc).every((b) => b.role === "top" || hi(b, 1) <= 0.725 + 1e-6), "nothing pokes through the top");
});

test("door: one 40 mm leaf and casing on both sides, no carcass", () => {
  const boxes = buildAssembly(fixture("door-casing"));
  assert.ok(boxes.every((b) => !CARCASS.has(b.role)), "no carcass boards");
  assert.deepEqual(panelsOf("door-casing"), [
    "door 82.2x202.7x4 q1",
    "fixed-panel 7x203x1.2 q4",
    "fixed-panel 96.5x7x1.2 q2",
  ]);
});

test("column cladding: fixed front, plinth lifts the piece", () => {
  const boxes = buildAssembly(fixture("column-cladding"));
  assert.ok(near(Math.min(...boxes.filter((b) => b.role === "side").map((b) => lo(b, 1))), 0.1), "sides start on the plinth");
  assert.ok(near(assemblyBounds(boxes).size[1], 2.6), "250 cm plus a 10 cm plinth");
  // 248 cm of front does not fit a 244 cm sheet: two boards, then the kick board.
  assert.equal(boxes.filter((b) => b.role === "fixed-panel").length, 3, "fixed front in two boards and kick board");
  assert.equal(boxes.filter((b) => b.role === "deck").length, 0);
});

test("faces: a shared board stays while either block wants it", () => {
  const keys = new Set(buildAssembly(fixture("faces-shared")).map((b) => b.key));
  assert.ok(keys.has("deck/A/a1~a2"), "a1 has no top but a2 keeps its floor");
  assert.ok(keys.has("deck/A/a2~a3"), "a3 has no floor but a2 keeps its top");
  assert.ok(!keys.has("A/a3/back/0"), "a3 has no back");
  assert.ok(keys.has("A/a2/back/0"));
  assert.ok(keys.has("side/A|B/m0/0"), "B has no left side but column A keeps its right side");
});

test("faces: with every face on, nothing changes", () => {
  const base = fixture("wardrobe-fronts");
  const allOn = { left: true, right: true, top: true, bottom: true, back: true };
  const same = { ...base, spans: [], columns: base.columns.map((c) => ({ ...c, cells: c.cells.map((x) => ({ ...x, faces: allOn })) })) };
  assert.deepEqual(describeBoxes(buildAssembly(same)), describeBoxes(buildAssembly(base)));
});

// ── Phase 3: starters and migration ─────────────────────────────────────────
const blank = () => ({ ...fixture("empty"), globals: { depth: 45, thickness: 18, overhang: 0 } });
const cut = (d: Parameters<typeof computeDespiece>[0]) =>
  computeDespiece(d).panels.map((p) => `${p.role} ${p.width}x${p.height}x${p.thickness} q${p.qty}`);

test("starters are 15 mm boards unless told otherwise", () => {
  const fresh = () => createStudioDocument();
  for (const kind of ["cabinet", "desk", "kitchen"] as const) assert.equal(applyStarter(fresh(), kind).globals.thickness, 15, kind);
  assert.equal(columnStarter(fresh()).globals.thickness, 15);
});

test("starters: desk, door and column are one tap and plain blocks", () => {
  const desk = deskStarter(blank(), { thickness: 18 });
  assert.deepEqual(triple(assemblyBounds(buildAssembly(desk)).size), [1.4, 0.75, 0.7]);
  assert.deepEqual(cut(desk), ["vertical-side 70x72.5x1.8 q2", "fixed-panel 70x140x2.5 q1"]);

  // A room door: the inner frame (two legs and a head, as deep as the wall),
  // an 82.5 x 203 cm leaf, 40 mm thick, minus the 3 mm reveal, and the casing
  // on both faces of the wall.
  const door = applyStarter(blank(), "door");
  assert.deepEqual(cut(door), [
    "vertical-side 10x204.8x1.8 q2",
    "horizontal-deck 10x82.5x1.8 q1",
    "door 82.2x202.7x4 q1",
    // The stop the leaf closes against: two legs and a head inside the frame,
    // from behind the 4 cm leaf to the back edge of the 10 cm frame.
    "fixed-panel 6x203x1.8 q2",
    "fixed-panel 6x78.9x1.8 q1",
    // The casing lies over the frame and ends at the clear opening.
    "fixed-panel 7x203x1.2 q4",
    "fixed-panel 96.5x7x1.2 q2",
  ]);
  assert.ok(isDoorPiece(door) && hasDoorFrame(door));
  // Seen from the front the casing covers the edge of the frame: only the casing shows.
  const built = buildAssembly(door, "closed");
  const frontCasing = built.filter((b) => b.key?.startsWith("span/") && b.pos[2] < 0);
  for (const leg of built.filter((b) => b.role === "side")) {
    assert.ok(frontCasing.some((c) => lo(c, 0) <= lo(leg, 0) + 1e-9 && hi(c, 0) >= hi(leg, 0) - 1e-9));
  }
  // The casing has a color of its own: not the leaf's, not the frame's.
  const casingColors = new Set(built.filter((b) => b.key?.startsWith("span/")).map((b) => b.color));
  assert.equal(casingColors.size, 1);
  for (const b of built.filter((x) => x.role === "door" || x.role === "side" || x.role === "door-stop")) {
    assert.ok(!casingColors.has(b.color));
  }
  // Leaf, frame, stop and casing: four parts, four colors.
  const colorOf = (role: string) => built.find((b) => b.role === role)!.color;
  assert.equal(new Set([colorOf("door"), colorOf("side"), colorOf("door-stop"), ...casingColors]).size, 4);
  const headBoard = built.find((b) => b.role === "deck")!;
  assert.ok(frontCasing.some((c) => lo(c, 1) <= lo(headBoard, 1) + 1e-9 && hi(c, 1) >= hi(headBoard, 1) - 1e-9));
  // The frame reads as one piece: its head has the color of its legs.
  const frame = buildAssembly(door).filter((b) => b.role === "side" || b.role === "deck");
  assert.equal(new Set(frame.map((b) => b.color)).size, 1);
  // The stop starts right behind the leaf and ends flush with the back edge of the frame.
  const stops = buildAssembly(door, "closed").filter((b) => b.role === "door-stop");
  assert.equal(stops.length, 3);
  for (const b of stops) assert.ok(near(lo(b, 2), 0.04) && near(hi(b, 2), 0.1));

  // A column added beside the door: the door stays a door, and both frames stay on it.
  const beside = addColumn(door);
  assert.ok(isDoorPiece(beside) && hasDoorFrame(beside));
  const casing = (d: typeof door) => cut(d).filter((row) => row.startsWith("fixed-panel"));
  assert.deepEqual(casing(beside), casing(door));

  // One part of a frame can be hidden; the rest of the frame stays.
  const span = door.spans![0];
  const leftLeg = casingParts(door, span.id).find((part) => part.id === "left")!;
  assert.equal(leftLeg.keys.length, 2, "one board per wall face");
  const noLeft = setBoardsRemoved(door, leftLeg.keys, true);
  assert.ok(cut(noLeft).includes("fixed-panel 7x203x1.2 q2"));
  assert.deepEqual(cut(setBoardsRemoved(noLeft, leftLeg.keys, false)), cut(door));
  assert.deepEqual(doorFrameParts(door).map((part) => [part.id, part.keys.length]), [
    ["left", 1], ["head", 1], ["right", 1], ["stop", 3],
  ]);
  const noStop = setBoardsRemoved(door, doorFrameParts(door).find((part) => part.id === "stop")!.keys, true);
  assert.ok(hasDoorFrame(noStop));
  assert.ok(!cut(noStop).some((row) => row.startsWith("fixed-panel 6x")));
  // The leaf hangs inside the frame: it never stands proud of the wall.
  const leaf = buildAssembly(door, "closed").find((b) => b.role === "door");
  assert.ok(leaf && near(lo(leaf, 2), 0));

  // Taking the frame off and putting it back never recuts the leaf.
  const bare = setDoorFrame(door, false);
  assert.ok(isDoorPiece(bare) && !hasDoorFrame(bare));
  assert.equal(doorFrameParts(bare).find((part) => part.id === "stop"), undefined);
  assert.deepEqual(cut(bare), ["door 82.2x202.7x4 q1", "fixed-panel 7x203x1.2 q4", "fixed-panel 96.5x7x1.2 q2"]);
  assert.deepEqual(cut(setDoorFrame(bare, true)), cut(door));

  // A cabinet or a desk is not a door: the frame chips are not offered there.
  assert.ok(!isDoorPiece(desk));
  assert.ok(!isDoorPiece(applyStarter(blank(), "cabinet")));
  assert.equal(setDoorFrame(desk, true), desk);

  // Cladding around a 30 x 30 cm pillar: clear space inside is exactly 30 cm wide.
  // No longer a starting point; old Column projects still open through it.
  const column = columnStarter(blank(), { thickness: 18 });
  const sides = buildAssembly(column).filter((b) => b.role === "side");
  // 250 cm is taller than the 244 cm sheet: every board comes in two pieces.
  assert.equal(sides.length, 4);
  assert.ok(near(Math.max(...sides.map((b) => lo(b, 0))) - Math.min(...sides.map((b) => hi(b, 0))), 0.3));
  assert.deepEqual(cut(column), [
    "vertical-side 31.8x125x1.8 q4",
    "back-panel 30x125x1.8 q2",
    "fixed-panel 29.7x124.9x1.8 q2",
  ]);

  for (const d of [desk, column]) {
    assert.equal(d.schemaVersion, 2);
    assert.ok(!("furnitureMode" in d));
    assert.equal(d.columns.length, 1);
  }
});

// What the old modes stored next to the cabinet columns (see migrate.ts).
const OLD_DESK = { width: 160, depth: 60, height: 72, topThickness: 25, legThickness: 18, apron: true };
const OLD_DOOR = {
  width: 82.5, height: 203, thickness: 40, style: "shaker",
  tapaMarco: true, tapaMarcoSides: 2 as const, tapaMarcoWidth: 7, tapaMarcoThickness: 12,
};
const OLD_COLUMN = {
  colWidth: 30, colDepth: 30, height: 250, claddingThickness: 18,
  plinth: true, plinthHeight: 10, cap: true,
};
const OLD_KEYS = ["furnitureMode", "deskConfig", "doorConfig", "columnConfig"];

test("migration: a cabinet only loses the mode fields, and a second run changes nothing", () => {
  const stored = {
    ...fixture("wardrobe-fronts"),
    furnitureMode: "cabinet" as const,
    deskConfig: OLD_DESK,
    doorConfig: OLD_DOOR,
    columnConfig: OLD_COLUMN,
  };
  const once = migrateStudioDocument(stored);
  assert.equal(once.schemaVersion, 2);
  for (const key of OLD_KEYS) assert.ok(!(key in once), `${key} is dropped`);
  assert.deepEqual(once.columns, stored.columns);
  assert.deepEqual(computeDespiece(once), computeDespiece(fixture("wardrobe-fronts")));
  assert.equal(migrateStudioDocument(once), once, "second run returns the same object");
});

test("migration: an old desk, door or column project is rebuilt from blocks", () => {
  const stored = {
    ...fixture("wardrobe-fronts"),
    deskConfig: OLD_DESK,
    doorConfig: OLD_DOOR,
    columnConfig: OLD_COLUMN,
  };

  const desk = migrateStudioDocument({ ...stored, furnitureMode: "desk" });
  assert.equal(desk.id, stored.id);
  assert.equal(desk.title, stored.title);
  assert.equal(desk.schemaVersion, 2);
  for (const key of OLD_KEYS) assert.ok(!(key in desk), `${key} is dropped`);
  assert.deepEqual(triple(assemblyBounds(buildAssembly(desk)).size), [1.6, 0.72, 0.6]);
  assert.equal(migrateStudioDocument(desk), desk, "second run returns the same object");

  assert.deepEqual(cut(migrateStudioDocument({ ...stored, furnitureMode: "door" })), [
    "door 82.2x202.7x4 q1",
    "fixed-panel 7x203x1.2 q4",
    "fixed-panel 96.5x7x1.2 q2",
  ]);

  const column = migrateStudioDocument({ ...stored, furnitureMode: "column" });
  assert.deepEqual((column.spans ?? []).map((s) => s.kind).sort(), ["plinth", "top"]);
  assert.equal(column.columns[0].cells[0].front, "panel");

  // A mode with no stored config falls back to the starter sizes.
  const bare = migrateStudioDocument({ ...fixture("empty"), furnitureMode: "desk" });
  assert.deepEqual(cut(bare), ["vertical-side 70x72.5x1.8 q2", "fixed-panel 70x140x2.5 q1"]);

  // The project list draws the rebuilt blocks.
  const preview = buildStudioPreview({ ...stored, furnitureMode: "desk" });
  assert.equal(preview.top, 2.5);
  assert.equal(preview.columns.length, 1);
});

test("thumbnail preview: switched-off boards and the top are carried", () => {
  const preview = buildStudioPreview(applyStarter(blank(), "desk"));
  assert.equal(preview.kind, "cabinet");
  assert.equal(preview.top, 2.5);
  assert.equal(preview.columns[0].cells[0].x, "tbk");
  // A plain cabinet preview is unchanged (the golden files check this too).
  assert.ok(!("top" in buildStudioPreview(fixture("wardrobe-fronts"))));
});

// ── Phase 5: corners, fit to width, support check ───────────────────────────
const cutCounts = (d: StudioDocument) => {
  const counts = new Map<string, number>();
  for (const p of computeDespiece(d).panels) {
    const k = `${p.role} ${p.width}x${p.height}x${p.thickness}`;
    counts.set(k, (counts.get(k) ?? 0) + p.qty);
  }
  return counts;
};
/** Footprint of a board in plan view: a quarter turn swaps width and depth. */
const planBox = (b: Box3D): Box3D =>
  Math.abs(Math.round((b.yaw ?? 0) / (Math.PI / 2))) % 2 === 1
    ? { ...b, size: [b.size[2], b.size[1], b.size[0]], yaw: undefined }
    : b;

test("corner: each run is a complete carcass, so the cut list is the two runs added", () => {
  const corner = fixture("corner-l");
  const [a, b] = corner.columns;
  // The top boards are compared apart: after a corner the top is longer.
  const bare = { ...corner, spans: [] };
  const alone = (col: typeof a) => cutCounts({ ...bare, columns: [{ ...col, turn: undefined }] });
  const sum = new Map(alone(a));
  for (const [k, n] of alone(b)) sum.set(k, (sum.get(k) ?? 0) + n);
  // The carcass is the two runs added. The drawers of the first side are not:
  // its last 60 cm stand behind the second side, so they keep to the 30 cm in view.
  const carcassOnly = (m: Map<string, number>) => [...m].filter(([k]) => !k.startsWith("drawer-")).sort();
  assert.deepEqual(carcassOnly(cutCounts(bare)), carcassOnly(sum));
  assert.equal(sum.get("drawer-front 87.9x25.2x1.8"), 3);
  assert.equal(cutCounts(bare).get("drawer-front 29.7x25.2x1.8"), 3);
  assert.equal(cutCounts(bare).get("drawer-front 87.9x25.2x1.8"), undefined);

  // Straight, the same two columns share one side board: one side less.
  const straight = toggleColumnTurn(corner, "B");
  assert.equal(hasTurns(straight), false);
  const sides = (d: StudioDocument) => buildAssembly(d).filter((x) => x.role === "side").length;
  assert.equal(sides(corner), sides(straight) + 1);

  const keys = buildAssembly(corner).map((x) => x.key).filter(Boolean);
  const ids = buildAssembly(corner).map((x) => x.id);
  assert.equal(new Set(keys).size, keys.length, "keys stay unique");
  assert.equal(new Set(ids).size, ids.length, "ids stay unique");
  assert.equal(toggleColumnTurn(corner, "A").columns[0].turn, undefined, "first column cannot turn");
});

test("corner: in plan view the second run stands in front of the first, turned 90 degrees", () => {
  const corner = fixture("corner-l");
  const plan = planAssembly(corner, buildAssembly(corner));
  // 90 + 1.8 wide; 77.5 high under the 2.5 top; 60 deep + 2 x 1.8 clear of
  // the fronts + the 60 + 1.8 run.
  const carcass = plan.filter((b) => CARCASS.has(b.role));
  assert.deepEqual(triple(assemblyBounds(carcass).size), [0.918, 0.775, 1.236]);
  assert.deepEqual(triple(assemblyBounds(plan).size), triple(assemblyBounds(plan.map(planBox)).size));

  const turned = plan.filter((b) => (b.meta?.run ?? 0) === 1);
  assert.ok(turned.length > 0 && turned.every((b) => near(b.yaw ?? 0, Math.PI / 2)));
  assert.ok(plan.filter((b) => (b.meta?.run ?? 0) === 0).every((b) => b.yaw == null));
  // Its back stands against the wall at the end of the first run.
  const backs = turned.filter((b) => b.role === "back").map(planBox);
  assert.ok(near(Math.max(...backs.map((b) => hi(b, 0))), 0.9 + 0.009));

  // No board of one run cuts into a board of the other.
  const boards = plan.filter((b) => !b.rotation).map(planBox);
  for (const x of boards.filter((b) => (b.meta?.run ?? 0) === 0)) {
    for (const y of boards.filter((b) => b.meta?.run === 1)) {
      const overlap = ([0, 1, 2] as const).every(
        (k) => Math.min(hi(x, k), hi(y, k)) - Math.max(lo(x, k), lo(y, k)) > 1e-6,
      );
      assert.ok(!overlap, `${x.id} overlaps ${y.id}`);
    }
  }
});

test("corner: two corners make a U, and merges across a corner are ignored", () => {
  const base = fixture("merges-and-joints");
  const turned = {
    ...base,
    columns: base.columns.map((c, i) => (i > 0 ? { ...c, turn: true } : c)),
  };
  const plan = planAssembly(turned, buildAssembly(turned));
  const runs = new Set(plan.map((b) => b.meta?.run ?? 0));
  assert.equal(runs.size, base.columns.length);
  assert.ok(plan.every((b) => b.pos.every(Number.isFinite)));
  if (base.columns.length >= 3) {
    assert.ok(plan.filter((b) => b.meta?.run === 2).every((b) => near(b.yaw ?? 0, Math.PI)));
  }
  assert.equal(findUnsupportedBoards(turned).length, 0);
});

test("fit to width: columns keep their share and the total is exact", () => {
  const doc = fixture("chest-two-columns");
  const before = doc.columns.map((c) => c.width);
  const fitted = setTotalWidth(doc, 200);
  assert.equal(totalWidthCm(fitted), 200);
  assert.ok(near(assemblyBounds(buildAssembly(fitted).filter((b) => CARCASS.has(b.role))).size[0], 2));
  const ratio = (w: number[]) => w[0] / (w[0] + w[1]);
  assert.ok(Math.abs(ratio(fitted.columns.map((c) => c.width)) - ratio(before)) < 0.005);
  assert.equal(setTotalWidth(fitted, 200), fitted, "same width changes nothing");
  // Never below 5 cm a column.
  assert.ok(setTotalWidth(doc, 1).columns.every((c) => c.width >= 5));
  // An odd total still lands exactly.
  assert.equal(totalWidthCm(setTotalWidth(fixture("wardrobe-fronts"), 233.3)), 233.3);
});

test("support check: every sample design stands", () => {
  for (const doc of GRID_FIXTURES) {
    assert.deepEqual(findUnsupportedBoards(doc).map((b) => b.key ?? b.id), [], doc.id);
  }
});

test("support check: boards that touch nothing down to the floor are named", () => {
  // Standing free, so only the floor holds the piece.
  const one = (cellPatch: object, cells: object[] = []) => ({
    ...fixture("single-shelf"),
    globals: { ...fixture("single-shelf").globals, wallMounted: false },
    columns: [
      {
        id: "A",
        width: 60,
        cells: [...cells, { id: "x", height: 40, interior: "shelf", front: "none", shelfCount: 1, ...cellPatch }],
      },
    ],
  }) as StudioDocument;

  assert.equal(findUnsupportedBoards(one({})).length, 0);

  // A block over a hole, alone in its column: the whole block hangs in the air.
  const overHole = findUnsupportedBoards(one({}, [{ id: "hole", height: 40, active: false }]));
  assert.ok(overHole.length >= 4);
  assert.ok(overHole.some((b) => b.role === "side"));
  // By default the piece is fixed to the wall, and the wall holds that block.
  const hung = one({}, [{ id: "hole", height: 40, active: false }]);
  const { wallMounted: _unset, ...plain } = hung.globals;
  assert.equal(findUnsupportedBoards({ ...hung, globals: plain }).length, 0);

  // No sides and no back: the shelf and the top have nothing to hold them.
  const open = findUnsupportedBoards(one({ faces: { left: false, right: false, back: false } }));
  assert.deepEqual([...new Set(open.map((b) => b.role))].sort(), ["deck", "shelf"]);

  // A removed board is not reported, and what it held up is.
  const stood = one({ faces: { back: false } });
  const sideKeys = buildAssembly(stood).filter((b) => b.role === "side").map((b) => b.key as string);
  const noSides = { ...stood, globals: { ...stood.globals, removedBoards: sideKeys } };
  const floating = findUnsupportedBoards(noSides);
  assert.ok(floating.length > 0 && floating.every((b) => b.role !== "side"));

  // A plinth is the floor for the piece standing on it.
  const onPlinth = { ...one({}), spans: [{ id: "p", kind: "plinth" as const, height: 10 }] };
  assert.equal(findUnsupportedBoards(onPlinth).length, 0);
});

test("project names: placeholders are rejected", () => {
  for (const bad of ["", "   ", "untitled", " Untitled ", "SIN TÍTULO", null, 42]) {
    assert.equal(isValidStudioTitle(bad), false, `expected invalid: ${String(bad)}`);
  }
  assert.equal(isValidStudioTitle("Closet principal"), true);
  assert.equal(normalizeStudioTitle("  Closet   principal "), "Closet principal");
});

// ── Plan view: tops that meet, a depth per side, straight / L / U ──────────

const tops = (d: StudioDocument) => planAssembly(d, buildAssembly(d)).filter((b) => b.role === "top");

test("corner: the two top boards meet edge to edge, with or without an overhang", () => {
  for (const overhang of [0, 5, 30]) {
    const base = fixture("corner-l");
    const corner = { ...base, spans: [{ id: "top", kind: "top" as const, thickness: 25, overhang }] };
    const [first, second] = tops(corner);
    assert.equal(first.meta?.run ?? 0, 0);
    assert.equal(second.meta?.run, 1);
    // The second top ends exactly where the front edge of the first one is.
    assert.ok(near(hi(planBox(second), 2), lo(first, 2)), `overhang ${overhang}`);
    // Straight, the same column would carry a top one board shorter (overhang 0).
    if (overhang === 0) {
      const aloneB = { ...corner, columns: [{ ...corner.columns[1], turn: undefined }] };
      const [straightTop] = buildAssembly(aloneB).filter((b) => b.role === "top");
      assert.ok(near(second.size[0], straightTop.size[0] + 0.018));
    }
  }
});

test("depth per side: the side after a corner can be shallower than the piece", () => {
  const corner = fixture("corner-l");
  const shallow = setRunDepth(corner, 1, 40);
  const runs = columnRuns(shallow);
  assert.equal(runDepthCm(shallow, 0, runs[0]), 60);
  assert.equal(runDepthCm(shallow, 1, runs[1]), 40);
  assert.equal(shallow.globals.depth, 60);
  assert.equal(shallow.columns[0].depth, undefined, "the first side has no depth of its own");

  // Its boards are cut at 40 deep; the first side is untouched.
  const bare = { ...shallow, spans: [] };
  const aloneAt = (col: StudioDocument["columns"][number], depth: number) =>
    cutCounts({ ...bare, globals: { ...bare.globals, depth }, columns: [{ ...col, turn: undefined }] });
  const sum = new Map(aloneAt(bare.columns[0], 60));
  for (const [k, n] of aloneAt(bare.columns[1], 40)) sum.set(k, (sum.get(k) ?? 0) + n);
  const carcassOnly = (m: Map<string, number>) => [...m].filter(([k]) => !k.startsWith("drawer-")).sort();
  assert.deepEqual(carcassOnly(cutCounts(bare)), carcassOnly(sum));
  // A shallower second side hides less of the first: its drawers have 50 cm in view.
  assert.equal(cutCounts(bare).get("drawer-front 49.7x25.2x1.8"), 3);

  // In plan its back still stands on the line of the end of the first side.
  const plan = planAssembly(shallow, buildAssembly(shallow));
  const backs = plan.filter((b) => b.meta?.run === 1 && b.role === "back").map(planBox);
  assert.ok(backs.length > 0 && backs.every((b) => hi(b, 0) <= 0.909 + 1e-6));
  const carcass = plan.filter((b) => CARCASS.has(b.role));
  assert.deepEqual(triple(assemblyBounds(carcass).size), [0.918, 0.775, 1.236]);
  assert.equal(findUnsupportedBoards(shallow).length, 0);

  // The depth of the first side is the depth of the piece.
  const deeper = setRunDepth(shallow, 0, 70);
  assert.equal(deeper.globals.depth, 70);
  assert.equal(runDepthCm(deeper, 1, columnRuns(deeper)[1]), 40, "a side with its own depth keeps it");
  assert.equal(runDepthCm(setRunDepth(corner, 0, 70), 1, columnRuns(corner)[1]), 70, "a side without its own depth follows the piece");
  assert.equal(setRunDepth(corner, 1, 2).columns[1].depth, 5, "never thinner than 5 cm");
  assert.equal(setRunDepth(corner, 7, 40), corner, "no such side");
});

test("length per side: fits the columns of that side only", () => {
  const corner = fixture("corner-l");
  assert.deepEqual(columnRuns(corner).map((run) => runWidthCm(corner, run)), [91.8, 61.8]);
  const longer = setRunWidth(corner, 1, 80);
  assert.deepEqual(columnRuns(longer).map((run) => runWidthCm(longer, run)), [91.8, 80]);
  assert.equal(longer.columns[0], corner.columns[0]);
  assert.equal(setRunWidth(corner, 1, 61.8), corner, "unchanged length returns the same document");
});

test("plan footprints: an L seen from above", () => {
  const [main, ret] = planFootprints(fixture("corner-l"));
  const r = (f: typeof main) => [f.x0, f.x1, f.z0, f.z1].map(round);
  assert.deepEqual(r(main), [-0.009, 0.909, 0, 0.6]);
  // 60 deep behind the line x = 0.909; one board clear of the fronts of the main side.
  assert.deepEqual(r(ret), [0.309, 0.909, -0.636, -0.018]);
  assert.deepEqual(main.front.map((pt) => round(pt[1])), [0, 0]);
  assert.deepEqual(ret.front.map((pt) => round(pt[0])), [0.309, 0.309]);
  assert.equal(planFootprints(fixture("empty")).length, 1);
});

test("plan shape: straight, L and U from one tap", () => {
  const desk = applyStarter(fixture("empty"), "desk");
  assert.equal(planShape(desk), "straight");
  assert.equal(setPlanShape(desk, "straight"), desk);

  // L: the desk gets a return, a copy of its column, turned at the corner.
  const l = setPlanShape(desk, "l");
  assert.equal(planShape(l), "l");
  assert.equal(l.columns.length, 2);
  assert.deepEqual(l.columns[0], desk.columns[0]);
  assert.equal(l.columns[1].turn, true);
  assert.equal(l.columns[1].width, 60);
  assert.notEqual(l.columns[1].cells[0].id, desk.columns[0].cells[0].id);
  assert.deepEqual(l.columns[1].cells[0].faces, desk.columns[0].cells[0].faces);
  assert.equal(tops(l).length, 2);
  assert.equal(findUnsupportedBoards(l).length, 0);

  // U: the L keeps its two sides; the third goes in front, on the other end.
  const u = setPlanShape(l, "u");
  assert.equal(planShape(u), "u");
  assert.equal(u.columns.length, 3);
  assert.deepEqual(u.columns.map((c) => c.turn === true), [false, true, true]);
  assert.equal(u.columns[1].id, desk.columns[0].id, "the desk is the middle side");
  // The first side ends behind the desk (70 deep), so 60 of it stays in view.
  assert.equal(u.columns[0].width, 130);
  const [arm, mid, far] = planFootprints(u);
  assert.ok(arm.x0 < mid.x0 - 0.5, "the first side reaches in front of the middle one");
  assert.ok(far.x0 < mid.x0 - 0.5, "and so does the third");
  assert.equal(planFootprints(u).length, 3);
  assert.equal(findUnsupportedBoards(u).length, 0);
  const ids = buildAssembly(u).map((b) => b.id);
  assert.equal(new Set(ids).size, ids.length);

  // Back to straight keeps every column; L again adds none.
  const flat = setPlanShape(u, "straight");
  assert.equal(planShape(flat), "straight");
  assert.equal(flat.columns.length, 3);
  assert.ok(flat.columns.every((c) => c.turn === undefined));
  const again = setPlanShape(flat, "l");
  assert.equal(again.columns.length, 3);
  assert.deepEqual(again.columns.map((c) => c.turn === true), [false, false, true]);

  // U straight from one column: a side before and a side after.
  const direct = setPlanShape(desk, "u");
  assert.equal(direct.columns.length, 3);
  assert.equal(direct.columns[1].id, desk.columns[0].id);

  // One corner is an L wherever it is: a side can be several columns long.
  const odd = toggleColumnTurn(flat, flat.columns[1].id);
  assert.equal(planShape(odd), "l");
  assert.equal(setPlanShape(fixture("empty"), "l").columns.length, 0);
});

// ── Doors across columns: a storage band with its own split ────────────────

/** A 130 cm wardrobe: tall door, two doors over drawers, a 43 cm band on top. */
const wardrobe = (): StudioDocument => {
  const door = (id: string, height: number, front: "left" | "right") => ({ id, height, interior: "empty" as const, front });
  const drawers = (id: string) => ({ id, height: 56, interior: "drawer" as const, front: "none" as const, drawerCount: 3 });
  return {
    ...fixture("empty"),
    globals: { depth: 50, thickness: 15, overhang: 0 },
    columns: [
      { id: "A", width: 35.5, cells: [door("a1", 152, "left"), door("a2", 43, "left")] },
      { id: "B", width: 46.5, cells: [drawers("b1"), door("b2", 96, "left"), door("b3", 43, "left")] },
      { id: "C", width: 46.5, cells: [drawers("c1"), door("c2", 96, "right"), door("c3", 43, "right")] },
    ],
  };
};
const doorsAt = (d: StudioDocument, y: number) =>
  buildAssembly(d, "closed")
    .filter((b) => b.role === "door" && lo(b, 1) < y && hi(b, 1) > y)
    .sort((a, b) => a.pos[0] - b.pos[0]);

test("wide doors: two doors over three columns, split where the user says", () => {
  const base = wardrobe();
  assert.equal(doorsAt(base, 1.75).length, 3, "one door per column to begin with");
  assert.equal(wideNeighbor(base, "a2")?.id, "b3");
  assert.equal(wideNeighbor(base, "a1"), null, "the tall door has no block of its height beside it");
  assert.equal(wideNeighbor(base, "b1"), null, "drawers keep their own fronts");
  assert.equal(wideNeighbor(base, "c3"), null, "last column");

  // Join A+B, then B+C: one set of two doors over the whole band.
  const two = toggleWideJoint(base, "a2", "b3");
  assert.equal(wideFrontRows(two).length, 1);
  assert.deepEqual(wideFrontRows(two)[0].cells.map((c) => c.id), ["a2", "b3"]);
  const all = toggleWideJoint(two, "b3", "c3");
  const [row] = wideFrontRows(all);
  assert.deepEqual(row.cells.map((c) => c.id), ["a2", "b3", "c3"]);
  assert.equal(row.widthCm, 127); // 35.5 + 46.5 + 46.5 less one 1.5 board
  assert.deepEqual(wideLeafWidths(row), [63.5, 63.5]);

  const equal = doorsAt(all, 1.75);
  assert.equal(equal.length, 2);
  assert.ok(near(lo(equal[0], 0), lo(doorsAt(base, 1.75)[0], 0)), "starts where the first door started");
  assert.ok(near(hi(equal[1], 0), hi(doorsAt(base, 1.75)[2], 0)), "ends where the last door ended");
  assert.ok(near(equal[0].size[0], 0.632) && near(equal[1].size[0], 0.632)); // 63.5 less the 3 mm reveal
  assert.ok(near(equal[0].size[1], doorsAt(base, 1.75)[0].size[1]));
  assert.deepEqual(equal.map((b) => b.meta?.side), ["left", "right"]);
  // The doors below are untouched.
  assert.equal(doorsAt(all, 1.0).length, 3);

  // An irregular split: the first door 70 cm, the other takes the rest.
  const uneven = setWideFront(all, row.front.id, { first: 70 });
  assert.deepEqual(wideLeafWidths(wideFrontRows(uneven)[0]), [70, 57]);
  const [d1, d2] = doorsAt(uneven, 1.75);
  assert.ok(near(d1.size[0], 0.697) && near(d2.size[0], 0.567));
  // The split falls inside column B: 70 cm is past the A|B joint (35.5) and short of B|C (82).
  assert.ok(hi(d1, 0) > 0.355 && hi(d1, 0) < 0.82);

  // Cut list: two top doors in place of three; nothing else moves.
  const before = cutCounts(base);
  const after = cutCounts(uneven);
  const changed = (m: Map<string, number>, other: Map<string, number>) =>
    [...m].filter(([k, n]) => other.get(k) !== n).map(([k, n]) => `${k} q${n}`).sort();
  // Cut list: the band is one compartment. Out go its three backs, three
  // doors, six short decks and the upper part of the two inner uprights.
  assert.deepEqual(changed(before, after), [
    "back-panel 34x40.7x1.5 q1", "back-panel 45x40.7x1.5 q2",
    "door 33.7x40.4x1.5 q1", "door 44.7x40.4x1.5 q2",
    "horizontal-deck 50x34x1.5 q3", "horizontal-deck 50x45x1.5 q8",
    "vertical-side 50x195x1.5 q4",
  ]);
  // In come one back, two doors, a long floor and a long top, one division
  // under the door split, and the two inner uprights cut under the long floor.
  assert.deepEqual(changed(after, before), [
    "back-panel 127x40.7x1.5 q1",
    "door 56.7x40.4x1.5 q1", "door 69.7x40.4x1.5 q1",
    "horizontal-deck 50x127x1.5 q2", "horizontal-deck 50x34x1.5 q1", "horizontal-deck 50x45x1.5 q4",
    "vertical-side 48.5x40.7x1.5 q1", "vertical-side 50x151.3x1.5 q2", "vertical-side 50x195x1.5 q2",
  ]);
  // The division stands under the split, 70 cm from the inside of the left side.
  const built = buildAssembly(uneven, "closed");
  const [division] = built.filter((b) => b.key?.endsWith("/divider/0"));
  assert.ok(near(division.pos[0], 0.0075 + 0.7));
  assert.ok(near(hi(d1, 0) + 0.003, division.pos[0]), "the first door ends on the division");
  // No upright of the columns below stands inside the band.
  const inBand = built.filter((b) => b.role === "side" && hi(b, 1) > 1.6);
  assert.deepEqual(inBand.map((b) => round(b.pos[0])).sort(), [0, 1.285]);
  assert.equal(findUnsupportedBoards(uneven).length, 0);
  const ids = buildAssembly(uneven).map((b) => b.id);
  assert.equal(new Set(ids).size, ids.length);

  // Door count: 1 to 6. One door has no split; three share what the first leaves.
  const one = setWideFront(uneven, row.front.id, { doors: 1 });
  assert.equal(wideFrontRows(one)[0].front.first, undefined);
  assert.equal(doorsAt(one, 1.75).length, 1);
  assert.equal(buildAssembly(one).filter((b) => b.key?.includes("/divider/")).length, 0);
  assert.equal(buildAssembly(all).filter((b) => b.key?.includes("/divider/")).length, 1);
  const three = setWideFront(uneven, row.front.id, { doors: 3 });
  assert.deepEqual(wideLeafWidths(wideFrontRows(three)[0]), [70, 28.5, 28.5]);
  assert.equal(doorsAt(three, 1.75).length, 3);
  assert.equal(buildAssembly(three).filter((b) => b.key?.includes("/divider/")).length, 2);
  // Shelves go in every compartment, each as wide as its compartment.
  const shelved = { ...uneven, columns: uneven.columns.map((c) => ({ ...c, cells: c.cells.map((x) => (x.height === 43 ? { ...x, interior: "shelf" as const, shelfCount: 1 } : x)) })) };
  const shelves = buildAssembly(shelved).filter((b) => b.key?.includes("/inside/")).sort((a, b) => a.pos[0] - b.pos[0]);
  assert.equal(shelves.length, 2);
  assert.ok(near(shelves[0].size[0], 0.7 - 0.0075) && near(shelves[1].size[0], 0.57 - 0.0075));
  assert.equal(setWideFront(uneven, row.front.id, { doors: 99 }).globals.wideFronts?.[0].doors, 6);
  assert.deepEqual(wideLeafWidths(wideFrontRows(setWideFront(uneven, row.front.id, { first: 500 }))[0]), [122, 5]);
  assert.deepEqual(wideLeafWidths(wideFrontRows(setWideFront(uneven, row.front.id, { first: null }))[0]), [63.5, 63.5]);
  assert.equal(setWideFront(uneven, row.front.id, { first: 70 }), uneven);
  assert.equal(setWideFront(uneven, "nope", { doors: 3 }), uneven);
});

test("wide doors: cut at a joint, undone, and dropped when the blocks stop lining up", () => {
  const base = wardrobe();
  const all = toggleWideJoint(toggleWideJoint(base, "a2", "b3"), "b3", "c3");
  const id = wideFrontRows(all)[0].front.id;

  // A second tap on a joint cuts there. The side left with one block gets its own door back.
  const cut = toggleWideJoint(all, "a2", "b3");
  assert.deepEqual(wideFrontRows(cut).map((r) => r.cells.map((c) => c.id)), [["b3", "c3"]]);
  assert.equal(doorsAt(cut, 1.75).length, 3); // A's own door + two across B and C
  assert.equal(wideFrontRows(toggleWideJoint(cut, "b3", "c3")).length, 0);
  assert.equal(toggleWideJoint(cut, "b3", "c3").globals.wideFronts, undefined);

  // Removing the set gives back one door per block, exactly as before.
  const undone = removeWideFront(all, id);
  assert.deepEqual([...cutCounts(undone)].sort(), [...cutCounts(base)].sort());
  assert.equal(removeWideFront(all, "nope"), all);

  // Blocks that are not neighbors on one level cannot be joined.
  assert.equal(toggleWideJoint(base, "a2", "c3"), base);
  assert.equal(toggleWideJoint(base, "a1", "b2"), base);
  assert.equal(toggleWideJoint(base, "b1", "c1"), base);

  // A set whose blocks no longer line up is ignored, and each block shows its own door again.
  const taller = { ...all, columns: all.columns.map((c) => (c.id === "A" ? { ...c, cells: [c.cells[0], { ...c.cells[1], height: 50 }] } : c)) };
  assert.equal(wideFrontRows(taller).length, 0);
  assert.equal(doorsAt(taller, 1.75).length, 3);
  // The same when one block becomes a hole, turns a corner, or shares a door upward.
  const hole = { ...all, columns: all.columns.map((c) => (c.id === "B" ? { ...c, cells: c.cells.map((x) => (x.id === "b3" ? { ...x, active: false } : x)) } : c)) };
  assert.equal(wideFrontRows(hole).length, 0);
  assert.equal(wideFrontRows(toggleColumnTurn(all, "C")).length, 0);
  assert.equal(wideFrontRows(toggleSpanningFront(all, "B", "b2", "b3")).length, 0);
  // A document without wide doors builds exactly as it always did.
  assert.deepEqual(buildAssembly({ ...base, globals: { ...base.globals, wideFronts: [] } }), buildAssembly(base));
});

test("doors of one block: any block that takes a door can have several", () => {
  const base = wardrobe();
  const leaves = (d: StudioDocument, cellId: string) =>
    buildAssembly(d, "closed").filter((b) => b.role === "door" && b.key?.includes(`/${cellId}/door/`)).sort((a, b) => a.pos[0] - b.pos[0]);
  const dividers = (d: StudioDocument, cellId: string) =>
    buildAssembly(d).filter((b) => b.role === "divider-panel" && b.key?.includes(`/${cellId}/`));

  // Every block with a door takes a set; drawers keep their own fronts.
  for (const id of ["a1", "a2", "b2", "b3", "c2", "c3"]) assert.ok(canSplitDoors(base, id), id);
  assert.equal(canSplitDoors(base, "b1"), false);
  assert.equal(setBlockDoors(base, "b1", 3), base);
  assert.equal(setBlockDoors(base, "a1", 1), base, "one door is the block's own door");

  // Two doors on the tall block alone: one division under the split.
  const [one] = leaves(base, "a1");
  const two = setBlockDoors(base, "a1", 2);
  const row = wideFrontRows(two)[0];
  assert.deepEqual(row.cells.map((c) => c.id), ["a1"]);
  assert.equal(row.widthCm, 34); // 35.5 less one 1.5 board
  assert.deepEqual(blockLeafWidths(two, "a1"), [17, 17]);
  const [l, r] = leaves(two, "a1");
  // The one door kept its 3 mm reveal at the free edge; the pair meets in the middle.
  assert.ok(near(lo(l, 0), lo(one, 0)) && near(hi(r, 0), hi(one, 0) + 0.003), "the pair covers what the one door covered");
  assert.ok(near(l.size[1], one.size[1]));
  assert.deepEqual([l.meta?.side, r.meta?.side], ["left", "right"]);
  const [division] = dividers(two, "a1");
  assert.equal(dividers(two, "a1").length, 1);
  assert.ok(near(division.pos[0], lo(l, 0) + 0.17), "the division stands where the doors meet");
  // The rest of the piece is as it was: same sides, decks and backs, other doors untouched.
  const carcass = (d: StudioDocument) => describeBoxes(buildAssembly(d).filter((b) => CARCASS.has(b.role)));
  assert.deepEqual(carcass(two), carcass(base));
  assert.deepEqual(describeBoxes(leaves(two, "c2")), describeBoxes(leaves(base, "c2")));
  // Its boards carry the block's own keys, so colors and banding follow the block.
  assert.ok(buildAssembly(two).filter((b) => b.key?.includes("/a1/")).every((b) => b.key!.startsWith("A/a1/")));

  // Three doors, the first one as typed; the others share the rest.
  const three = setWideFront(setBlockDoors(two, "a1", 3), row.front.id, { first: 10 });
  assert.deepEqual(blockLeafWidths(three, "a1"), [10, 12, 12]);
  assert.equal(dividers(three, "a1").length, 2);
  // Shelves are built once per bay.
  const shelved = updateCells(three, ["a1"], { interior: "shelf", shelfCount: 2 });
  assert.equal(buildAssembly(shelved).filter((b) => b.role === "shelf" && b.key?.includes("/a1/")).length, 6);
  assert.equal(new Set(buildAssembly(shelved).map((b) => b.id)).size, buildAssembly(shelved).length, "ids stay unique");

  // Back to one door: the set is gone and the block is built as before.
  const back = setBlockDoors(three, "a1", 1);
  assert.equal(back.globals.wideFronts, undefined);
  assert.deepEqual(describeBoxes(buildAssembly(back)), describeBoxes(buildAssembly(base)));
  assert.deepEqual(blockLeafWidths(base, "a1"), null);

  // A block with doors of its own still joins its neighbor: one set over both.
  const joined = toggleWideJoint(setBlockDoors(base, "a2", 3), "a2", "b3");
  assert.deepEqual(wideFrontRows(joined).map((r) => [r.cells.map((c) => c.id).join("+"), r.front.doors]), [["a2+b3", 3]]);
  // Cut apart again, each block goes back to its own door.
  assert.equal(toggleWideJoint(joined, "a2", "b3").globals.wideFronts, undefined);
});
