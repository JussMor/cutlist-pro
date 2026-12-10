/**
 * tests/materials.test.ts
 * Melamine colors: one plan decides the sheet of every part, the optimizer
 * cuts each color on its own sheets, and the result is kept with the project.
 */
import assert from "node:assert/strict";
import test from "node:test";

import type { PricingConfig, StockSheet } from "@/lib/domain/types";
import { optimizeGuillotine } from "@/lib/optimizer/guillotine";
import {
  buildCutPlan,
  cutSignature,
  defaultMainSheet,
  placedLabel,
  sheetsByMaterial,
  toSavedOptimization,
  unplacedParts,
} from "@/lib/studio/cutplan";
import { computeDespiece } from "@/lib/studio/despiece";
import { assemblyBounds, buildAssembly, expandAssembly } from "@/lib/studio/geometry";
import { measureLabels } from "@/lib/studio/measureLabels";
import {
  createStudioDocument,
  DEFAULT_CUT_SETUP,
  type StudioDocument,
} from "@/lib/studio/document";
import {
  designColors,
  melamineColor,
  NEUTRAL_BOARD,
  setGroupMaterial,
  setMainMaterial,
  setPartMaterial,
  sheetIdForPart,
  shortSheetName,
  visibleOnDark,
} from "@/lib/studio/materials";

// Same family and same size for every melamine, as the real catalog has it.
const sheet = (odooId: number, name: string, qty = 5, pricePerSheet = 60): StockSheet => ({
  odooId,
  name,
  qty,
  pricePerSheet,
  L: 244,
  W: 122,
  material: "TABLEROS / MELAMINA",
});
const BORDO = sheet(288, "BORDO GRUESO OLMO GRIS", 102, 1);
const WHITE = sheet(94, "MELAMINA KOR BLANCO 15mm", 7.5, 56.35);
const CHERRY = sheet(162, "MELAMINA KOR CEREZO", 2, 64.4);
const WENGUE = sheet(251, "MELAMINA 35MM WENGUE", 0, 166.75);
const CATALOG = [BORDO, WENGUE, WHITE, CHERRY];

const PRICING: PricingConfig = {
  costPerCut: 0.8,
  costPerBandingMeter: 1.2,
  bandingType: "ABS 1mm",
  kerfCm: 0.4,
  fitClearanceCm: 0.2,
  trimAllowanceCm: 0.05,
  backInsetCm: 0.2,
  doorSystem: "overlay",
  doorRevealCm: 0.2,
  hingeCupDiameterMm: 35,
  drawerSystem: "side-mount",
  drawerSideClearanceCm: 1.25,
  marginPercent: 0.15,
};

/** Two columns: a door over drawers, and a door over a shelf. */
function cabinet(id = "cab"): StudioDocument {
  return {
    ...createStudioDocument("Mueble"),
    id,
    globals: { depth: 45, thickness: 15, overhang: 0 },
    columns: [
      {
        id: "a",
        width: 50,
        cells: [
          { id: "a1", height: 60, interior: "drawer", front: "none", drawerCount: 2 },
          { id: "a2", height: 80, interior: "shelf", front: "left", shelfCount: 1 },
        ],
      },
      {
        id: "b",
        width: 40,
        cells: [{ id: "b1", height: 140, interior: "shelf", front: "right", shelfCount: 2 }],
      },
    ],
  } as StudioDocument;
}

const setup = DEFAULT_CUT_SETUP;
const plan = (doc: StudioDocument, extras: { doc: StudioDocument; quantity: number }[] = []) =>
  buildCutPlan({ doc, extras, catalog: CATALOG, setup });
const sheetOf = (p: ReturnType<typeof plan>, group: string) =>
  [...new Set(p.parts.filter((x) => x.group === group).map((x) => x.sheetId))];

test("colors: a part follows its group, a group follows the piece", () => {
  let doc = cabinet();
  // Nothing chosen: the first melamine in stock, never the edge band listed first.
  assert.equal(defaultMainSheet(CATALOG), WHITE.odooId);
  assert.equal(plan(doc).mainId, WHITE.odooId);
  assert.deepEqual(sheetOf(plan(doc), "fronts"), [WHITE.odooId]);
  assert.equal(doc.materials, undefined);

  doc = setMainMaterial(doc, CHERRY);
  for (const group of ["body", "fronts", "drawers", "backs"]) {
    assert.deepEqual(sheetOf(plan(doc), group), [CHERRY.odooId], group);
  }

  doc = setGroupMaterial(doc, "fronts", WENGUE);
  assert.deepEqual(sheetOf(plan(doc), "fronts"), [WENGUE.odooId]);
  assert.deepEqual(sheetOf(plan(doc), "body"), [CHERRY.odooId]);

  // One door on its own color; the other fronts stay with their group.
  const door = plan(doc).parts.find((p) => p.role === "door")!;
  doc = setPartMaterial(doc, door.key, door.role, WHITE);
  const after = plan(doc);
  assert.equal(after.parts.find((p) => p.key === door.key)!.sheetId, WHITE.odooId);
  assert.equal(after.parts.find((p) => p.key === door.key)!.inheritedSheetId, WENGUE.odooId);
  assert.ok(after.parts.some((p) => p.group === "fronts" && p.sheetId === WENGUE.odooId));
  assert.deepEqual(doc.materials!.names, {
    "162": CHERRY.name,
    "251": WENGUE.name,
    "94": WHITE.name,
  });

  // Choosing what it would inherit anyway stores nothing.
  doc = setPartMaterial(doc, door.key, door.role, WENGUE);
  assert.equal(doc.materials!.parts, undefined);
  doc = setGroupMaterial(doc, "fronts", CHERRY);
  assert.equal(doc.materials!.groups, undefined);
  assert.deepEqual(doc.materials, { main: CHERRY.odooId, names: { "162": CHERRY.name } });

  // The piece takes the color a group already had: the group follows again.
  doc = setGroupMaterial(doc, "backs", WHITE);
  doc = setMainMaterial(doc, WHITE);
  assert.equal(doc.materials!.groups, undefined);
  assert.equal(sheetIdForPart(doc.materials, "x", "back-panel"), WHITE.odooId);
});

test("colors: every melamine is cut on its own sheets", () => {
  let doc = setMainMaterial(cabinet(), WHITE);
  doc = setGroupMaterial(doc, "fronts", CHERRY);
  const p = plan(doc);

  // Same family, same size: still two sheets, one per color.
  assert.deepEqual(p.sheets.map((s) => s.odooId).sort(), [WHITE.odooId, CHERRY.odooId].sort());
  assert.ok(p.sheets.every((s) => s.L === setup.sheetL && s.W === setup.sheetW));
  assert.ok(p.panels.every((panel) => panel.stockSheetId != null));

  const result = optimizeGuillotine(p.panels, p.sheets, PRICING.kerfCm, { splitPreference: setup.split });
  assert.equal(result.stats.unplacedPanels, 0);
  assert.deepEqual(unplacedParts(result, p.panels), []);
  const used = sheetsByMaterial(result);
  assert.deepEqual(used.map((u) => u.sheet.odooId).sort(), [WHITE.odooId, CHERRY.odooId].sort());

  // Every piece lies on the sheet of its own color.
  const sheetOfPanel = new Map(p.panels.map((panel) => [panel.id, panel.stockSheetId]));
  let placed = 0;
  for (const s of result.sheets) {
    for (const piece of s.placed) {
      const id = piece.panelId.slice(0, piece.panelId.lastIndexOf("-"));
      assert.equal(sheetOfPanel.get(id), s.sheet.odooId, piece.panelId);
      placed += 1;
    }
  }
  assert.equal(placed, p.panels.reduce((sum, panel) => sum + panel.qty, 0));
  // Fronts: two doors and two drawer fronts on cherry, nothing else.
  const cherry = result.sheets.filter((s) => s.sheet.odooId === CHERRY.odooId).flatMap((s) => s.placed);
  assert.equal(cherry.length, 4);

  // A sheet that left the catalog falls back to the piece.
  const gone = buildCutPlan({ doc, catalog: [BORDO, WHITE], setup });
  assert.deepEqual(gone.sheets.map((s) => s.odooId), [WHITE.odooId]);
});

test("colors: a hand-added part and another project keep their own colors", () => {
  let doc = setMainMaterial(cabinet(), WHITE);
  doc = {
    ...doc,
    manualPanels: [
      { id: "m1", label: "Refuerzo", L: 60, W: 10, thickness: 1.5, qty: 2, banding: { top: true, bottom: false, left: false, right: false } },
    ],
  };
  assert.equal(plan(doc).parts.find((p) => p.id === "manual-m1")!.sheetId, WHITE.odooId);
  doc = setPartMaterial(doc, "manual-m1", null, WENGUE);
  const manual = plan(doc).parts.find((p) => p.id === "manual-m1")!;
  assert.equal(manual.sheetId, WENGUE.odooId);
  assert.equal(manual.group, "manual");

  // Another project: its own fronts color, the rest follows this piece; units multiply.
  const other = setGroupMaterial(cabinet("other"), "fronts", CHERRY);
  const alone = plan(doc);
  const both = plan(doc, [{ doc: other, quantity: 3 }]);
  const theirs = both.parts.filter((p) => p.source?.docId === "other");
  assert.equal(theirs.length, alone.parts.length - 1);
  assert.ok(theirs.every((p) => p.badge.startsWith("A·")));
  assert.deepEqual([...new Set(theirs.filter((p) => p.group === "fronts").map((p) => p.sheetId))], [CHERRY.odooId]);
  assert.deepEqual([...new Set(theirs.filter((p) => p.group === "body").map((p) => p.sheetId))], [WHITE.odooId]);
  const mine = alone.parts.find((p) => p.role === "door")!;
  assert.equal(theirs.find((p) => p.key === mine.key)!.qty, mine.qty * 3);
  assert.equal(new Set(both.panels.map((p) => p.id)).size, both.panels.length);
});

test("optimization: kept with the project, out of date when the project changes", () => {
  const doc = setMainMaterial(cabinet(), WHITE);
  const p = plan(doc);
  const signature = cutSignature(p, setup, PRICING);
  const result = optimizeGuillotine(p.panels, p.sheets, PRICING.kerfCm, { splitPreference: setup.split });
  const saved = toSavedOptimization(result, p, signature, 1000);

  // Survives the trip to the database and back.
  const stored = JSON.parse(JSON.stringify({ ...doc, optimization: saved })) as StudioDocument;
  assert.deepEqual(stored.optimization, saved);
  assert.equal(cutSignature(plan(stored), setup, PRICING), signature);
  const piece = result.sheets[0].placed[0];
  assert.match(placedLabel(saved.labels, piece.panelId), /^[A-Z]+\d+ /);
  assert.equal(placedLabel(saved.labels, "nope-1"), "nope-1");

  // Each of these changes what is cut or what it costs.
  const changed: [string, string][] = [
    ["color", cutSignature(plan(setGroupMaterial(doc, "fronts", CHERRY)), setup, PRICING)],
    ["size", cutSignature(plan({ ...doc, globals: { ...doc.globals, depth: 50 } }), setup, PRICING)],
    ["sheet", cutSignature(buildCutPlan({ doc, catalog: CATALOG, setup: { ...setup, sheetW: 122 } }), setup, PRICING)],
    ["grain", cutSignature(buildCutPlan({ doc, catalog: CATALOG, setup: { ...setup, grain: "vertical" } }), setup, PRICING)],
    ["split", cutSignature(p, { split: "auto-best" }, PRICING)],
    ["kerf", cutSignature(p, setup, { ...PRICING, kerfCm: 0.3 })],
    ["price", cutSignature(buildCutPlan({ doc, catalog: [BORDO, { ...WHITE, pricePerSheet: 70 }], setup }), setup, PRICING)],
    ["banding", cutSignature(plan({ ...doc, bandingOverrides: { [p.parts[0].key]: { top: true, bottom: true, left: true, right: true } } }), setup, PRICING)],
  ];
  for (const [what, value] of changed) assert.notEqual(value, signature, what);
  // Saving the result itself changes nothing that is cut.
  assert.equal(cutSignature(plan({ ...doc, optimization: saved, updatedAt: 5 }), setup, PRICING), signature);
});

test("colors: read from the catalog name, and shown on the design", () => {
  assert.equal(melamineColor("MELAMINA KOR BLANCO 15mm"), "#f2f0eb");
  assert.equal(melamineColor("MELAMINA OLMO GRIS 35MM"), melamineColor("BORDO GRUESO OLMO GRIS"));
  assert.notEqual(melamineColor("MELAMINA OLMO GRIS 35MM"), melamineColor("MELAMINA GRIS"));
  // An unknown name keeps one steady color of its own.
  assert.match(melamineColor("MELAMINA ZAFIRO"), /^#[0-9a-f]{6}$/);
  assert.equal(melamineColor("MELAMINA ZAFIRO"), melamineColor("melamina zafiro"));
  assert.notEqual(melamineColor("MELAMINA ZAFIRO"), melamineColor("MELAMINA TOPACIO"));
  assert.equal(shortSheetName("MELAMINA KOR BLANCO 15mm"), "Kor Blanco 15 mm");
  assert.equal(shortSheetName("MELAMINA RH HABANA"), "RH Habana");
  assert.equal(shortSheetName("MDF PLUS 4mm 213x244"), "MDF Plus 4 mm 213x244");
  // A dark board is lifted on the dark drawing; a light one is left alone.
  assert.notEqual(visibleOnDark("#3a2a22"), "#3a2a22");
  assert.equal(visibleOnDark("#f2f0eb"), "#f2f0eb");

  let doc = cabinet();
  assert.equal(designColors(doc.materials), null);
  doc = setGroupMaterial(setMainMaterial(doc, WHITE), "fronts", WENGUE);
  const colors = designColors(doc.materials)!;
  assert.equal(colors.group("body"), melamineColor(WHITE.name));
  assert.equal(colors.group("fronts"), melamineColor(WENGUE.name));
  const boxes = buildAssembly(doc, "closed");
  const colorOfRole = (role: string) => [...new Set(boxes.filter((b) => b.role === role).map((b) => colors.box(b)))];
  assert.deepEqual(colorOfRole("door"), [melamineColor(WENGUE.name)]);
  assert.deepEqual(colorOfRole("drawer-front"), [melamineColor(WENGUE.name)]);
  assert.deepEqual(colorOfRole("side"), [melamineColor(WHITE.name)]);
  assert.deepEqual(colorOfRole("back"), [melamineColor(WHITE.name)]);
  // One door on its own color shows on that door.
  const door = plan(doc).parts.find((p) => p.role === "door")!;
  doc = setPartMaterial(doc, door.key, door.role, CHERRY);
  const doors = buildAssembly(doc, "closed").filter((b) => b.role === "door").map((b) => designColors(doc.materials)!.box(b));
  assert.ok(doors.includes(melamineColor(CHERRY.name)) && doors.includes(melamineColor(WENGUE.name)));
  // Only a group chosen: the rest stays plain.
  assert.equal(designColors(setGroupMaterial(cabinet(), "fronts", CHERRY).materials)!.group("body"), NEUTRAL_BOARD);
});

test("exploded view: one measure tag per cut-list part", () => {
  const doc = cabinet();
  const boxes = expandAssembly(buildAssembly(doc, "closed"));
  const panels = computeDespiece(doc).panels;
  const center = assemblyBounds(boxes).center;
  const labels = measureLabels(boxes, panels, center);

  // Fewer tags than boards, and exactly the rows of the cut list.
  assert.equal(labels.length, panels.length);
  assert.ok(labels.length < boxes.length);
  assert.deepEqual(labels.map((l) => l.badge), panels.map((p) => p.badge));
  for (const [i, label] of labels.entries()) {
    assert.equal(label.qty, panels[i].qty);
    assert.match(label.text, /^\d+(\.\d)? × \d+(\.\d)?$/);
  }
  assert.ok(labels.some((l) => l.qty > 1));

  // A faded board carries no tag; a part with every board faded has none.
  const backs = new Set(boxes.filter((b) => b.role === "back").map((b) => b.id));
  const noBacks = measureLabels(boxes, panels, center, (b) => backs.has(b.id));
  assert.equal(noBacks.length, panels.filter((p) => p.role !== "back-panel").length);
  assert.ok(noBacks.every((l) => l.box.role !== "back"));
});
