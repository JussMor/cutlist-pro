/**
 * tests/report.test.ts
 * The downloadable cut sheet (lib/studio/cutReport.ts): one HTML document made
 * from the cut plan and the saved optimization.
 */
import assert from "node:assert/strict";
import test from "node:test";

import type { StockSheet } from "@/lib/domain/types";
import { optimizeGuillotine } from "@/lib/optimizer/guillotine";
import { buildCutPlan, cutSignature, toSavedOptimization } from "@/lib/studio/cutplan";
import { bandingMeters, buildCutReportHtml, cutReportFileName, REPORT_BRAND } from "@/lib/studio/cutReport";
import { addColumn, createStudioDocument, DEFAULT_CUT_SETUP, type StudioDocument } from "@/lib/studio/document";
import { setMainMaterial } from "@/lib/studio/materials";
import { applyStarter } from "@/lib/studio/starters";

const WHITE: StockSheet = { odooId: 94, name: "MELAMINA KOR BLANCO 15mm", qty: 8, pricePerSheet: 56.35, L: 244, W: 215, material: "TABLEROS / MELAMINA" };
const CATALOG = [WHITE];
const KERF = 0.4;
const PRICING = { kerfCm: KERF } as Parameters<typeof cutSignature>[2];
const AT = new Date(2026, 11, 9, 15, 4).getTime();

function kitchen(title = "Cocina de prueba"): StudioDocument {
  const doc = addColumn(applyStarter(createStudioDocument("report"), "kitchen"));
  return { ...setMainMaterial(doc, { odooId: WHITE.odooId, name: WHITE.name }), title };
}

function reportOf(doc: StudioDocument, optimized = true, extra: Partial<Parameters<typeof buildCutReportHtml>[0]> = {}) {
  const setup = DEFAULT_CUT_SETUP;
  const plan = buildCutPlan({ doc, catalog: CATALOG, setup });
  const result = optimizeGuillotine(plan.panels, plan.sheets, KERF, { splitPreference: setup.split });
  const saved = optimized ? toSavedOptimization(result, plan, cutSignature(plan, setup, PRICING), AT - 60_000) : undefined;
  const html = buildCutReportHtml({
    title: doc.title, docId: doc.id, generatedAt: AT, plan, setup, kerfCm: KERF, bandingType: "ABS 1mm", saved, ...extra,
  });
  return { html, plan, result };
}
const count = (html: string, needle: string) => html.split(needle).length - 1;

test("report: head with the Panelex Center logo, summary and cut settings", () => {
  const { html, plan, result } = reportOf(kitchen());
  assert.ok(html.startsWith("<!doctype html>"));
  assert.ok(html.includes(`<img class="logo" src="${REPORT_BRAND.logoUrl}" alt="Panelex Center"`));
  assert.ok(html.includes("<h1>Hoja de corte</h1>"));
  assert.ok(html.includes(`<div class="project">Cocina de prueba</div>`));
  assert.ok(html.includes("09/12/2026 15:04"));
  assert.ok(html.includes("244 × 215 cm"));
  assert.ok(html.includes("<span>Sierra:</span> 4 mm"));
  assert.ok(html.includes("<span>Canto:</span> ABS 1mm"));
  const pieces = plan.parts.reduce((sum, p) => sum + p.qty, 0);
  assert.ok(html.includes(`<span>Piezas</span><b>${pieces}</b>`));
  assert.ok(html.includes(`<span>Planchas</span><b>${result.sheets.length}</b>`));
  assert.ok(html.includes(`<span>Cortes</span><b>${result.stats.totalCuts}</b>`));
  // The page footer names the project and counts the pages.
  assert.ok(html.includes(`@bottom-left{content:"Panelex Center · Hoja de corte · Cocina de prueba"`));
  assert.ok(html.includes(`counter(page) " de " counter(pages)`));
});

test("report: every part is a row, every sheet a page with its parts and its cuts", () => {
  const { html, plan, result } = reportOf(kitchen());
  const partsTable = html.slice(html.indexOf(`data-testid="report-parts"`), html.indexOf(`class="notes"`));
  assert.equal(count(partsTable, `<td class="code">`), plan.parts.length);
  for (const part of plan.parts) assert.ok(partsTable.includes(`<td class="code">${part.badge}</td>`), part.badge);
  assert.ok(partsTable.includes("MELAMINA KOR BLANCO 15mm"));

  assert.equal(count(html, `data-testid="report-sheet"`), result.sheets.length);
  const placed = result.sheets.reduce((sum, s) => sum + s.placed.length, 0);
  const steps = result.sheets.reduce((sum, s) => sum + (s.cutSteps?.length ?? 0), 0);
  assert.ok(steps > 0);
  // One drawing of the parts and one of the cuts per sheet.
  assert.equal(count(html, `class="sheet-svg parts"`), result.sheets.length);
  assert.equal(count(html, `class="sheet-svg cuts"`), result.sheets.length);
  // Each placed part is a rectangle in both drawings; each cut a dashed line.
  assert.equal(count(html, `stroke-dasharray="3 1.6"`), steps);
  assert.equal(count(html, `stroke="#1a1918" stroke-width="0.6"/>`), placed * 2);
  assert.equal(count(html, "desde la izquierda</td>") + count(html, "desde arriba</td>"), steps);
  // A box to tick for every part, every placed part and every cut.
  assert.equal(count(html, `<span class="box"></span>`), plan.parts.length + placed + steps);
});

test("report: without an optimization it lists the parts and says so", () => {
  const { html, plan } = reportOf(kitchen(), false);
  assert.ok(html.includes("no tiene una optimización guardada"));
  assert.equal(count(html, `data-testid="report-sheet"`), 0);
  assert.equal(count(html, `<td class="code">`), plan.parts.length);
  assert.ok(html.includes("MELAMINA KOR BLANCO 15mm"), "the melamine still comes from the catalog");
  // Out of date, parts left out, and projects cut along are all said.
  const warned = reportOf(kitchen(), true, {
    stale: true,
    missing: [{ label: "Lateral", L: 300, W: 60, missing: 2 }],
    extras: [{ title: "Closet", quantity: 2 }],
  }).html;
  assert.ok(warned.includes("Vuelve a optimizar antes de cortar"));
  assert.ok(warned.includes("Lateral · 300 × 60 cm · faltan 2"));
  assert.ok(warned.includes("Closet × 2"));
});

test("report: text from the project cannot break the document", () => {
  const { html } = reportOf(kitchen(`Cocina <script>alert(1)</script> "A" \\ de Ana`));
  assert.equal(count(html, "<script>alert(1)</script>"), 0);
  assert.ok(html.includes("Cocina &lt;script&gt;alert(1)&lt;/script&gt; &quot;A&quot;"));
  assert.ok(html.includes(`\\"A\\" \\\\ de Ana"`), "quotes and backslashes are escaped in the page footer");
  assert.equal(count(html, "<script>"), 1, "only the report's own script");
  assert.ok(buildCutReportHtml({
    title: "", docId: "x", generatedAt: AT, plan: { parts: [], sheets: [] }, setup: DEFAULT_CUT_SETUP, kerfCm: KERF, logoUrl: null,
  }).includes("Proyecto sin nombre"));
});

test("report: file name and banding meters", () => {
  assert.equal(cutReportFileName("Cocina en U de la foto", AT), "hoja-de-corte-cocina-en-u-de-la-foto-20261209");
  assert.equal(cutReportFileName("  ¡Ñandú & Cía.!  ", AT), "hoja-de-corte-nandu-cia-20261209");
  assert.equal(cutReportFileName("", AT), "hoja-de-corte-proyecto-20261209");
  // Two copies of a 200 × 50 part banded on one long side and both short ones.
  const banding = { top: true, bottom: true, left: true, right: false };
  assert.equal(bandingMeters({ L: 200, W: 50, qty: 2, banding }), 6);
});
