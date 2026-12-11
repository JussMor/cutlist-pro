/**
 * tests/sheets.test.ts
 * Each material is cut from its own sheet size, less the trimmed edges.
 */
import assert from "node:assert/strict";
import test from "node:test";

import type { Panel, StockSheet } from "@/lib/domain/types";
import { optimizeGuillotine } from "@/lib/optimizer/guillotine";
import { buildCutPlan, cutSignature } from "@/lib/studio/cutplan";
import { createStudioDocument, DEFAULT_CUT_SETUP, type StudioDocument } from "@/lib/studio/document";
import { buildAssembly } from "@/lib/studio/geometry";
import { sheetSizeFor, sheetSizeFromName, usableSize } from "@/lib/studio/sheets";

const none = { top: false, bottom: false, left: false, right: false };

test("a sheet's size is read from its name, in cm or meters", () => {
  assert.deepEqual(sheetSizeFromName("MDF PLUS 4mm 213x244"), { L: 244, W: 213 });
  assert.deepEqual(sheetSizeFromName("TRIPLEX 4mm 122x244"), { L: 244, W: 122 });
  assert.deepEqual(sheetSizeFromName("MELAMINA 2,15 x 2,44 ROBLE"), { L: 244, W: 215 });
  assert.equal(sheetSizeFromName("MELAMINA KOR BLANCO 15mm"), null);
  assert.equal(sheetSizeFromName("TAPACANTO 1x22"), null, "not a sheet");
});

test("which size a material gets: set in the project, else its name, else the project's sheet", () => {
  const setup = { ...DEFAULT_CUT_SETUP, sheetSizes: { "7": { L: 183, W: 250 } } };
  assert.deepEqual(sheetSizeFor({ odooId: 7, name: "MDF 4mm 213x244" }, setup), { L: 250, W: 183, source: "own" });
  assert.deepEqual(sheetSizeFor({ odooId: 8, name: "MDF 4mm 213x244" }, setup), { L: 244, W: 213, source: "name" });
  assert.deepEqual(sheetSizeFor({ odooId: 9, name: "MELAMINA BLANCO" }, setup), { L: 244, W: 215, source: "project" });
  assert.deepEqual(usableSize({ L: 244, W: 215 }, { trimCm: 1 }), { L: 242, W: 213 });
});

test("the cut plan gives each material its own sheet size", () => {
  const catalog: StockSheet[] = [
    { odooId: 1, name: "MELAMINA BLANCO 15mm", qty: 9, pricePerSheet: 50, L: 244, W: 122, material: "M" },
    { odooId: 2, name: "MDF PLUS 4mm 213x244", qty: 9, pricePerSheet: 20, L: 244, W: 122, material: "MDF" },
  ];
  const doc: StudioDocument = {
    ...createStudioDocument(),
    columns: [{ id: "A", width: 60, cells: [{ id: "a", height: 40, interior: "drawer", drawerCount: 1, front: "none" }] }],
    materials: { main: 1, groups: { backs: 2 } },
  };
  const plan = buildCutPlan({ doc, catalog, setup: DEFAULT_CUT_SETUP });
  const size = (id: number) => plan.sheets.find((s) => s.odooId === id);
  assert.deepEqual([size(1)?.L, size(1)?.W], [244, 215]);
  assert.deepEqual([size(2)?.L, size(2)?.W], [244, 213]);
  // The trim is part of what is optimized: a new trim makes the saved result out of date.
  const pricing = { costPerCut: 1, costPerBandingMeter: 1, bandingType: "", kerfCm: 0.4, fitClearanceCm: 0, trimAllowanceCm: 0, backInsetCm: 0, doorSystem: "overlay" as const, doorRevealCm: 0, hingeCupDiameterMm: 35 as const, drawerSystem: "side-mount" as const, drawerSideClearanceCm: 0, marginPercent: 0 };
  assert.notEqual(cutSignature(plan, { split: "vertical-first" }, pricing), cutSignature(plan, { split: "vertical-first", trimCm: 1 }, pricing));
});

test("trimmed edges: pieces stay inside them, and the four trim cuts are counted", () => {
  const sheet: StockSheet = { odooId: 1, name: "S", qty: 9, pricePerSheet: 1, L: 244, W: 215, material: "M" };
  const piece = (L: number, W: number): Panel => ({ id: "p", label: "p", role: "shelf", qty: 1, L, W, banding: none });
  const r = optimizeGuillotine([piece(100, 50)], [sheet], 0.4, { trimCm: 1 });
  const p = r.sheets[0].placed[0];
  assert.ok(p.x >= 1 && p.y >= 1, "inside the trim");
  assert.equal(r.stats.totalCuts, 6, "4 trim cuts + 2 for the piece");
  assert.equal(r.sheets[0].cutSteps?.filter((c) => c.panelId === "refilado").length, 4);
  // A piece as big as what is left after the trim fits; one cm more does not.
  assert.equal(optimizeGuillotine([piece(242, 213)], [sheet], 0.4, { trimCm: 1 }).stats.unplacedPanels, 0);
  assert.equal(optimizeGuillotine([piece(243, 213)], [sheet], 0.4, { trimCm: 1 }).stats.unplacedPanels, 1);
  // No trim: as before.
  assert.equal(optimizeGuillotine([piece(100, 50)], [sheet], 0.4).stats.totalCuts, 2);
});

test("boards longer than the trimmed sheet are split in the design too", () => {
  const doc: StudioDocument = {
    ...createStudioDocument(),
    columns: [{ id: "A", width: 60, cells: [{ id: "a", height: 243, interior: "empty", front: "none" }] }],
  };
  const sides = (d: StudioDocument) => buildAssembly(d).filter((b) => b.role === "side").length;
  assert.equal(sides(doc), 2, "243 cm fits a 244 cm sheet");
  assert.equal(sides({ ...doc, cutSetup: { ...DEFAULT_CUT_SETUP, trimCm: 1 } }), 4, "not one trimmed to 242 cm");
});
