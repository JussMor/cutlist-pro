/**
 * tests/accuracy.test.ts
 * What is cut must fit: no board inside another, shelves stopping at the back,
 * cabinets next to a gap keeping their height, drawer boxes under a top, banded
 * edges that follow the grain, and warnings for a wrong sheet or short stock.
 */
import assert from "node:assert/strict";
import test from "node:test";

import { computeBandingLengthCm } from "@/lib/optimizer/guillotine-helpers";
import { optimizeGuillotine } from "@/lib/optimizer/guillotine";
import { specToDocument, type DesignSpec } from "@/lib/mcp/spec";
import {
  buildCutPlan,
  sheetThicknessMm,
  stockShortfalls,
  thicknessMismatches,
} from "@/lib/studio/cutplan";
import { computeDespiece } from "@/lib/studio/despiece";
import { DEFAULT_CUT_SETUP, type StudioDocument } from "@/lib/studio/document";
import { buildAssembly, type Box3D } from "@/lib/studio/geometry";
import { applyStarter, columnStarter, deskStarter, doorStarter, kitchenStarter } from "@/lib/studio/starters";
import { createStudioDocument } from "@/lib/studio/document";
import type { StockSheet } from "@/lib/domain/types";

import { GRID_FIXTURES } from "./fixtures";
import { boardsInsideEachOther } from "./overlaps";

const cm = (m: number) => Math.round(m * 1000) / 10;
const lo = (b: Box3D, ax: number) => b.pos[ax] - b.size[ax] / 2;
const hi = (b: Box3D, ax: number) => b.pos[ax] + b.size[ax] / 2;

const SHEETS: StockSheet[] = [
  { odooId: 1, name: "MELAMINA BLANCO 15mm", qty: 2.5, pricePerSheet: 50, L: 244, W: 122, material: "TABLEROS / MELAMINA" },
  { odooId: 2, name: "MELAMINA ROBLE", qty: 10, pricePerSheet: 90, L: 244, W: 122, material: "TABLEROS / MELAMINA" },
  { odooId: 3, name: "MDF 4mm", qty: 10, pricePerSheet: 20, L: 244, W: 122, material: "TABLEROS / MDF" },
];

// The L kitchen of the owner's photo, as the assistant wrote it.
const L_KITCHEN: DesignSpec = {
  depth_cm: 60,
  thickness_mm: 15,
  columns: [
    { width_cm: 75, blocks: [{ height_cm: 185, inside: "gap" }, { height_cm: 45, inside: "shelves", door: "flip-up", shelves: 0 }] },
    { width_cm: 60, blocks: [{ height_cm: 35, inside: "drawers", drawers: 1 }, { height_cm: 60, inside: "gap" }, { height_cm: 40, inside: "gap" }, { height_cm: 95, inside: "shelves", door: "left", shelves: 2 }] },
    { width_cm: 60, blocks: [{ height_cm: 85, inside: "drawers", drawers: 2 }, { height_cm: 55, inside: "gap" }, { height_cm: 90, inside: "shelves", door: "left", shelves: 2 }] },
    { width_cm: 45, blocks: [{ height_cm: 85, inside: "shelves", door: "right", shelves: 1 }, { height_cm: 55, inside: "gap" }, { height_cm: 90, inside: "shelves", door: "right", shelves: 2 }] },
    { width_cm: 45, corner_before: true, blocks: [{ height_cm: 85, inside: "drawers", drawers: 2 }] },
    { width_cm: 80, blocks: [{ height_cm: 85, inside: "empty", door: "double" }] },
  ],
};
const lKitchen = () => specToDocument("Cocina en L", L_KITCHEN, []).doc;

test("no board is cut to sit inside another, in every fixture and both kitchens", () => {
  const blank = () => createStudioDocument();
  const starters = [applyStarter(blank(), "cabinet"), deskStarter(blank()), doorStarter(blank()), kitchenStarter(blank()), columnStarter(blank())];
  const docs: StudioDocument[] = [...GRID_FIXTURES, ...starters, lKitchen()];
  for (const doc of docs) {
    for (const state of ["closed", "open"] as const) {
      assert.deepEqual(boardsInsideEachOther(buildAssembly(doc, state)), [], `${doc.id} (${state})`);
    }
  }
});

test("no board is bigger than the sheet: long ones come in pieces joined over a side", () => {
  const sheet = (doc: StudioDocument) => [doc.cutSetup?.sheetL ?? 244, doc.cutSetup?.sheetW ?? 215].sort((a, b) => b - a);
  for (const doc of [...GRID_FIXTURES, lKitchen(), kitchenStarter({ ...lKitchen(), columns: [], spans: [] })]) {
    const [L, W] = sheet(doc);
    for (const p of computeDespiece(doc).panels) {
      const [a, b] = [p.height, p.width].sort((x, y) => y - x);
      assert.ok(a <= L && b <= W, `${doc.id}: ${p.badge} ${p.height} × ${p.width} does not fit ${L} × ${W}`);
    }
  }
  // A 300 cm countertop over five 60 cm columns: two boards, the joint over a side.
  const base = kitchenStarter({ ...lKitchen(), columns: [], spans: [] });
  const wide: StudioDocument = { ...base, columns: Array.from({ length: 5 }, (_, i) => ({ ...base.columns[0], id: `k${i}`, width: 60, cells: base.columns[0].cells.map((c) => ({ ...c, id: `${c.id}-${i}` })) })) };
  const boxes = buildAssembly(wide);
  const tops = boxes.filter((b) => b.role === "top").sort((a, b) => a.pos[0] - b.pos[0]);
  assert.equal(tops.length, 2);
  const joint = hi(tops[0], 0);
  assert.ok(boxes.some((b) => b.role === "side" && Math.abs(b.pos[0] - joint) < 1e-6), "the joint sits over a side");
  assert.ok(Math.abs(lo(tops[1], 0) - joint) < 1e-9, "no gap at the joint");
  // Taking the countertop off takes every piece of it.
  const key = tops[0].key as string;
  const removed = { ...wide, globals: { ...wide.globals, removedBoards: [key] } };
  assert.equal(computeDespiece(removed).panels.filter((p) => p.role === "fixed-panel" && p.thickness === tops[0].size[1] * 100).length, 0);
});

test("a shelf stops at the face of the back board; with no back it stops 1 cm short", () => {
  const doc = lKitchen();
  const boxes = buildAssembly(doc);
  const D = doc.globals.depth;
  for (const shelf of boxes.filter((b) => b.role === "shelf")) {
    assert.equal(cm(lo(shelf, 2)), 1, "1 cm back from the front");
    assert.equal(cm(hi(shelf, 2)), D - 1.5, "ends at the back board");
  }
  // 60 cm deep, 15 mm back: shelves are 57.5 cm deep in the cut list.
  assert.ok(computeDespiece(doc).panels.filter((p) => p.role === "horizontal-deck" && p.width === 57.5).length > 0);

  const open: StudioDocument = {
    ...doc,
    columns: [{ ...doc.columns[2], cells: [{ ...doc.columns[2].cells[2], faces: { back: false } }] }],
  };
  const shelf = buildAssembly(open).find((b) => b.role === "shelf") as Box3D;
  assert.equal(cm(hi(shelf, 2)), D - 1);
});

test("next to a gap the deck stays inside its cabinet: sides, deck and back line up", () => {
  const boxes = buildAssembly(lKitchen());
  // Column C: an 85 cm drawer base, a 55 cm gap, a 90 cm upper.
  const decks = boxes.filter((b) => b.role === "deck" && b.meta?.column === 2).map((b) => [cm(lo(b, 1)), cm(hi(b, 1))]);
  assert.deepEqual(decks.sort((a, b) => a[0] - b[0]), [[0, 1.5], [83.5, 85], [140, 141.5], [228.5, 230]]);
  const backs = computeDespiece(lKitchen()).panels.filter((p) => p.role === "back-panel").map((p) => p.height);
  assert.ok(backs.includes(82) && backs.includes(87), "85 and 90 cm cabinets have 82 and 87 cm backs");
  assert.ok(!backs.some((h) => [82.8, 87.8, 42.8, 32.7].includes(h)));
});

test("drawer boxes under a countertop end 1 cm below it", () => {
  const start = kitchenStarter({ ...lKitchen(), columns: [], spans: [] });
  const base = start.columns[0].cells[0];
  const doc: StudioDocument = {
    ...start,
    columns: [{ ...start.columns[0], cells: [{ ...base, interior: "drawer", drawerCount: 3, front: "none" }, ...start.columns[0].cells.slice(1)] }],
  };
  const boxes = buildAssembly(doc);
  const top = boxes.find((b) => b.role === "top") as Box3D;
  const drawerBox = boxes.filter((b) => ["drawer-side", "drawer-back", "drawer-inner-front"].includes(b.role));
  assert.ok(drawerBox.length > 0);
  for (const b of drawerBox) assert.ok(hi(b, 1) <= lo(top, 1) - 0.01 + 1e-9, `${b.id} under the countertop`);
  assert.deepEqual(boardsInsideEachOther(boxes), []);
});

test("grain turns a piece and its banded edges with it: same meters of edge", () => {
  const doc = lKitchen();
  const free = buildCutPlan({ doc, catalog: SHEETS, setup: DEFAULT_CUT_SETUP });
  const meters = (panels: typeof free.panels) => Math.round(computeBandingLengthCm(panels)) / 100;
  for (const grain of ["vertical", "horizontal"] as const) {
    const turned = buildCutPlan({ doc, catalog: SHEETS, setup: { ...DEFAULT_CUT_SETUP, grain } });
    assert.equal(meters(turned.panels), meters(free.panels), grain);
  }
  // A deck banded on its 58.5 cm front edge keeps that edge after the turn.
  const deck = free.panels.find((p) => p.L === 58.5 && p.W === 60 && p.banding.left) as (typeof free.panels)[number];
  const turned = buildCutPlan({ doc, catalog: SHEETS, setup: { ...DEFAULT_CUT_SETUP, grain: "vertical" } }).panels.find((p) => p.id === deck.id);
  assert.deepEqual([turned?.L, turned?.W], [60, 58.5]);
  assert.deepEqual(turned?.banding, { top: true, bottom: false, left: false, right: false });
});

test("parts drawn at another thickness than their sheet are listed", () => {
  assert.equal(sheetThicknessMm("MELAMINA KOR BLANCO 15mm"), 15);
  assert.equal(sheetThicknessMm("MDF PLUS 4mm 213x244"), 4);
  assert.equal(sheetThicknessMm("MELAMINA RH BLANCO"), null);
  const doc = { ...lKitchen(), materials: { main: 1 } };
  const plan = buildCutPlan({ doc, catalog: SHEETS, setup: DEFAULT_CUT_SETUP });
  const [wrong] = thicknessMismatches(plan, SHEETS);
  assert.equal(wrong.sheetMm, 15);
  // Drawer boxes are 12 mm, drawer bottoms 4 mm; carcass and fronts are 15 mm.
  assert.deepEqual([...new Set(wrong.parts.map((p) => p.mm))].sort((a, b) => a - b), [4, 12]);
  // A sheet that does not say its thickness is not judged.
  assert.deepEqual(thicknessMismatches(buildCutPlan({ doc: { ...doc, materials: { main: 2 } }, catalog: SHEETS, setup: DEFAULT_CUT_SETUP }), SHEETS), []);
});

test("an optimization that needs more sheets than in stock says so", () => {
  const doc = { ...lKitchen(), materials: { main: 1 } };
  const plan = buildCutPlan({ doc, catalog: SHEETS, setup: DEFAULT_CUT_SETUP });
  const result = optimizeGuillotine(plan.panels, plan.sheets, 0.4);
  const [short] = stockShortfalls(result, SHEETS);
  assert.equal(short.sheetId, 1);
  assert.equal(short.inStock, 2.5);
  assert.equal(short.needed, result.stats.sheetsUsed);
  assert.deepEqual(stockShortfalls(result, SHEETS.map((s) => ({ ...s, qty: 99 }))), []);
});

test("drawers are their own fronts: no door over them; under a tall door they are inner drawers", () => {
  const drawers = { id: "d", height: 60, interior: "drawer" as const, drawerCount: 2 };
  const base: StudioDocument = { ...lKitchen(), columns: [{ id: "A", width: 60, cells: [{ ...drawers, front: "left" as const }] }], spans: [] };
  const fronts = (doc: StudioDocument) => buildAssembly(doc).filter((b) => b.role === "door" || b.role === "drawer-front").map((b) => b.role);
  assert.deepEqual(fronts(base), ["drawer-front", "drawer-front"], "a door set on a drawer block is not built");

  const tall: StudioDocument = {
    ...base,
    columns: [{ id: "A", width: 60, cells: [{ ...drawers, front: "left" }, { id: "s", height: 60, interior: "shelf", shelfCount: 1, front: "left" }] }],
    globals: { ...base.globals, spanningFronts: ["A/d/s"] },
  };
  const boxes = buildAssembly(tall);
  assert.deepEqual(fronts(tall), ["door"], "one tall door, no drawer fronts behind it");
  assert.equal(boxes.filter((b) => b.role === "drawer-side").length, 4, "the drawer boxes stay");
  assert.deepEqual(boardsInsideEachOther(boxes), []);
});

test("each kind of part can take its own board thickness", () => {
  const base = lKitchen();
  const doc: StudioDocument = {
    ...base,
    globals: { ...base.globals, partThickness: { back: 4, front: 18, drawerBox: 15, drawerBottom: 4 } },
  };
  const panels = computeDespiece(doc).panels;
  const thick = (role: string) => [...new Set(panels.filter((p) => p.role === role).map((p) => p.thickness))];
  assert.deepEqual(thick("back-panel"), [0.4]);
  assert.deepEqual(thick("door"), [1.8]);
  assert.deepEqual(thick("drawer-front"), [1.8]);
  assert.deepEqual(thick("drawer-side"), [1.5]);
  assert.deepEqual(thick("drawer-bottom"), [0.4]);
  assert.deepEqual(thick("vertical-side"), [1.5], "the body keeps the piece's thickness");
  // Shelves stop at the thinner back: 60 − 0.4 − 1 cm.
  assert.ok(panels.some((p) => p.role === "horizontal-deck" && p.width === 58.6));
  assert.deepEqual(boardsInsideEachOther(buildAssembly(doc)), []);
  // Nothing set: the rule of before.
  assert.deepEqual(computeDespiece({ ...base, globals: { ...base.globals, partThickness: {} } }).panels, computeDespiece(base).panels);
});

test("cuts: every side of a piece with anything left gets a cut, even a strip thinner than the blade", () => {
  const sheet: StockSheet = { odooId: 9, name: "S", qty: 9, pricePerSheet: 1, L: 244, W: 215, material: "M" };
  const none = { top: false, bottom: false, left: false, right: false };
  const cuts = (L: number, W: number, qty = 1) =>
    optimizeGuillotine([{ id: "p", label: "p", role: "shelf", qty, L, W, banding: none }], [sheet], 0.4).stats.totalCuts;
  assert.equal(cuts(244, 215), 0, "the whole sheet");
  assert.equal(cuts(100, 215), 1, "full width: one cut across");
  assert.equal(cuts(100, 50), 2);
  assert.equal(cuts(100, 50, 2), 3);
  assert.equal(cuts(244, 214.8), 1, "0.2 cm left, under the 0.4 cm blade: still one cut");
  assert.equal(cuts(100, 214.8), 2);
});

test("edge band: a countertop bands its front and free ends, never a joint, a corner or the wall side", () => {
  const base = kitchenStarter({ ...lKitchen(), columns: [], spans: [] });
  const run = (n: number): StudioDocument => ({
    ...base,
    columns: Array.from({ length: n }, (_, i) => ({ ...base.columns[0], id: `k${i}`, width: 60, cells: base.columns[0].cells.map((c) => ({ ...c, id: `${c.id}-${i}` })) })),
  });
  const tops = (doc: StudioDocument) =>
    computeDespiece(doc).panels.filter((p) => p.role === "fixed-panel" && p.thickness > 2).map((p) => p.banding);
  // One board: front and both ends; against the wall, no back edge.
  assert.deepEqual(tops(run(2)), [{ top: true, bottom: true, left: true, right: false }]);
  // Standing free: the back edge too.
  const free = run(2);
  assert.deepEqual(tops({ ...free, globals: { ...free.globals, wallMounted: false } }), [{ top: true, bottom: true, left: true, right: true }]);
  // Split to fit the sheet: the ends where the pieces meet are not banded.
  assert.deepEqual(
    tops(run(5)).map((b) => (b ? +b.top + +b.bottom : -1)),
    [1, 1],
    "each piece has one free end",
  );
  // The kick board bands only its free ends.
  const kick = computeDespiece(run(2)).panels.find((p) => p.role === "fixed-panel" && p.height === 10);
  assert.deepEqual(kick?.banding, { top: false, bottom: false, left: true, right: true });
});
