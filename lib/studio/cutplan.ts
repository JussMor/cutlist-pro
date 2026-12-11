/**
 * lib/studio/cutplan.ts
 * From a project to what the optimizer cuts: every part with the sheet it is
 * cut from, and the sheets in use. One sheet per melamine, never merged: two
 * colors of the same board size are two different sheets.
 */
import type {
  CutResult,
  Panel,
  PanelRole,
  PricingConfig,
  StockSheet,
} from "../domain/types";
import { applyGrainDirection } from "../optimizer/grain";
import { computeDespiece, type PanelRoleStudio, type StudioPanel } from "./despiece";
import type {
  CutSetup,
  ManualPanel,
  MaterialGroup,
  SavedOptimization,
  StudioDocument,
} from "./document";
import { groupOfRole, sheetIdForPart } from "./materials";
import { sheetSizeFor } from "./sheets";

export const ROLE_LABELS: Record<PanelRoleStudio, string> = {
  "back-panel": "Fondo",
  "horizontal-deck": "Tapa / base / repisa",
  "vertical-side": "Lateral",
  door: "Puerta",
  "drawer-front": "Frente de cajón",
  "drawer-side": "Lateral de cajón",
  "drawer-back": "Trasera de cajón",
  "drawer-bottom": "Fondo de cajón",
  "drawer-inner-front": "Frente interno",
  "fixed-panel": "Panel / tapa",
};

const ROLE_MAP: Record<PanelRoleStudio, PanelRole> = {
  "back-panel": "back",
  "horizontal-deck": "shelf",
  "vertical-side": "side",
  door: "door",
  "drawer-front": "drawer-front",
  "drawer-side": "drawer-side",
  "drawer-back": "drawer-back",
  "drawer-bottom": "drawer-bottom",
  "drawer-inner-front": "drawer-front",
  "fixed-panel": "top",
};

export type Banding = Panel["banding"];

const NONE: Banding = { top: false, bottom: false, left: false, right: false };
const ALL: Banding = { top: true, bottom: true, left: true, right: true };
const FRONT_EDGE: Banding = { top: false, bottom: false, left: true, right: false };

/** Edges banded unless the user says otherwise: the ones that stay in sight. */
export const ROLE_BANDING: Record<PanelRoleStudio, Banding> = {
  "vertical-side": FRONT_EDGE,
  "horizontal-deck": FRONT_EDGE,
  door: ALL,
  "drawer-front": ALL,
  "drawer-side": { top: true, bottom: false, left: false, right: false },
  "back-panel": NONE,
  "drawer-back": NONE,
  "drawer-bottom": NONE,
  "drawer-inner-front": NONE,
  "fixed-panel": ALL,
};

/** One row of the parts list, with everything decided. */
export interface PlanPart {
  /** Optimizer panel id. */
  id: string;
  /** Key the color and banding of this part are stored under, in its own project. */
  key: string;
  badge: string;
  label: string;
  role: PanelRoleStudio | null;
  /** Where the row is listed: a color group, or hand-added. */
  group: MaterialGroup | "manual";
  L: number;
  W: number;
  /** cm */
  thickness: number;
  qty: number;
  banding: Banding;
  /** The sheet it is cut from; null only while the catalog is empty. */
  sheetId: number | null;
  /** The sheet it would take from its group or the piece. */
  inheritedSheetId: number | null;
  /** Set for a part of another project cut along with this one. */
  source?: { docId: string; title: string; tag: string };
  manual?: ManualPanel;
}

export interface CutPlan {
  parts: PlanPart[];
  /** What the optimizer receives. */
  panels: Panel[];
  sheets: StockSheet[];
  /** The sheet of the whole piece: chosen, or the catalog's first melamine. */
  mainId: number | null;
}

export interface CutPlanExtra {
  doc: StudioDocument;
  quantity: number;
}

/** The sheet a new project starts on: the first melamine in stock, else the first sheet. */
export function defaultMainSheet(catalog: StockSheet[]): number | null {
  const melamine = catalog.filter((s) => /^\s*MELAMINA/i.test(s.name));
  const pick = melamine.find((s) => s.qty > 0) ?? melamine[0] ?? catalog[0];
  return pick?.odooId ?? null;
}

function partId(prefix: string, panel: StudioPanel): string {
  return `${prefix}-${panel.badge}-${panel.key.replace(/[^a-z0-9]+/gi, "-")}`;
}

const tagOf = (index: number) => (index < 26 ? String.fromCharCode(65 + index) : `D${index + 1}`);

export function buildCutPlan(input: {
  doc: StudioDocument;
  extras?: CutPlanExtra[];
  catalog: StockSheet[];
  setup: CutSetup;
}): CutPlan {
  const { doc, extras = [], catalog, setup } = input;
  const known = new Set(catalog.map((s) => s.odooId));
  const inCatalog = (id: number | null | undefined) => (id != null && known.has(id) ? id : null);
  const mainId = inCatalog(doc.materials?.main) ?? defaultMainSheet(catalog);

  const parts: PlanPart[] = [];
  const addDoc = (source: StudioDocument, units: number, tag: string | null) => {
    const plan = source.materials;
    // Another project keeps its own colors; what it leaves open follows this piece.
    const fallback = inCatalog(plan?.main) ?? mainId;
    for (const panel of computeDespiece(source).panels) {
      const inherited =
        inCatalog(sheetIdForPart({ ...plan, parts: {} }, panel.key, panel.role)) ?? fallback;
      const sheetId = inCatalog(plan?.parts?.[panel.key]) ?? inherited;
      parts.push({
        id: partId(tag ? `studio-${source.id}` : "studio", panel),
        key: panel.key,
        badge: tag ? `${tag}·${panel.badge}` : panel.badge,
        label: ROLE_LABELS[panel.role],
        role: panel.role,
        group: groupOfRole(panel.role),
        L: panel.height,
        W: panel.width,
        thickness: panel.thickness,
        qty: panel.qty * units,
        banding: source.bandingOverrides?.[panel.key] ?? panel.banding ?? ROLE_BANDING[panel.role],
        sheetId,
        inheritedSheetId: inherited,
        source: tag ? { docId: source.id, title: source.title, tag } : undefined,
      });
    }
  };

  // Several identical pieces of this design: every part times their number.
  addDoc(doc, Math.max(1, Math.floor(setup.copies ?? 1)), null);
  for (const manual of doc.manualPanels ?? []) {
    const key = `manual-${manual.id}`;
    parts.push({
      id: key,
      key,
      badge: "M",
      label: manual.label || "Pieza extra",
      role: null,
      group: "manual",
      L: manual.L,
      W: manual.W,
      thickness: manual.thickness,
      qty: manual.qty,
      banding: manual.banding,
      sheetId: inCatalog(doc.materials?.parts?.[key]) ?? mainId,
      inheritedSheetId: mainId,
      manual,
    });
  }
  extras.forEach((extra, index) => {
    const units = Number.isFinite(extra.quantity) && extra.quantity > 0 ? Math.floor(extra.quantity) : 1;
    addDoc(extra.doc, units, tagOf(index));
  });

  const panels: Panel[] = parts.map((part) =>
    applyGrainDirection(
      {
        id: part.id,
        label: `${part.badge} ${part.label}`,
        role: part.role ? ROLE_MAP[part.role] : "shelf",
        qty: part.qty,
        L: part.L,
        W: part.W,
        banding: part.banding,
        stockSheetId: part.sheetId,
      },
      setup.grain,
    ),
  );

  const used = new Set(parts.map((p) => p.sheetId).filter((id): id is number => id != null));
  const sheets = catalog
    .filter((s) => used.has(s.odooId))
    .map((s) => {
      const size = sheetSizeFor(s, setup);
      return { ...s, L: size.L, W: size.W };
    });

  return { parts, panels, sheets, mainId };
}

/**
 * Fingerprint of one optimization: the parts, their sheets, and every setting
 * that changes the layout or the price. A saved result with another
 * fingerprint no longer matches the project.
 */
export function cutSignature(
  plan: Pick<CutPlan, "panels" | "sheets">,
  setup: Pick<CutSetup, "split" | "trimCm">,
  pricing: PricingConfig,
): string {
  const text = JSON.stringify([
    plan.panels.map((p) => [p.id, p.qty, p.L, p.W, p.stockSheetId ?? 0, p.grainDirection ?? "none",
      [p.banding.top, p.banding.bottom, p.banding.left, p.banding.right].map(Number).join("")]),
    plan.sheets.map((s) => [s.odooId, s.L, s.W, s.pricePerSheet]),
    setup.split,
    setup.trimCm ?? 0,
    pricing,
  ]);
  let a = 2166136261;
  let b = 5381;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 16777619);
    b = (Math.imul(b, 33) + c) | 0;
  }
  return `${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`;
}

/** A result ready to keep with the project. */
export function toSavedOptimization(
  result: CutResult,
  plan: Pick<CutPlan, "panels">,
  signature: string,
  savedAt: number,
): SavedOptimization {
  return {
    savedAt,
    signature,
    result,
    labels: Object.fromEntries(plan.panels.map((p) => [p.id, p.label])),
  };
}

/** Label of a placed piece: its id is the panel id plus "-<copy>". */
export function placedLabel(labels: Record<string, string>, placedId: string): string {
  const direct = labels[placedId];
  if (direct) return direct;
  const cut = placedId.lastIndexOf("-");
  return (cut > 0 ? labels[placedId.slice(0, cut)] : undefined) ?? placedId;
}

/** Sheets used per melamine, in the order the optimizer returned them. */
export function sheetsByMaterial(result: CutResult): { sheet: StockSheet; count: number }[] {
  const byId = new Map<number, { sheet: StockSheet; count: number }>();
  for (const placed of result.sheets) {
    const entry = byId.get(placed.sheet.odooId);
    if (entry) entry.count += 1;
    else byId.set(placed.sheet.odooId, { sheet: placed.sheet, count: 1 });
  }
  return Array.from(byId.values());
}

/** Parts the optimizer could not place, with how many copies are missing. */
export function unplacedParts(
  result: CutResult,
  panels: Panel[],
): { id: string; label: string; L: number; W: number; missing: number }[] {
  if (result.stats.unplacedPanels === 0) return [];
  const placed: Record<string, number> = {};
  for (const sheet of result.sheets) {
    for (const p of sheet.placed) {
      const cut = p.panelId.lastIndexOf("-");
      const id = cut > 0 ? p.panelId.slice(0, cut) : p.panelId;
      placed[id] = (placed[id] ?? 0) + 1;
    }
  }
  return panels
    .filter((p) => (placed[p.id] ?? 0) < p.qty)
    .map((p) => ({ id: p.id, label: p.label, L: p.L, W: p.W, missing: p.qty - (placed[p.id] ?? 0) }));
}

/** Board thickness written in a sheet's name ("... 15mm", "MDF 4 mm"), in mm; null when it does not say. */
export function sheetThicknessMm(name: string): number | null {
  const m = /(\d+(?:[.,]\d+)?)\s*mm\b/i.exec(name);
  return m ? Number(m[1].replace(",", ".")) : null;
}

export interface ThicknessMismatch {
  sheetId: number;
  sheetName: string;
  sheetMm: number;
  /** Parts drawn at another thickness than the sheet they are cut from. */
  parts: { id: string; label: string; badge: string; mm: number; qty: number }[];
}

/**
 * Parts whose thickness is not the thickness of their sheet: a 4 mm drawer
 * bottom on a 15 mm board, an 18 mm piece on a 15 mm board. Only sheets that
 * state their thickness in the name are checked.
 */
export function thicknessMismatches(plan: Pick<CutPlan, "parts">, catalog: StockSheet[]): ThicknessMismatch[] {
  const bySheet = new Map<number, ThicknessMismatch>();
  for (const part of plan.parts) {
    if (part.sheetId == null) continue;
    const sheet = catalog.find((s) => s.odooId === part.sheetId);
    const sheetMm = sheet ? sheetThicknessMm(sheet.name) : null;
    if (!sheet || sheetMm == null) continue;
    const mm = Math.round(part.thickness * 100) / 10;
    if (Math.abs(mm - sheetMm) < 0.5) continue;
    const entry = bySheet.get(sheet.odooId) ?? { sheetId: sheet.odooId, sheetName: sheet.name, sheetMm, parts: [] };
    entry.parts.push({ id: part.id, label: part.label, badge: part.badge, mm, qty: part.qty });
    bySheet.set(sheet.odooId, entry);
  }
  return Array.from(bySheet.values());
}

/** Sheets an optimization uses beyond what the catalog has in stock. */
export function stockShortfalls(
  result: CutResult,
  catalog: StockSheet[],
): { sheetId: number; name: string; needed: number; inStock: number }[] {
  return sheetsByMaterial(result).flatMap(({ sheet, count }) => {
    const inStock = catalog.find((s) => s.odooId === sheet.odooId)?.qty;
    return inStock != null && count > inStock ? [{ sheetId: sheet.odooId, name: sheet.name, needed: count, inStock }] : [];
  });
}
