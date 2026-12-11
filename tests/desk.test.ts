/**
 * tests/desk.test.ts
 * Desks and vanities seen in the image research
 * (docs/research/desk-vanity-models.md), rebuilt with the parts of the builder:
 * a worktop that keeps its height, blocks that stand on it, pieces hung on the
 * wall.
 */
import assert from "node:assert/strict";
import test from "node:test";

import { findUnsupportedBoards, hangsOnWall } from "@/lib/studio/checks";
import { computeDespiece } from "@/lib/studio/despiece";
import {
  addCell,
  addColumn,
  addDrawerBand,
  createStudioDocument,
  isKneeBlock,
  setSubGrid,
  toggleCellActive,
  toggleSpanColumn,
  isSpanBelowTop,
  spanLevelCm,
  spanLevels,
  stepSpanLevel,
  updateCells,
  updateColumnWidth,
  type StudioDocument,
} from "@/lib/studio/document";
import { buildAssembly, type Box3D } from "@/lib/studio/geometry";
import { applyStarter as applyStarterDefault, deskStarter, kitchenStarter, type StarterKind } from "@/lib/studio/starters";

// These tests measure the rules at 18 mm boards; the starters default to 15 mm.
const applyStarter = (doc: StudioDocument, kind: StarterKind): StudioDocument =>
  kind === "kitchen" ? kitchenStarter(doc, { thickness: 18 })
  : kind === "desk" ? deskStarter(doc, { thickness: 18 })
  : applyStarterDefault(doc, kind);

const blank = (): StudioDocument => ({
  ...createStudioDocument("desk"),
  globals: { depth: 45, thickness: 18, overhang: 0 },
});
const cm = (v: number) => Math.round(v * 1000) / 10;
const lo = (b: Box3D, axis: 0 | 1 | 2) => cm(b.pos[axis] - b.size[axis] / 2);
const hi = (b: Box3D, axis: 0 | 1 | 2) => cm(b.pos[axis] + b.size[axis] / 2);
const cut = (d: StudioDocument) =>
  computeDespiece(d).panels.map((p) => `${p.role} ${p.width}x${p.height}x${p.thickness} q${p.qty}`);
const topOf = (d: StudioDocument) => buildAssembly(d).find((b) => b.role === "top") as Box3D;

test("desk: the top stays at desk height when a block goes above it", () => {
  const desk = applyStarter(blank(), "desk");
  const top = desk.spans![0];
  assert.equal(spanLevelCm(desk, top), 75);
  assert.equal(isSpanBelowTop(desk, top), false);

  // "+" above the desk: open shelves that stand on the top, shallower than it.
  const hutch = addCell(desk, desk.columns[0].id);
  const shelf = hutch.columns[0].cells[1];
  assert.deepEqual([shelf.height, shelf.depth, shelf.front], [40, 25, "none"]);
  assert.equal(isSpanBelowTop(hutch, top), true);

  const board = topOf(hutch);
  assert.deepEqual([lo(board, 1), hi(board, 1)], [72.5, 75], "25 mm top, upper face at 75 cm");
  assert.deepEqual([lo(board, 0), hi(board, 0)], [-0.9, 139.1], "over both legs");
  assert.deepEqual([lo(board, 2), hi(board, 2)], [0, 70], "full depth");

  const boxes = buildAssembly(hutch);
  // Legs end under the top. The shelf block is a box of its own, on the top, against the wall.
  const legs = boxes.filter((b) => b.role === "side" && lo(b, 1) === 0);
  assert.equal(legs.length, 2);
  for (const leg of legs) assert.equal(hi(leg, 1), 72.5);
  const above = boxes.filter((b) => b.role !== "top" && lo(b, 1) >= 75 - 0.01);
  assert.ok(above.length >= 5);
  for (const b of above) assert.ok(lo(b, 2) >= 45 - 0.01, `${b.id} sits at the back`);
  assert.equal(findUnsupportedBoards(hutch).length, 0);

  // Changing the height of the legs moves the top with them.
  const lower = updateCells(hutch, [hutch.columns[0].cells[0].id], { height: 72 });
  assert.equal(hi(topOf(lower), 1), 72);
});

test("desk: a column added beside the top is a drawer pedestal under it", () => {
  const desk = addColumn(applyStarter(blank(), "desk"));
  const pedestal = desk.columns[1].cells[0];
  assert.deepEqual([desk.columns[1].width, pedestal.height, pedestal.interior, pedestal.drawerCount], [40, 75, "drawer", 3]);
  const board = topOf(desk);
  assert.deepEqual([lo(board, 0), hi(board, 0), hi(board, 1)], [-0.9, 179.1, 75], "the top runs over the pedestal");
  const boxes = buildAssembly(desk);
  assert.equal(boxes.filter((b) => b.role === "drawer-front").length, 3);
  // Nothing of the pedestal pokes through the top.
  for (const b of boxes) if (b.role !== "top") assert.ok(hi(b, 1) <= 72.5 + 0.01, b.id);
  assert.equal(findUnsupportedBoards(desk).length, 0);
});

test("desk: a board that crosses the top is cut in two, and the cut list has both parts", () => {
  // Same depth above and below: the column sides run floor to ceiling until the top cuts them.
  const base = applyStarter(blank(), "desk");
  const doc: StudioDocument = {
    ...base,
    columns: base.columns.map((c) => ({
      ...c,
      cells: [...c.cells, { id: "up", height: 60, interior: "shelf" as const, shelfCount: 1, front: "none" as const }],
    })),
  };
  const sides = buildAssembly(doc).filter((b) => b.role === "side");
  assert.deepEqual(
    sides.map((b) => [lo(b, 1), hi(b, 1)]).sort((a, b) => a[0] - b[0]),
    [[0, 72.5], [0, 72.5], [75, 135], [75, 135]],
  );
  assert.equal(new Set(sides.map((b) => b.key)).size, 4, "each part can be hidden on its own");
  const list = cut(doc);
  assert.ok(list.includes("vertical-side 70x72.5x1.8 q2"));
  assert.ok(list.includes("vertical-side 70x60x1.8 q2"));
  // The back of the upper block reaches down to the top: no slit over the work surface.
  const back = buildAssembly(doc).find((b) => b.role === "back") as Box3D;
  assert.equal(lo(back, 1), 75);
  assert.equal(findUnsupportedBoards(doc).length, 0);
});

test("desk: the top moves block by block and stays tied to the block it sits on", () => {
  const base = applyStarter(blank(), "desk");
  const doc = addCell(base, base.columns[0].id);
  const top = doc.spans![0];
  assert.deepEqual(spanLevels(doc, top).map((l) => l.at), [75, 115]);
  const up = stepSpanLevel(doc, top.id, 1);
  assert.equal(spanLevelCm(up, up.spans![0]), 115);
  assert.equal(isSpanBelowTop(up, up.spans![0]), false);
  const down = stepSpanLevel(up, top.id, -1);
  assert.equal(spanLevelCm(down, down.spans![0]), 75);
  assert.equal(spanLevelCm(stepSpanLevel(down, top.id, -1), down.spans![0]), 75, "stops at the lowest block");
});

test("desk between towers: the top stops at a side that goes on up", () => {
  // Study nook: a desk zone with a tower beside it; the top covers the desk zone only.
  const base = applyStarter(blank(), "desk");
  const legs = base.columns[0].cells[0];
  const doc: StudioDocument = {
    ...base,
    columns: [
      base.columns[0],
      {
        id: "tower",
        width: 45,
        cells: [
          { id: "t1", height: 75, interior: "shelf", shelfCount: 1, front: "left" },
          { id: "t2", height: 140, interior: "shelf", shelfCount: 3, front: "none" },
        ],
      },
    ],
    spans: base.spans!.map((s) => ({ ...s, onCellId: legs.id, toColumnId: base.columns[0].id })),
  };
  const board = topOf(doc);
  // Left end: over the leg. Right end: against the inner face of the tower side.
  assert.deepEqual([lo(board, 0), hi(board, 0)], [-0.9, 137.3]);
  const towerSide = buildAssembly(doc).find((b) => b.role === "side" && Math.abs(cm(b.pos[0]) - 138.2) < 0.01) as Box3D;
  assert.deepEqual([lo(towerSide, 1), hi(towerSide, 1)], [0, 215], "the tower side is not cut");
  assert.equal(findUnsupportedBoards(doc).length, 0);
});

test("vanity: pedestals, knee space with a drawer under the top, mirror panel and organizer on the top", () => {
  const doc: StudioDocument = {
    ...blank(),
    globals: { depth: 45, thickness: 18, overhang: 0 },
    columns: [
      { id: "L", width: 35, cells: [
        { id: "l1", height: 75, interior: "drawer", drawerCount: 4, front: "none" },
        // Organizer: a small drawer box on the top, narrower than the pedestal under it.
        { id: "l2", height: 20, interior: "drawer", drawerCount: 2, front: "none", depth: 20, width: 25 },
      ] },
      { id: "M", width: 70, cells: [
        { id: "m0", height: 63, active: false },
        { id: "m1", height: 12, interior: "drawer", drawerCount: 1, front: "none" },
        // Mirror panel: a block that keeps only its back board.
        { id: "m2", height: 90, interior: "empty", front: "none", faces: { left: false, right: false, top: false, bottom: false } },
      ] },
      { id: "R", width: 35, cells: [{ id: "r1", height: 75, interior: "drawer", drawerCount: 4, front: "none" }] },
    ],
    spans: [{ id: "top", kind: "top", thickness: 25, onCellId: "l1" }],
  };
  const boxes = buildAssembly(doc);
  const board = boxes.find((b) => b.role === "top") as Box3D;
  assert.deepEqual([lo(board, 0), hi(board, 0), hi(board, 1)], [-0.9, 140.9, 75]);
  assert.equal(boxes.filter((b) => b.role === "drawer-front").length, 4 + 1 + 4 + 2);
  const mirror = boxes.find((b) => b.role === "back" && lo(b, 1) >= 75 - 0.01 && hi(b, 1) > 150) as Box3D;
  assert.ok(mirror, "the mirror panel stands on the top");
  assert.equal(lo(mirror, 1), 75);
  assert.equal(findUnsupportedBoards(doc).length, 0);
  assert.ok(cut(doc).some((row) => row.startsWith("fixed-panel 45x141.8x2.5")), "one top across the three columns");
});

test("floating desk: held by the wall by default, unsupported when it stands free", () => {
  const free: StudioDocument = {
    ...blank(),
    columns: [{ id: "A", width: 120, cells: [
      { id: "a0", height: 70, active: false },
      { id: "a1", height: 12, interior: "drawer", drawerCount: 1, front: "none" },
      { id: "a2", height: 40, active: false },
      // A shelf on the wall above the desk: a block that keeps only its bottom board.
      { id: "a3", height: 5, interior: "empty", front: "none", depth: 20, faces: { left: false, right: false, top: false, back: false } },
    ] }],
  };
  free.globals = { ...free.globals, wallMounted: false };
  assert.ok(findUnsupportedBoards(free).length >= 5);
  assert.equal(hangsOnWall(free), false);
  // No mark at all: pieces are fixed to the wall by default.
  const { wallMounted: _unset, ...plain } = free.globals;
  const hung: StudioDocument = { ...free, globals: plain };
  assert.equal(findUnsupportedBoards(hung).length, 0);
  assert.equal(hangsOnWall(hung), true);

  // A piece that stands on the floor is not "hung", whatever the mark says.
  const desk = applyStarter(blank(), "desk");
  assert.equal(hangsOnWall({ ...desk, globals: { ...desk.globals, wallMounted: true } }), false);

  // The wall holds only what reaches it: a board out in front still floats.
  const front: StudioDocument = {
    ...hung,
    columns: [{ id: "A", width: 120, cells: [
      { id: "a0", height: 70, active: false },
      { id: "a1", height: 12, interior: "empty", front: "none", faces: { left: false, right: false, top: false, back: false } },
    ] }],
    manualPanels: [],
  };
  assert.equal(findUnsupportedBoards(front).length, 0, "a deck as deep as the piece reaches the wall");
});

test("study nook of the photo, built with the same steps as in the editor", () => {
  // 1. Escritorio. 2. Drawers on the legs block: they go under the top, split in two.
  let doc = applyStarter(blank(), "desk");
  const A = doc.columns[0].id;
  const knee = doc.columns[0].cells[0].id;
  assert.ok(isKneeBlock(doc, knee));
  const banded = addDrawerBand(doc, knee);
  doc = banded.doc;
  const band = banded.cellId as string;
  assert.deepEqual(doc.columns[0].cells.map((c) => c.height), [63, 12]);
  assert.equal(doc.spans![0].onCellId, band, "the top moves onto the drawers");
  doc = setSubGrid(doc, band, 2, 1);
  doc = updateColumnWidth(doc, [A], 180);
  // 3. Knee space: a void. The desk hangs between the wall and the tower.
  doc = toggleCellActive(doc, knee);
  // 4. Open work zone, shelf niche, upper cabinet with four doors.
  const above = (patch: Parameters<typeof updateCells>[2], voided = false) => {
    doc = addCell(doc, A);
    const id = doc.columns[0].cells[doc.columns[0].cells.length - 1].id;
    doc = updateCells(doc, [id], patch);
    if (voided) doc = toggleCellActive(doc, id);
    return id;
  };
  above({ height: 45 }, true);
  above({ height: 28, depth: 30 });
  const upper = above({ height: 70, depth: 35, front: "double" });
  doc = setSubGrid(doc, upper, 4, 1);
  // 5. Tower: the pedestal becomes a door cabinet, open shelves stand on it.
  doc = addColumn(doc);
  const B = doc.columns[1].id;
  doc = updateCells(doc, [doc.columns[1].cells[0].id], { interior: "shelf", shelfCount: 1, front: "left" });
  doc = updateColumnWidth(doc, [B], 45);
  doc = addCell(doc, B);
  doc = updateCells(doc, [doc.columns[1].cells[1].id], { height: 143, depth: undefined, interior: "shelf", shelfCount: 3 });

  const boxes = buildAssembly(doc, "closed");
  const count = (role: string) => boxes.filter((b) => b.role === role).length;
  assert.equal(count("drawer-front"), 2, "two drawers side by side");
  const fronts = boxes.filter((b) => b.role === "drawer-front").sort((a, b) => a.pos[0] - b.pos[0]);
  assert.ok(hi(fronts[0], 0) < lo(fronts[1], 0), "with the divider between them");
  assert.equal(count("door"), 4 + 1, "four doors up, one on the tower");
  const upperDoors = boxes.filter((b) => b.role === "door" && lo(b, 1) > 140).sort((a, b) => a.pos[0] - b.pos[0]);
  assert.equal(upperDoors.length, 4);
  for (let i = 1; i < 4; i += 1) assert.ok(lo(upperDoors[i], 0) >= hi(upperDoors[i - 1], 0) - 0.01);
  // Both columns end at the same height, and nothing hangs in the air: the tower holds it.
  const tops = doc.columns.map((c) => c.cells.reduce((y, cell) => y + cell.height, 0));
  assert.deepEqual(tops, [218, 218]);
  assert.equal(findUnsupportedBoards(doc).length, 0);
  // The top runs through the tower at desk height.
  const board = topOf(doc);
  assert.equal(hi(board, 1), 75);
  assert.ok(hi(board, 0) > 180);
  assert.ok(cut(doc).length > 10);

  // "Cubre": take the tower out and the top ends at the tower's side.
  const top = doc.spans![0];
  const stopped = toggleSpanColumn(doc, top.id, 1);
  assert.equal(stopped.spans![0].toColumnId, A);
  assert.ok(hi(topOf(stopped), 0) < hi(board, 0) - 40);
  assert.equal(findUnsupportedBoards(stopped).length, 0);
  // The column of the block the top sits on cannot be taken out.
  assert.equal(toggleSpanColumn(stopped, top.id, 0), stopped);
  assert.equal(toggleSpanColumn(stopped, top.id, 1).spans![0].toColumnId, undefined);
});

test("split blocks: drawers in every part, one door per part from three parts on", () => {
  const doc: StudioDocument = {
    ...blank(),
    columns: [{ id: "A", width: 120, cells: [
      { id: "a1", height: 40, interior: "drawer", drawerCount: 2, front: "none" },
      { id: "a2", height: 60, interior: "empty", front: "double" },
    ] }],
  };
  const drawers = (d: StudioDocument) => buildAssembly(d).filter((b) => b.role === "drawer-front").length;
  const doors = (d: StudioDocument) => buildAssembly(d).filter((b) => b.role === "door").length;
  assert.equal(drawers(doc), 2);
  assert.equal(drawers(setSubGrid(doc, "a1", 3, 1)), 6, "two drawers in each of three parts");
  const emptied = setSubGrid(doc, "a1", 3, 1);
  emptied.columns[0].cells[0].subgrid!.cells[0].active = false;
  assert.equal(drawers(emptied), 4, "an emptied part holds none");
  // Doors: two leaves up to two parts (as before), one per part from three.
  assert.equal(doors(doc), 2);
  assert.equal(doors(setSubGrid(doc, "a2", 2, 1)), 2);
  assert.equal(doors(setSubGrid(doc, "a2", 3, 1)), 3);
  assert.equal(doors(setSubGrid(doc, "a2", 4, 1)), 4);
  const ids = buildAssembly(setSubGrid(setSubGrid(doc, "a1", 3, 1), "a2", 4, 1)).map((b) => b.id);
  assert.equal(new Set(ids).size, ids.length, "every board has its own id");
});

test("drawers under the top only apply to the knee block of a desk", () => {
  const desk = applyStarter(blank(), "desk");
  const pedestal = addColumn(desk);
  assert.equal(isKneeBlock(pedestal, pedestal.columns[1].cells[0].id), false);
  assert.equal(addDrawerBand(pedestal, pedestal.columns[1].cells[0].id).cellId, null);
  // A cabinet has no worktop: nothing changes.
  const cabinet: StudioDocument = { ...blank(), columns: [{ id: "A", width: 60, cells: [{ id: "a", height: 80, interior: "shelf", front: "none" }] }] };
  assert.equal(addDrawerBand(cabinet, "a").doc, cabinet);
  // The band has a floor: the knee block gets its top board back.
  const banded = addDrawerBand(desk, desk.columns[0].cells[0].id).doc;
  const decks = buildAssembly(banded).filter((b) => b.role === "deck");
  assert.ok(decks.some((b) => Math.abs(hi(b, 1) - 63.9) < 0.11 || Math.abs(lo(b, 1) - 62.1) < 0.11), "a board between the knee space and the drawers");
  assert.equal(findUnsupportedBoards(banded).length, 0);
});

