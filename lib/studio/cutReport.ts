/**
 * lib/studio/cutReport.ts
 * The cut sheet as one self-contained HTML document: what to buy, every part,
 * every sheet drawn with its parts numbered, and the order of the cuts.
 * It prints on A4 and is saved as a PDF from the browser's print dialog.
 *
 * Built from the cut plan and the saved optimization with plain string
 * templates: the same input always gives the same document.
 */
import type { CutStep, PlacedPanel, PlacedSheet, StockSheet } from "@/lib/domain/types";

import { placedLabel, sheetsByMaterial, type Banding, type CutPlan, type PlanPart } from "./cutplan";
import type { CutSetup, SavedOptimization } from "./document";
import { melamineColor, shortSheetName } from "./materials";

/** The company the report is issued by, and its logo as served by its own website. */
export const REPORT_BRAND = {
  name: "Panelex Center",
  logoUrl: "https://www.panelexcenter.com/web/image/website/1/logo/Panelex%20Center",
  site: "www.panelexcenter.com",
} as const;

export interface CutReportInput {
  title: string;
  docId: string;
  /** Milliseconds; the moment the report is made. */
  generatedAt: number;
  plan: Pick<CutPlan, "parts" | "sheets">;
  setup: CutSetup;
  kerfCm: number;
  bandingType?: string;
  /** The saved optimization; without one the report lists the parts alone. */
  saved?: SavedOptimization;
  /** The project changed after the optimization was saved. */
  stale?: boolean;
  /** Parts the optimizer could not place. */
  missing?: { label: string; L: number; W: number; missing: number }[];
  /** Other projects cut along with this one. */
  extras?: { title: string; quantity: number }[];
  /** null leaves the logo out; the company name is always printed. */
  logoUrl?: string | null;
}

const SPLIT_LABEL: Record<string, string> = {
  "vertical-first": "Normal (primero a lo largo)",
  "horizontal-first": "Invertido (primero a lo ancho)",
  "short-side-first": "Lado menor primero",
  "auto-best": "El mejor de los tres",
};
const GRAIN_LABEL: Record<string, string> = {
  none: "Libre (la pieza puede girar)",
  vertical: "Vertical",
  horizontal: "Horizontal",
};

const esc = (v: unknown) =>
  String(v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
/** A string for a CSS `content` value; angle brackets go as escapes, so it cannot close the style element. */
const cssText = (v: string) =>
  `"${v.replace(/[\\"]/g, "\\$&").replace(/[\r\n]+/g, " ").replace(/</g, "\\3c ").replace(/>/g, "\\3e ")}"`;
const n1 = (v: number) => String(Number(v.toFixed(1)));
const n2 = (v: number) => v.toFixed(2);
const two = (v: number) => String(v).padStart(2, "0");

function dateText(ms: number): string {
  const d = new Date(ms);
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** File name of the report: "hoja-de-corte-<project>-<yyyymmdd>". No extension. */
export function cutReportFileName(title: string, generatedAt: number): string {
  const slug =
    title
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "proyecto";
  const d = new Date(generatedAt);
  return `hoja-de-corte-${slug}-${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}`;
}

/** Meters of edge banding of one part row (all its copies). */
export function bandingMeters(part: Pick<PlanPart, "L" | "W" | "qty" | "banding">): number {
  const b = part.banding;
  const across = (b.top ? 1 : 0) + (b.bottom ? 1 : 0);
  const along = (b.left ? 1 : 0) + (b.right ? 1 : 0);
  return (part.qty * (across * part.W + along * part.L)) / 100;
}

/** "2L + 1A": banded edges along the length and across the width. */
function bandingText(b: Banding): string {
  const along = (b.left ? 1 : 0) + (b.right ? 1 : 0);
  const across = (b.top ? 1 : 0) + (b.bottom ? 1 : 0);
  if (along + across === 0) return "Sin canto";
  if (along === 2 && across === 2) return "4 lados";
  return [along ? `${along}L` : "", across ? `${across}A` : ""].filter(Boolean).join(" + ");
}

/** A part seen flat, length upright, with its banded edges drawn thick. */
function bandingGlyph(b: Banding): string {
  const on = "#e08a00";
  const off = "#c9c5bf";
  const edge = (x1: number, y1: number, x2: number, y2: number, banded: boolean) =>
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${banded ? on : off}" stroke-width="${banded ? 2.4 : 0.8}" stroke-linecap="round"/>`;
  return (
    `<svg class="glyph" viewBox="0 0 16 22" aria-hidden="true">` +
    edge(3, 2, 13, 2, b.top) +
    edge(3, 20, 13, 20, b.bottom) +
    edge(3, 2, 3, 20, b.left) +
    edge(13, 2, 13, 20, b.right) +
    `</svg>`
  );
}

/** A board color lightened for paper: the sheet reads without spending ink. */
function paperTint(hex: string, keep = 0.3): string {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(255 - (255 - c) * keep);
  const r = mix((n >> 16) & 255);
  const g = mix((n >> 8) & 255);
  const b = mix(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

const basePanelId = (placedId: string) => {
  const cut = placedId.lastIndexOf("-");
  return cut > 0 ? placedId.slice(0, cut) : placedId;
};

/** Banded edges of a placed part as they lie on the sheet: [top, right, bottom, left]. */
function placedEdges(p: PlacedPanel, part: PlanPart | undefined): [boolean, boolean, boolean, boolean] {
  if (!part) return [false, false, false, false];
  const b = part.banding;
  const upright = Math.abs(p.h - part.L) < 0.06 && Math.abs(p.w - part.W) < 0.06;
  const lying = Math.abs(p.w - part.L) < 0.06 && Math.abs(p.h - part.W) < 0.06;
  const turned = upright && !lying ? false : lying && !upright ? true : p.rotated;
  // Upright: the length runs down the sheet. Turned a quarter: top goes right.
  return turned ? [b.left, b.top, b.right, b.bottom] : [b.top, b.right, b.bottom, b.left];
}

function usedPercent(sheet: PlacedSheet): number {
  const area = sheet.sheet.L * sheet.sheet.W;
  if (area <= 0) return 0;
  return Math.min(100, (sheet.placed.reduce((sum, p) => sum + p.w * p.h, 0) / area) * 100);
}

/** Parts of a sheet in reading order: top to bottom, then left to right. */
function numbered(sheet: PlacedSheet): { n: number; p: PlacedPanel }[] {
  return [...sheet.placed]
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((p, i) => ({ n: i + 1, p }));
}

function sheetDrawing(
  sheet: PlacedSheet,
  parts: Map<string, PlanPart>,
  mode: "parts" | "cuts",
): string {
  const { W, L } = sheet.sheet;
  const tint = paperTint(melamineColor(sheet.sheet.name));
  const pad = 9;
  const out: string[] = [];
  out.push(
    `<svg class="sheet-svg ${mode}" viewBox="${-pad} ${-pad} ${W + pad * 2} ${L + pad * 2}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(sheet.sheet.name)}">`,
    `<defs><pattern id="waste" patternUnits="userSpaceOnUse" width="5" height="5" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="5" stroke="#b9b4ad" stroke-width="0.7"/></pattern></defs>`,
    `<rect x="0" y="0" width="${W}" height="${L}" fill="url(#waste)" stroke="#1a1918" stroke-width="0.9"/>`,
    // Size of the sheet, outside its edges.
    `<text x="${W / 2}" y="-3" font-size="5" text-anchor="middle" fill="#1a1918">${n1(W)} cm</text>`,
    `<text transform="translate(-3 ${L / 2}) rotate(-90)" font-size="5" text-anchor="middle" fill="#1a1918">${n1(L)} cm</text>`,
  );
  for (const { n, p } of numbered(sheet)) {
    const part = parts.get(basePanelId(p.panelId));
    out.push(
      `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" fill="${mode === "parts" ? tint : "#ffffff"}" stroke="#1a1918" stroke-width="0.6"/>`,
    );
    if (mode === "parts") {
      const [top, right, bottom, left] = placedEdges(p, part);
      const band = (x1: number, y1: number, x2: number, y2: number) =>
        `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#e08a00" stroke-width="1.6"/>`;
      const i = 1.1; // inside the part, so two neighbors stay apart
      if (top) out.push(band(p.x + i, p.y + i, p.x + p.w - i, p.y + i));
      if (bottom) out.push(band(p.x + i, p.y + p.h - i, p.x + p.w - i, p.y + p.h - i));
      if (left) out.push(band(p.x + i, p.y + i, p.x + i, p.y + p.h - i));
      if (right) out.push(band(p.x + p.w - i, p.y + i, p.x + p.w - i, p.y + p.h - i));
    }
    // The number always; the code and the size when there is room.
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    const small = Math.min(p.w, p.h) < 9;
    const roomy = p.w >= 30 && p.h >= 20;
    const tall = !roomy && p.h >= 30 && p.w >= 11;
    const badge = part?.badge ?? "";
    if (mode === "cuts") {
      out.push(`<text x="${cx}" y="${cy + 1.6}" font-size="${small ? 3.4 : 5}" text-anchor="middle" fill="#8a857e">${n}</text>`);
    } else if (roomy) {
      out.push(
        `<text x="${cx}" y="${cy - 2.5}" font-size="8" font-weight="700" text-anchor="middle" fill="#1a1918">${n}</text>`,
        `<text x="${cx}" y="${cy + 4}" font-size="4.6" text-anchor="middle" fill="#1a1918">${esc(badge)} · ${n1(p.h)} × ${n1(p.w)}</text>`,
      );
    } else if (tall) {
      out.push(
        `<g transform="translate(${cx} ${cy}) rotate(-90)">` +
          `<text x="0" y="-1" font-size="7" font-weight="700" text-anchor="middle" fill="#1a1918">${n}</text>` +
          `<text x="0" y="4.6" font-size="4.2" text-anchor="middle" fill="#1a1918">${esc(badge)} · ${n1(p.h)} × ${n1(p.w)}</text>` +
          `</g>`,
      );
    } else {
      out.push(
        `<text x="${cx}" y="${cy + (small ? 1.3 : 2)}" font-size="${small ? 3.6 : 6}" font-weight="700" text-anchor="middle" fill="#1a1918">${n}</text>`,
      );
    }
  }
  if (mode === "cuts") {
    for (const step of sheet.cutSteps ?? []) {
      const mx = (step.x1 + step.x2) / 2;
      const my = (step.y1 + step.y2) / 2;
      out.push(
        `<line x1="${step.x1}" y1="${step.y1}" x2="${step.x2}" y2="${step.y2}" stroke="#c81e1e" stroke-width="0.8" stroke-dasharray="3 1.6"/>`,
        `<circle cx="${mx}" cy="${my}" r="3.6" fill="#ffffff" stroke="#c81e1e" stroke-width="0.6"/>`,
        `<text x="${mx}" y="${my + 1.5}" font-size="4.2" font-weight="700" text-anchor="middle" fill="#c81e1e">${step.order}</text>`,
      );
    }
  }
  out.push(`</svg>`);
  return out.join("");
}

function stepRow(step: CutStep, labels: Record<string, string>): string {
  const vertical = step.orientation === "vertical";
  // A vertical cut runs down the sheet at a distance from its left edge.
  const at = vertical ? step.x1 : step.y1;
  return (
    `<tr><td class="num strong">${step.order}</td>` +
    `<td>${vertical ? "A lo largo" : "A lo ancho"}</td>` +
    `<td class="num">${n1(at)} cm ${vertical ? "desde la izquierda" : "desde arriba"}</td>` +
    `<td class="num">${n1(step.length)}</td>` +
    `<td>${esc(placedLabel(labels, step.panelId))}</td>` +
    `<td class="check"><span class="box"></span></td></tr>`
  );
}

const CSS = `
*{box-sizing:border-box}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;background:#e9e6e1;color:#1a1918;font:10pt/1.4 Inter,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}
.bar{position:sticky;top:0;z-index:5;display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:10px 14px;background:#1a1918;color:#f2efea}
.bar button,.bar a{appearance:none;border:0;border-radius:999px;padding:9px 16px;font:600 10.5pt/1 inherit;cursor:pointer;text-decoration:none}
.bar button{background:#ffb800;color:#17120a}
.bar a{background:#33302d;color:#f2efea}
.bar span{font-size:9pt;color:#b9b4ad}
.doc{max-width:210mm;margin:14px auto;padding:12mm;background:#fff;box-shadow:0 2px 18px rgba(0,0,0,.14)}
h1,h2,h3,p{margin:0}
.head{display:flex;align-items:center;gap:14px;padding-bottom:10px;border-bottom:3px solid #ffb800}
.logo{width:20mm;height:20mm;object-fit:contain;flex:none}
.brand{font-size:9pt;letter-spacing:.14em;text-transform:uppercase;color:#6b665f}
.head h1{font-size:21pt;line-height:1.1;letter-spacing:-.01em}
.head .project{font-size:12pt;font-weight:600;margin-top:2px}
.head .right{margin-left:auto;text-align:right;font-size:8.5pt;color:#4b4741;white-space:nowrap}
.head .right b{display:block;font-size:10pt;color:#1a1918}
.warn{margin-top:10px;padding:8px 10px;border:1.5px solid #c81e1e;border-radius:6px;color:#8f1414;font-weight:600;font-size:9.5pt}
.warn ul{margin:4px 0 0;padding-left:18px;font-weight:400}
h2{margin-top:16px;padding-bottom:4px;border-bottom:1px solid #1a1918;font-size:12.5pt;display:flex;align-items:baseline;gap:8px}
h2 small{font-weight:400;font-size:9pt;color:#6b665f}
h3{margin-top:10px;font-size:10.5pt}
.tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:8px}
.tile{border:1px solid #cfcac3;border-radius:6px;padding:6px 8px}
.tile span{display:block;font-size:8pt;color:#6b665f}
.tile b{font-size:15pt;line-height:1.15;font-variant-numeric:tabular-nums}
.tile b small{font-size:8.5pt;font-weight:500;color:#6b665f;margin-left:2px}
.tile.key{background:#fff6dc;border-color:#ffb800}
.meta{display:grid;grid-template-columns:repeat(3,1fr);gap:4px 14px;margin-top:8px;font-size:9.5pt}
.meta div span{color:#6b665f}
table{width:100%;border-collapse:collapse;margin-top:6px;font-size:9pt}
th{text-align:left;font-size:7.8pt;font-weight:600;text-transform:uppercase;letter-spacing:.04em;color:#4b4741;border-bottom:1.2px solid #1a1918;padding:3px 5px}
td{padding:3.5px 5px;border-bottom:.6px solid #d8d3cc;vertical-align:middle}
tr{break-inside:avoid}
thead{display:table-header-group}
.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.strong{font-weight:700}
.code{font-weight:700;white-space:nowrap}
.group td{background:#f3f0eb;font-weight:700;border-bottom:1px solid #1a1918}
.total td{border-top:1.2px solid #1a1918;border-bottom:0;font-weight:700}
.sw{display:inline-block;width:10px;height:10px;border-radius:50%;border:.6px solid #1a1918;vertical-align:-1px;margin-right:5px}
.glyph{width:11px;height:15px;vertical-align:-3px;margin-right:4px}
.tag{display:inline-block;border:.8px solid #1a1918;border-radius:3px;padding:0 4px;font-size:7.5pt;font-weight:700;margin-left:4px}
.check{width:9mm;text-align:center}
.box{display:inline-block;width:11px;height:11px;border:1px solid #1a1918;border-radius:2px}
.sheet{break-before:page;page-break-before:always;margin-top:18px}
.sheet-head{display:flex;align-items:center;gap:10px;padding-bottom:5px;border-bottom:2px solid #1a1918}
.sheet-head .no{font-size:20pt;font-weight:800;line-height:1}
.sheet-head .name{font-size:12pt;font-weight:700}
.sheet-head .sub{font-size:9pt;color:#4b4741}
.sheet-head .use{margin-left:auto;text-align:right;font-size:9pt;color:#4b4741}
.sheet-head .use b{display:block;font-size:14pt;color:#1a1918}
.sheet-svg{display:block;width:100%;margin:8px auto 0}
.sheet-svg.parts{max-height:150mm}
.sheet-svg.cuts{max-height:95mm}
.legend{display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:5px;font-size:8pt;color:#4b4741}
.legend i{display:inline-block;width:16px;height:0;border-top:2.4px solid #e08a00;vertical-align:middle;margin-right:4px}
.legend i.cut{border-top:1.6px dashed #c81e1e}
.legend i.waste{height:8px;border:.6px solid #1a1918;background:repeating-linear-gradient(45deg,#b9b4ad 0 1px,#fff 1px 4px)}
.cuts-block{break-inside:avoid;margin-top:12px}
.notes{margin-top:8px;padding-left:16px;font-size:9pt}
.signs{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-top:22mm;break-inside:avoid}
.signs div{border-top:1px solid #1a1918;padding-top:4px;font-size:8.5pt;color:#4b4741}
.foot{margin-top:14px;font-size:8pt;color:#6b665f;text-align:center}
@media print{
  body{background:#fff}
  .bar{display:none}
  .doc{max-width:none;margin:0;padding:0;box-shadow:none}
}
`;

/** The whole report as an HTML document. */
export function buildCutReportHtml(input: CutReportInput): string {
  const { title, plan, setup, saved } = input;
  const name = title.trim() || "Proyecto sin nombre";
  const logoUrl = input.logoUrl === undefined ? REPORT_BRAND.logoUrl : input.logoUrl;
  const result = saved?.result;
  const labels = saved?.labels ?? {};
  const parts = plan.parts;
  const partById = new Map(parts.map((p) => [p.id, p]));

  const pieceCount = parts.reduce((sum, p) => sum + p.qty, 0);
  const partsArea = parts.reduce((sum, p) => sum + p.L * p.W * p.qty, 0) / 10000;
  const banding = result ? result.stats.totalBandingLength : parts.reduce((sum, p) => sum + bandingMeters(p), 0);
  const sheetNames = new Map<number, string>(plan.sheets.map((s) => [s.odooId, s.name]));
  for (const s of result?.sheets ?? []) sheetNames.set(s.sheet.odooId, s.sheet.name);
  const materialName = (id: number | null) => (id != null ? sheetNames.get(id) : undefined);

  const html: string[] = [];
  const fileName = cutReportFileName(name, input.generatedAt);
  html.push(
    `<!doctype html><html lang="es"><head><meta charset="utf-8">`,
    `<meta name="viewport" content="width=device-width, initial-scale=1">`,
    `<title>${esc(`Hoja de corte · ${name}`)}</title>`,
    `<style>${CSS}@page{size:A4;margin:13mm 12mm 15mm;` +
      `@bottom-left{content:${cssText(`${REPORT_BRAND.name} · Hoja de corte · ${name}`)};font:8pt Inter,system-ui,sans-serif;color:#6b665f}` +
      `@bottom-right{content:"Página " counter(page) " de " counter(pages);font:8pt Inter,system-ui,sans-serif;color:#6b665f}}</style>`,
    `</head><body>`,
    `<div class="bar" data-testid="report-bar">` +
      `<button type="button" id="report-print" data-testid="report-print">Guardar como PDF o imprimir</button>` +
      `<a id="report-save" data-testid="report-save" href="#" download="${esc(fileName)}.html">Descargar archivo</a>` +
      `<span>En la ventana de impresión elige “Guardar como PDF”.</span></div>`,
    `<main class="doc">`,
  );

  // ── Head ───────────────────────────────────────────────────────────────────
  html.push(
    `<header class="head">`,
    logoUrl ? `<img class="logo" src="${esc(logoUrl)}" alt="${esc(REPORT_BRAND.name)}" onerror="this.style.display='none'">` : "",
    `<div><div class="brand">${esc(REPORT_BRAND.name)}</div><h1>Hoja de corte</h1><div class="project">${esc(name)}</div></div>`,
    `<div class="right"><b>${esc(dateText(input.generatedAt))}</b>Código ${esc(input.docId)}<br>${esc(REPORT_BRAND.site)}</div>`,
    `</header>`,
  );

  const warnings: string[] = [];
  if (!result) warnings.push("Este proyecto no tiene una optimización guardada: el reporte lista las piezas, sin planchas ni cortes.");
  if (result && input.stale) warnings.push("El proyecto cambió después de la última optimización. Vuelve a optimizar antes de cortar.");
  const missing = input.missing ?? [];
  if (warnings.length > 0 || missing.length > 0) {
    html.push(`<div class="warn" data-testid="report-warning">`);
    for (const w of warnings) html.push(`<div>${esc(w)}</div>`);
    if (missing.length > 0) {
      html.push(
        `<div>Piezas que no entraron en las planchas:</div><ul>`,
        ...missing.map((m) => `<li>${esc(m.label)} · ${n1(m.L)} × ${n1(m.W)} cm · faltan ${m.missing}</li>`),
        `</ul>`,
      );
    }
    html.push(`</div>`);
  }

  // ── Summary ────────────────────────────────────────────────────────────────
  const tile = (label: string, value: string, unit = "", key = false) =>
    `<div class="tile${key ? " key" : ""}"><span>${esc(label)}</span><b>${esc(value)}${unit ? `<small>${esc(unit)}</small>` : ""}</b></div>`;
  html.push(`<h2>Resumen</h2><div class="tiles" data-testid="report-summary">`);
  if (result) html.push(tile("Planchas", String(result.sheets.length), "", true));
  html.push(tile("Piezas", String(pieceCount), "", !result), tile("Tipos de pieza", String(parts.length)));
  html.push(tile("Área de piezas", n2(partsArea), "m²"));
  if (result) {
    // Counted from what is on the sheets, so a part left out is not taken as used.
    const sheetArea = result.sheets.reduce((sum, s) => sum + s.sheet.L * s.sheet.W, 0);
    const placedArea = result.sheets.reduce((sum, s) => sum + s.placed.reduce((a, p) => a + p.w * p.h, 0), 0);
    const use = sheetArea > 0 ? Math.min(100, (placedArea / sheetArea) * 100) : 0;
    html.push(
      tile("Aprovechamiento", use.toFixed(1), "%"),
      tile("Desperdicio", (100 - use).toFixed(1), "%"),
      tile("Cortes", String(result.stats.totalCuts)),
      tile("Largo de corte", n1(result.stats.totalCutLength / 100), "m"),
    );
  }
  html.push(tile("Canto", n1(banding), "m"));
  if (result?.totalCost) html.push(tile("Total", `$${result.totalCost.total.toFixed(2)}`, "", true));
  html.push(`</div>`);

  html.push(
    `<div class="meta" data-testid="report-setup">`,
    `<div><span>Plancha:</span> ${
      plan.sheets.length > 0
        ? plan.sheets.map((s) => `${esc(shortSheetName(s.name))} ${n1(s.L)} × ${n1(s.W)}`).join(" · ")
        : `${n1(setup.sheetL)} × ${n1(setup.sheetW)}`
    } cm</div>`,
    (setup.trimCm ?? 0) > 0 ? `<div><span>Refilado:</span> ${n1(setup.trimCm ?? 0)} cm por lado</div>` : "",
    (setup.copies ?? 1) > 1 ? `<div><span>Muebles iguales:</span> ${setup.copies}</div>` : "",
    `<div><span>Orden de corte:</span> ${esc(SPLIT_LABEL[setup.split] ?? setup.split)}</div>`,
    `<div><span>Veta:</span> ${esc(GRAIN_LABEL[setup.grain] ?? setup.grain)}</div>`,
    `<div><span>Sierra:</span> ${n1(input.kerfCm * 10)} mm</div>`,
    input.bandingType ? `<div><span>Canto:</span> ${esc(input.bandingType)}</div>` : "",
    saved ? `<div><span>Optimizado:</span> ${esc(dateText(saved.savedAt))}</div>` : "",
    `</div>`,
  );
  const extras = input.extras ?? [];
  if (extras.length > 0) {
    html.push(
      `<p class="notes" style="padding-left:0"><b>Se corta junto con:</b> ${extras
        .map((e) => `${esc(e.title)} × ${e.quantity}`)
        .join(" · ")}</p>`,
    );
  }

  // ── What to buy ────────────────────────────────────────────────────────────
  if (result) {
    const used = new Map<number, { area: number; placed: number }>();
    for (const s of result.sheets) {
      const entry = used.get(s.sheet.odooId) ?? { area: 0, placed: 0 };
      entry.area += s.placed.reduce((sum, p) => sum + p.w * p.h, 0);
      entry.placed += s.placed.length;
      used.set(s.sheet.odooId, entry);
    }
    html.push(
      `<h2>Planchas a usar</h2><table data-testid="report-materials"><thead><tr>` +
        `<th>Melamina</th><th class="num">Planchas</th><th class="num">Medida (cm)</th><th class="num">Piezas</th><th class="num">Uso</th></tr></thead><tbody>`,
    );
    for (const { sheet, count } of sheetsByMaterial(result)) {
      const u = used.get(sheet.odooId) ?? { area: 0, placed: 0 };
      const total = sheet.L * sheet.W * count;
      html.push(
        `<tr><td><span class="sw" style="background:${melamineColor(sheet.name)}"></span>${esc(sheet.name)}</td>` +
          `<td class="num strong">${count}</td><td class="num">${n1(sheet.L)} × ${n1(sheet.W)}</td>` +
          `<td class="num">${u.placed}</td><td class="num">${total > 0 ? ((u.area / total) * 100).toFixed(0) : "0"}%</td></tr>`,
      );
    }
    html.push(`</tbody></table>`);
  }

  // ── Every part ─────────────────────────────────────────────────────────────
  html.push(
    `<h2>Lista de piezas <small>medidas en centímetros, largo × ancho</small></h2>`,
    `<table data-testid="report-parts"><thead><tr><th>N.º</th><th>Código</th><th>Pieza</th>` +
      `<th class="num">Largo</th><th class="num">Ancho</th><th class="num">Esp. (mm)</th><th class="num">Cant.</th>` +
      `<th>Canto</th><th class="num">Canto (m)</th><th class="num">Área (m²)</th><th class="check">✓</th></tr></thead><tbody>`,
  );
  const groups = new Map<string, { name: string; rows: PlanPart[] }>();
  for (const part of parts) {
    const key = String(part.sheetId ?? "none");
    const group = groups.get(key) ?? { name: materialName(part.sheetId) ?? "", rows: [] };
    group.rows.push(part);
    groups.set(key, group);
  }
  let row = 0;
  for (const [key, group] of groups) {
    const qty = group.rows.reduce((sum, p) => sum + p.qty, 0);
    const label = group.name || (key === "none" ? "Sin melamina elegida" : `Melamina ${key}`);
    html.push(
      `<tr class="group"><td colspan="11">${group.name ? `<span class="sw" style="background:${melamineColor(group.name)}"></span>` : ""}${esc(label)} · ${qty} ${qty === 1 ? "pieza" : "piezas"}</td></tr>`,
    );
    for (const part of group.rows) {
      row += 1;
      html.push(
        `<tr><td class="num">${row}</td><td class="code">${esc(part.badge)}</td>` +
          `<td>${esc(part.label)}${part.source ? `<span class="tag" title="${esc(part.source.title)}">${esc(part.source.tag)}</span>` : ""}</td>` +
          `<td class="num">${n1(part.L)}</td><td class="num">${n1(part.W)}</td><td class="num">${n1(part.thickness * 10)}</td>` +
          `<td class="num strong">${part.qty}</td>` +
          `<td>${bandingGlyph(part.banding)}${bandingText(part.banding)}</td>` +
          `<td class="num">${n2(bandingMeters(part))}</td><td class="num">${n2((part.L * part.W * part.qty) / 10000)}</td>` +
          `<td class="check"><span class="box"></span></td></tr>`,
      );
    }
  }
  html.push(
    `<tr class="total"><td colspan="6">Total</td><td class="num">${pieceCount}</td><td></td>` +
      `<td class="num">${n2(parts.reduce((sum, p) => sum + bandingMeters(p), 0))}</td><td class="num">${n2(partsArea)}</td><td></td></tr>`,
    `</tbody></table>`,
    `<ul class="notes"><li>Canto: <b>L</b> es un lado a lo largo de la pieza y <b>A</b> un lado a lo ancho. En el dibujo, el largo va de arriba abajo.</li>` +
      (parts.some((p) => p.source)
        ? `<li>Una letra junto al nombre marca una pieza de otro proyecto que se corta junto con este.</li>`
        : "") +
      `</ul>`,
  );

  // ── Every sheet ────────────────────────────────────────────────────────────
  if (result) {
    const perMaterial = new Map(sheetsByMaterial(result).map((m) => [m.sheet.odooId, m.count]));
    const seen = new Map<number, number>();
    result.sheets.forEach((placedSheet, index) => {
      const sheet: StockSheet = placedSheet.sheet;
      const nth = (seen.get(sheet.odooId) ?? 0) + 1;
      seen.set(sheet.odooId, nth);
      const ofColor = perMaterial.get(sheet.odooId) ?? 1;
      const steps = placedSheet.cutSteps ?? [];
      html.push(
        `<section class="sheet" data-testid="report-sheet">`,
        `<div class="sheet-head"><div class="no">${index + 1}<small style="font-size:10pt;font-weight:500"> / ${result.sheets.length}</small></div>` +
          `<div><div class="name"><span class="sw" style="background:${melamineColor(sheet.name)}"></span>${esc(sheet.name)}</div>` +
          `<div class="sub">${esc(shortSheetName(sheet.name))}${ofColor > 1 ? ` · plancha ${nth} de ${ofColor} de este color` : ""} · ${n1(sheet.L)} × ${n1(sheet.W)} cm · ${placedSheet.placed.length} piezas · ${steps.length} cortes</div></div>` +
          `<div class="use"><b>${usedPercent(placedSheet).toFixed(0)}%</b>usado</div></div>`,
        sheetDrawing(placedSheet, partById, "parts"),
        `<div class="legend"><span><i></i>Lado con canto</span><span><i class="waste"></i>Sobrante</span><span>Número = fila de la tabla</span></div>`,
        `<table><thead><tr><th>N.º</th><th>Código</th><th>Pieza</th><th class="num">Largo</th><th class="num">Ancho</th>` +
          `<th>Girada</th><th class="num">Desde la izquierda</th><th class="num">Desde arriba</th><th>Canto</th><th class="check">✓</th></tr></thead><tbody>`,
      );
      for (const { n, p } of numbered(placedSheet)) {
        const part = partById.get(basePanelId(p.panelId));
        const lying = part ? Math.abs(p.w - part.L) < 0.06 && Math.abs(p.h - part.W) >= 0.06 : p.rotated;
        html.push(
          `<tr><td class="num strong">${n}</td><td class="code">${esc(part?.badge ?? "")}</td>` +
            `<td>${esc(part?.label ?? placedLabel(labels, p.panelId))}</td>` +
            `<td class="num">${n1(part?.L ?? Math.max(p.w, p.h))}</td><td class="num">${n1(part?.W ?? Math.min(p.w, p.h))}</td>` +
            `<td>${lying || (!part && p.rotated) ? "Sí" : "No"}</td>` +
            `<td class="num">${n1(p.x)}</td><td class="num">${n1(p.y)}</td>` +
            `<td>${part ? bandingGlyph(part.banding) + bandingText(part.banding) : ""}</td>` +
            `<td class="check"><span class="box"></span></td></tr>`,
        );
      }
      html.push(`</tbody></table>`);
      if (steps.length > 0) {
        html.push(
          `<div class="cuts-block"><h3>Orden de los cortes · plancha ${index + 1}</h3>`,
          sheetDrawing(placedSheet, partById, "cuts"),
          `<div class="legend"><span><i class="cut"></i>Corte, con su número de paso</span></div></div>`,
          `<table><thead><tr><th>Paso</th><th>Sentido</th><th class="num">Posición</th><th class="num">Largo (cm)</th><th>Pieza que libera</th><th class="check">✓</th></tr></thead><tbody>`,
          ...steps.map((s) => stepRow(s, labels)),
          `<tr class="total"><td colspan="3">Total de la plancha</td><td class="num">${n1(steps.reduce((sum, s) => sum + s.length, 0))}</td><td colspan="2">${steps.length} cortes</td></tr>`,
          `</tbody></table>`,
        );
      }
      html.push(`</section>`);
    });
  }

  // ── Close ──────────────────────────────────────────────────────────────────
  html.push(
    `<div class="signs"><div>Elaborado por</div><div>Cortado por</div><div>Enchapado por</div><div>Revisado y recibido</div></div>`,
    `<p class="foot">${esc(REPORT_BRAND.name)} · ${esc(REPORT_BRAND.site)} · Hoja de corte generada el ${esc(dateText(input.generatedAt))}. Revisa las medidas antes de cortar.</p>`,
    `</main>`,
    `<script>(function(){var p=document.getElementById("report-print");if(p)p.addEventListener("click",function(){window.print()});` +
      `var s=document.getElementById("report-save");if(s)s.addEventListener("click",function(){` +
      `s.href=URL.createObjectURL(new Blob(["<!doctype html>"+document.documentElement.outerHTML],{type:"text/html;charset=utf-8"}))});})();</script>`,
    `</body></html>`,
  );
  return html.join("");
}
