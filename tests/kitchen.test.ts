/**
 * tests/kitchen.test.ts
 * A melamine kitchen from the "Cocina" starter: base cabinets on a toe kick
 * under one countertop, free wall, upper cabinets hung on the wall. Ends with
 * the U kitchen of the owner's photo, built with the steps of the editor.
 */
import assert from "node:assert/strict";
import test from "node:test";

import { findUnsupportedBoards, hangsOnWall } from "@/lib/studio/checks";
import { computeDespiece } from "@/lib/studio/despiece";
import {
  addColumn,
  canSplitDoors,
  createStudioDocument,
  deleteCells,
  planShape,
  setBlockDoors,
  setWideFront,
  spanLevelCm,
  toggleColumnTurn,
  updateCells,
  updateColumnWidth,
  wideFrontRows,
  type StudioDocument,
} from "@/lib/studio/document";
import { assemblyBounds, blockLeafWidths, buildAssembly, expandAssembly, planAssembly, type Box3D } from "@/lib/studio/geometry";
import { documentToSpec, specToDocument } from "@/lib/mcp/spec";
import { applyStarter as applyStarterDefault, deskStarter, kitchenStarter, type StarterKind } from "@/lib/studio/starters";

// These tests measure the rules at 18 mm boards; the starters default to 15 mm.
const applyStarter = (doc: StudioDocument, kind: StarterKind): StudioDocument =>
  kind === "kitchen" ? kitchenStarter(doc, { thickness: 18 })
  : kind === "desk" ? deskStarter(doc, { thickness: 18 })
  : applyStarterDefault(doc, kind);

const blank = (): StudioDocument => createStudioDocument("kitchen");
const cm = (v: number) => Math.round(v * 1000) / 10;
const lo = (b: Box3D, axis: 0 | 1 | 2) => cm(b.pos[axis] - b.size[axis] / 2);
const hi = (b: Box3D, axis: 0 | 1 | 2) => cm(b.pos[axis] + b.size[axis] / 2);
const of = (doc: StudioDocument, cellId: string) =>
  buildAssembly(doc).filter((b) => b.key?.includes(`/${cellId}/`));

test("Cocina: one module is a base on a toe kick, a countertop, free wall and a hung upper", () => {
  const doc = applyStarter(blank(), "kitchen");
  const [base, splash, upper] = doc.columns[0].cells;
  assert.deepEqual(doc.columns[0].cells.map((c) => c.height), [80, 60, 70]);
  assert.equal(splash.active, false);
  assert.equal(upper.depth, 35);
  assert.equal(spanLevelCm(doc, doc.spans![0]), 80);

  const boxes = buildAssembly(doc);
  const top = boxes.find((b) => b.role === "top") as Box3D;
  assert.deepEqual([lo(top, 1), hi(top, 1)], [86.2, 90], "38 mm countertop, upper face 90 cm from the floor");
  assert.deepEqual([lo(top, 0), hi(top, 0)], [-2.9, 62.9], "2 cm over each end");
  const kick = boxes.find((b) => b.key?.endsWith("/kick")) as Box3D;
  assert.deepEqual([lo(kick, 1), hi(kick, 1)], [0, 10]);
  // The base stops under the countertop; the upper hangs at 150 cm, back-flush.
  const legs = boxes.filter((b) => b.role === "side" && lo(b, 1) === 10);
  assert.equal(legs.length, 2);
  for (const b of legs) assert.equal(hi(b, 1), 86.2);
  assert.equal(of(doc, base.id).filter((b) => b.role === "door").length, 1);
  const hung = of(doc, upper.id).filter((b) => b.role === "side");
  assert.deepEqual([lo(hung[0], 1), hi(hung[0], 1)], [150, 220]);
  assert.deepEqual([lo(hung[0], 2), hi(hung[0], 2)], [23, 58]);
  assert.ok(hangsOnWall(doc));
  assert.equal(findUnsupportedBoards(doc).length, 0);
});

test("Cocina: + beside repeats the module; beside a desk it stays a pedestal", () => {
  const one = applyStarter(blank(), "kitchen");
  const two = addColumn(one);
  assert.equal(two.columns.length, 2);
  assert.deepEqual(two.columns[1].cells.map((c) => [c.height, c.active !== false, c.depth]), [[80, true, undefined], [60, false, undefined], [70, true, 35]]);
  const ids = two.columns.flatMap((c) => c.cells.map((cell) => cell.id));
  assert.equal(new Set(ids).size, ids.length);
  // One countertop and one toe kick run along both.
  const boxes = buildAssembly(two);
  const top = boxes.filter((b) => b.role === "top");
  assert.equal(top.length, 1);
  assert.deepEqual([lo(top[0], 0), hi(top[0], 0)], [-2.9, 122.9]);
  assert.equal(findUnsupportedBoards(two).length, 0);
  // A new module at the start copies the first one.
  assert.equal(addColumn(two, 0).columns[0].cells.length, 3);

  const desk = addColumn(applyStarter(blank(), "desk"));
  assert.deepEqual(desk.columns[1].cells.map((c) => [c.interior, c.drawerCount]), [["drawer", 3]]);
});

/** The U kitchen of the owner's photo, built with the same steps as in the editor. */
function uKitchen(): StudioDocument {
  // Cocina, then "+" eight times: nine modules.
  let doc = applyStarter(blank(), "kitchen");
  for (let i = 0; i < 8; i += 1) doc = addColumn(doc);
  const col = (i: number) => doc.columns[i];
  const cell = (i: number, row: number) => col(i).cells[row].id;
  // Left side: two drawer units and the blind corner.
  doc = updateCells(doc, [cell(0, 0), cell(1, 0)], { interior: "drawer", drawerCount: 2, front: "none" });
  doc = updateColumnWidth(doc, [col(2).id], 78);
  // Back wall: door, drawers under the hob, door, blind corner.
  doc = toggleColumnTurn(doc, col(3).id);
  doc = updateColumnWidth(doc, [col(3).id, col(5).id], 45);
  doc = updateColumnWidth(doc, [col(4).id], 80);
  doc = updateCells(doc, [cell(4, 0)], { interior: "drawer", drawerCount: 2, front: "none" });
  doc = updateCells(doc, [cell(4, 2)], { front: "double" });
  doc = updateColumnWidth(doc, [col(6).id], 78);
  // Right side, under the window: sink doors, no uppers.
  doc = toggleColumnTurn(doc, col(7).id);
  doc = updateColumnWidth(doc, [col(7).id], 80);
  doc = updateCells(doc, [cell(7, 0)], { front: "double" });
  return deleteCells(doc, [cell(7, 1), cell(7, 2), cell(8, 1), cell(8, 2)]);
}

test("U kitchen of the photo, built with the same steps as in the editor", () => {
  const doc = uKitchen();
  const col = (i: number) => doc.columns[i];
  const cell = (i: number, row: number) => col(i).cells[row].id;

  assert.equal(planShape(doc), "u", "two corners are a U, however long the sides");
  assert.equal(findUnsupportedBoards(doc).length, 0);

  const boxes = buildAssembly(doc);
  const tops = boxes.filter((b) => b.role === "top");
  // The 251.6 cm side does not fit a 244 cm sheet: its countertop is two boards,
  // joined over a side.
  assert.equal(tops.length, 4, "one countertop board per side, the long side in two");
  for (const b of tops) assert.equal(hi(b, 1), 90);
  assert.equal(boxes.filter((b) => b.key?.includes("/kick")).length, 4, "the kick board of the long side in two as well");
  assert.equal(boxes.filter((b) => b.role === "drawer-front").length, 6);

  // Upper cabinets meet at the corner: the first upper of the back wall runs
  // on 23 cm, the space in front of the 35 cm uppers of the left side.
  const firstUpper = of(doc, cell(3, 2)).filter((b) => b.role === "side").sort((a, b) => a.pos[0] - b.pos[0]);
  const baseSide = boxes.find((b) => b.id === "r1:side-0-m0-s1") as Box3D;
  assert.equal(Math.round((lo(baseSide, 0) - lo(firstUpper[0], 0)) * 10) / 10, 23);
  // In plan: its outer face stops one door thickness short of those uppers' boxes.
  const plan = planAssembly(doc, boxes);
  const at = (id: string) => plan.find((b) => b.id === id) as Box3D;
  const leftUpperSide = at(of(doc, cell(2, 2)).filter((b) => b.role === "side")[0].id);
  const reachSide = at(firstUpper[0].id);
  const leftUpperFront = cm(leftUpperSide.pos[2] - leftUpperSide.size[2] / 2);
  // The reach side is turned a quarter: its thickness lies along z in plan.
  const reachFace = cm(reachSide.pos[2] + reachSide.size[0] / 2);
  assert.equal(Math.round((leftUpperFront - reachFace) * 10) / 10, 1.8);
  // No holes at the corners: the last module of a side stands behind the next
  // side, and its door covers the 20 cm left in view, hinged on that side.
  for (const blind of [cell(2, 0), cell(6, 0)]) {
    const doors = of(doc, blind).filter((b) => b.role === "door");
    assert.equal(doors.length, 1);
    assert.equal(cm(doors[0].size[0]), 19.7);
    assert.equal(doors[0].meta?.side, "left");
  }
  // Up there the next side is 35 cm deep: 42 cm of the inside of the left side's last upper stay in view.
  assert.equal(cm(of(doc, cell(2, 2)).filter((b) => b.role === "door")[0].size[0]), 41.8);
  // Nothing hangs on the right wall: the back wall's last upper keeps its whole door.
  assert.equal(cm(of(doc, cell(6, 2)).filter((b) => b.role === "door")[0].size[0]), 75);

  // The cut list carries the wider corner upper and the three countertop boards.
  const cut = computeDespiece(doc).panels.map((p) => `${p.role} ${p.width}x${p.height}x${p.thickness} q${p.qty}`);
  assert.ok(cut.some((p) => /^fixed-panel 60x.*x3\.8 /.test(p)), "countertop boards, 58 + 2 cm deep");
  assert.ok(cut.some((p) => p.startsWith("horizontal-deck 35x65.3x1.8")), "corner upper: 23 cm wider than its 45 cm column");
  assert.ok(cut.length > 20);

  // Read by an assistant and sent back unchanged, it is the same kitchen.
  const { spec, notes } = documentToSpec(doc);
  const again = specToDocument(doc.title, spec, []).doc;
  const rows = (d: StudioDocument) => computeDespiece(d).panels.map((p) => `${p.role} ${p.width}x${p.height}x${p.thickness} q${p.qty}`).sort();
  assert.deepEqual(rows(again), rows(doc), `notes: ${notes.join("; ")}`);
});

test("corner module too thin to open gets a filler strip; an open front stays open", () => {
  // Two 60 cm modules and a corner: 2 cm of the first stay in view beside the 58 cm side.
  let doc = addColumn(applyStarter(blank(), "kitchen"));
  doc = toggleColumnTurn(doc, doc.columns[1].id);
  const first = doc.columns[0].cells[0].id;
  const fronts = of(doc, first).filter((b) => b.role === "door" || b.role === "fixed-panel");
  assert.deepEqual(fronts.map((b) => [b.role, cm(b.size[0])]), [["fixed-panel", 1.7]]);
  // Drawers there cannot be pulled: the box stays, the strip closes it.
  const drawers = updateCells(doc, [first], { interior: "drawer", drawerCount: 3, front: "none" });
  assert.equal(of(drawers, first).filter((b) => b.role.startsWith("drawer")).length, 0);
  assert.equal(of(drawers, first).filter((b) => b.role === "fixed-panel").length, 1);
  // With room to pull, drawers keep to the part in view.
  const wide = updateColumnWidth(drawers, [drawers.columns[0].id], 100);
  const pulled = of(wide, first).filter((b) => b.role === "drawer-front");
  assert.deepEqual(pulled.map((b) => cm(b.size[0])), [41.7, 41.7, 41.7]);
  // "Ninguna" is the owner's choice: no board is added.
  const open = updateCells(doc, [first], { front: "none" });
  assert.equal(of(open, first).filter((b) => b.role === "door" || b.role === "fixed-panel").length, 0);
  // Straight again, the door is whole.
  const straight = toggleColumnTurn(doc, doc.columns[1].id);
  assert.equal(cm(of(straight, first).filter((b) => b.role === "door")[0].size[0]), 57.9);
});

test("Cocina: an upper cabinet, a block with its own depth, takes doors split where the user says", () => {
  const kitchen = applyStarter(blank(), "kitchen");
  const wide = updateColumnWidth(kitchen, [kitchen.columns[0].id], 90);
  const upper = wide.columns[0].cells[2];
  assert.equal(upper.depth, 35);
  assert.ok(canSplitDoors(wide, upper.id), "own depth is no reason to refuse");
  assert.equal(canSplitDoors(wide, wide.columns[0].cells[1].id), false, "free wall takes no door");

  const doors = (d: StudioDocument) => of(d, upper.id).filter((b) => b.role === "door").sort((a, b) => a.pos[0] - b.pos[0]);
  const [one] = doors(wide);
  const three = setBlockDoors(wide, upper.id, 3);
  const leaves = doors(three);
  assert.equal(leaves.length, 3);
  assert.deepEqual(blockLeafWidths(three, upper.id), [29.4, 29.4, 29.4]); // the 88.2 cm opening of the box, in three
  assert.deepEqual([lo(leaves[0], 0), hi(leaves[2], 0)], [lo(one, 0), hi(one, 0) + 0.3]); // the one door kept a 3 mm reveal
  assert.deepEqual(leaves.map((b) => [lo(b, 2), hi(b, 2)]), leaves.map(() => [lo(one, 2), hi(one, 2)]), "on the face of the shallow box");
  const divisions = of(three, upper.id).filter((b) => b.role === "divider-panel");
  assert.equal(divisions.length, 2);
  assert.ok(divisions.every((b) => hi(b, 2) <= 58 && lo(b, 2) >= 58 - 35), "inside the 35 cm box");
  // The cut list gains two divisions, two doors, and a shelf in each new bay.
  const qty = (d: StudioDocument) => computeDespiece(d).panels.reduce((n, p) => n + p.qty, 0);
  assert.equal(qty(three), qty(wide) + 6);

  const first = setWideFront(three, wideFrontRows(three)[0].front.id, { first: 40 });
  assert.deepEqual(blockLeafWidths(first, upper.id), [40, 24.1, 24.1]);
});

test("exploded view: boards leave from one reference and never cross, at the end or on the way", () => {
  // The space a board takes in the room; a quarter turn swaps width and depth.
  const space = (b: Box3D) => {
    const turned = Math.abs(Math.round((b.yaw ?? 0) / (Math.PI / 2))) % 2 === 1;
    const size = turned ? [b.size[2], b.size[1], b.size[0]] : b.size;
    return [0, 1, 2].map((a) => [b.pos[a] - size[a] / 2, b.pos[a] + size[a] / 2]);
  };
  // Pairs of boards that run into each other by more than a millimeter.
  const crossing = (boxes: Box3D[]) => {
    const spaces = boxes.map(space);
    const pairs: string[] = [];
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        if ([0, 1, 2].every((a) => spaces[i][a][0] < spaces[j][a][1] - 0.001 && spaces[j][a][0] < spaces[i][a][1] - 0.001)) {
          pairs.push(`${boxes[i].id} x ${boxes[j].id}`);
        }
      }
    }
    return pairs;
  };

  const doc = uKitchen();
  const built = planAssembly(doc, buildAssembly(doc, "closed"));
  const as = crossing(built);
  for (const factor of [0.25, 0.5, 1]) {
    const apart = expandAssembly(built, factor);
    assert.deepEqual(crossing(apart).filter((pair) => !as.includes(pair)), [], `no new crossing at ${factor}`);
  }
  const apart = expandAssembly(built);
  // Drawers aside (their boards travel together), nothing touches anything.
  const loose = apart.filter((b) => !b.role.startsWith("drawer"));
  assert.deepEqual(crossing(loose), []);

  // The reference: the middle of the piece, on the floor.
  const before = assemblyBounds(built);
  const after = assemblyBounds(apart);
  assert.ok(after.min[1] >= before.min[1], "nothing goes under the floor");
  assert.ok(after.size.every((v, a) => v > before.size[a]), "bigger on every axis");
  for (const [i, b] of built.entries()) {
    if (b.role.startsWith("drawer")) continue;
    // Each board moves along the line from the reference through its own middle.
    const ref = [before.center[0], before.min[1], before.center[2]];
    const ratio = [0.5, 0.4, 0.5];
    for (const a of [0, 1, 2]) {
      assert.ok(Math.abs(apart[i].pos[a] - b.pos[a] - (b.pos[a] - ref[a]) * ratio[a]) < 1e-9, `${b.id} axis ${a}`);
    }
  }
  // A drawer keeps its shape: its boards move by one and the same step.
  const first = built.find((b) => b.role.startsWith("drawer"))!;
  const same = (b: Box3D) =>
    b.role.startsWith("drawer") && (["run", "column", "cell", "drawer"] as const).every((k) => b.meta?.[k] === first.meta?.[k]);
  const drawer = built.map((b, i) => [b, apart[i]] as const).filter(([b]) => same(b));
  assert.ok(drawer.length >= 4);
  const step = (pair: readonly [Box3D, Box3D]) => [0, 1, 2].map((a) => Math.round((pair[1].pos[a] - pair[0].pos[a]) * 1e6));
  for (const pair of drawer) assert.deepEqual(step(pair), step(drawer[0]));
  // As built comes back untouched.
  assert.deepEqual(expandAssembly(built, 0).map((b) => b.pos), built.map((b) => b.pos));
});
