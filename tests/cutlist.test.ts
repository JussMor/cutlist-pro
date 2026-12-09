/**
 * tests/cutlist.test.ts
 * Safety net for the unified-builder work: the 3D boxes, the cut list and the
 * list preview of each fixture must stay exactly as recorded.
 */
import assert from "node:assert/strict";
import test from "node:test";

import {
  computeDespiece,
  computeDespieceFromBoxes,
  type DespieceResult,
} from "@/lib/studio/despiece";
import {
  isValidStudioTitle,
  normalizeStudioTitle,
} from "@/lib/studio/document";
import {
  COLUMN_DEFAULTS,
  DESK_DEFAULTS,
  DOOR_DEFAULTS,
  columnToBoxes,
  deskToBoxes,
  doorToBoxes,
} from "@/lib/studio/furnitureGeometry";
import {
  assemblyBounds,
  buildAssembly,
  withoutRemovedBoards,
  type Box3D,
} from "@/lib/studio/geometry";
import { convertLegacy, legacyModeOf, migrateStudioDocument } from "@/lib/studio/migrate";
import { buildStudioPreview } from "@/lib/studio/preview";
import { applyStarter } from "@/lib/studio/starters";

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
    });
  });
}

// The three legacy generators. Recorded as they behave today, known defects
// included, so their removal is a deliberate, visible change.
const LEGACY: Record<string, Box3D[]> = {
  "desk-default": deskToBoxes(DESK_DEFAULTS),
  "desk-apron-modesty": deskToBoxes({
    ...DESK_DEFAULTS,
    apron: true,
    modesty: true,
    legInset: 5,
  }),
  "desk-square-legs": deskToBoxes({ ...DESK_DEFAULTS, legType: "square", legThickness: 50 }),
  "door-default": doorToBoxes(DOOR_DEFAULTS),
  "door-casing": doorToBoxes({ ...DOOR_DEFAULTS, tapaMarco: true, midRails: 1 }),
  "column-default": columnToBoxes(COLUMN_DEFAULTS),
  "column-plinth-cap-shelves": columnToBoxes({
    ...COLUMN_DEFAULTS,
    plinth: true,
    cap: true,
    frontContent: "shelves",
  }),
};

for (const [name, boxes] of Object.entries(LEGACY)) {
  test(`legacy: ${name}`, () => {
    expectGolden(`legacy-${name}`, describeAssembly(boxes, computeDespieceFromBoxes(boxes)));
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
  assert.equal(boxes.filter((b) => b.role === "fixed-panel").length, 2, "fixed front and kick board");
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

test("starters: desk, door and column are one tap and plain blocks", () => {
  const desk = applyStarter(blank(), "desk");
  assert.deepEqual(triple(assemblyBounds(buildAssembly(desk)).size), [1.4, 0.75, 0.7]);
  assert.deepEqual(cut(desk), ["vertical-side 70x72.5x1.8 q2", "fixed-panel 70x140x2.5 q1"]);

  // An 82.5 x 203 cm leaf, 40 mm thick, minus the 3 mm reveal.
  assert.deepEqual(cut(applyStarter(blank(), "door")), ["door 82.2x202.7x4 q1"]);

  // Cladding around a 30 x 30 cm pillar: clear space inside is exactly 30 cm wide.
  const column = applyStarter(blank(), "column");
  const sides = buildAssembly(column).filter((b) => b.role === "side");
  assert.equal(sides.length, 2);
  assert.ok(near(Math.max(...sides.map((b) => lo(b, 0))) - Math.min(...sides.map((b) => hi(b, 0))), 0.3));
  assert.deepEqual(cut(column), [
    "vertical-side 31.8x250x1.8 q2",
    "back-panel 30x250x1.8 q1",
    "fixed-panel 29.7x249.7x1.8 q1",
  ]);

  for (const d of [desk, column]) {
    assert.equal(d.schemaVersion, 2);
    assert.equal(d.furnitureMode, undefined);
    assert.equal(d.columns.length, 1);
  }
});

test("migration: a cabinet only loses the mode fields, and it is idempotent", () => {
  const stored = {
    ...fixture("wardrobe-fronts"),
    furnitureMode: "cabinet" as const,
    deskConfig: DESK_DEFAULTS,
    doorConfig: DOOR_DEFAULTS,
    columnConfig: COLUMN_DEFAULTS,
  };
  const once = migrateStudioDocument(stored);
  assert.equal(once.schemaVersion, 2);
  for (const key of ["furnitureMode", "deskConfig", "doorConfig", "columnConfig"]) {
    assert.ok(!(key in once), `${key} is dropped`);
  }
  assert.deepEqual(once.columns, stored.columns);
  assert.deepEqual(computeDespiece(once), computeDespiece(fixture("wardrobe-fronts")));
  assert.equal(migrateStudioDocument(once), once, "second run returns the same object");
});

test("migration: an old desk, door or column project is left as stored until converted", () => {
  const stored = {
    ...fixture("wardrobe-fronts"),
    furnitureMode: "desk" as const,
    deskConfig: { ...DESK_DEFAULTS, width: 160, depth: 60, height: 72 },
    doorConfig: DOOR_DEFAULTS,
    columnConfig: COLUMN_DEFAULTS,
  };
  assert.equal(legacyModeOf(stored), "desk");
  assert.equal(migrateStudioDocument(stored), stored, "untouched");
  assert.equal(buildStudioPreview(stored).kind, "desk", "list thumbnail still shows the desk");

  const converted = convertLegacy(stored);
  assert.equal(legacyModeOf(converted), null);
  assert.equal(converted.furnitureMode, undefined);
  assert.equal(converted.id, stored.id);
  assert.deepEqual(triple(assemblyBounds(buildAssembly(converted)).size), [1.6, 0.72, 0.6]);

  const door = convertLegacy({ ...stored, furnitureMode: "door", doorConfig: { ...DOOR_DEFAULTS, tapaMarco: true } });
  assert.deepEqual(cut(door), [
    "door 82.2x202.7x4 q1",
    "fixed-panel 7x203x1.2 q4",
    "fixed-panel 96.5x7x1.2 q2",
  ]);
});

test("thumbnail preview: switched-off boards and the top are carried", () => {
  const preview = buildStudioPreview(applyStarter(blank(), "desk"));
  assert.equal(preview.kind, "cabinet");
  if (preview.kind !== "cabinet") return;
  assert.equal(preview.top, 2.5);
  assert.equal(preview.columns[0].cells[0].x, "tbk");
  // A plain cabinet preview is unchanged (the golden files check this too).
  assert.ok(!("top" in buildStudioPreview(fixture("wardrobe-fronts"))));
});

test("project names: placeholders are rejected", () => {
  for (const bad of ["", "   ", "untitled", " Untitled ", "SIN TÍTULO", null, 42]) {
    assert.equal(isValidStudioTitle(bad), false, `expected invalid: ${String(bad)}`);
  }
  assert.equal(isValidStudioTitle("Closet principal"), true);
  assert.equal(normalizeStudioTitle("  Closet   principal "), "Closet principal");
});
