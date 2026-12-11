/**
 * lib/studio/materials.ts
 * Melamine colors of a piece: which sheet every part is cut from, and the
 * color each sheet is drawn with. One plan feeds the design (2D and 3D), the
 * parts list and the optimizer, so they cannot disagree.
 *
 * A part takes its own sheet, else the sheet of its group (body, fronts,
 * drawers, backs), else the sheet of the whole piece.
 */
import { partOfBox, type PanelRoleStudio } from "./despiece";
import type { MaterialGroup, MaterialPlan, StudioDocument } from "./document";
import type { Box3D, BoxRole } from "./geometry";

export const MATERIAL_GROUPS: { id: MaterialGroup; label: string }[] = [
  { id: "body", label: "Cuerpo" },
  { id: "fronts", label: "Frentes" },
  { id: "drawers", label: "Cajones" },
  { id: "backs", label: "Fondos" },
];

const ROLE_GROUP: Record<PanelRoleStudio, MaterialGroup> = {
  "vertical-side": "body",
  "horizontal-deck": "body",
  door: "fronts",
  "drawer-front": "fronts",
  "fixed-panel": "fronts",
  "drawer-side": "drawers",
  "drawer-back": "drawers",
  "drawer-bottom": "drawers",
  "drawer-inner-front": "drawers",
  "back-panel": "backs",
};

export function groupOfRole(role: PanelRoleStudio): MaterialGroup {
  return ROLE_GROUP[role];
}

/** A catalog sheet, as much of it as a color choice needs. */
export interface SheetRef {
  odooId: number;
  name: string;
}

/** The sheet a part is cut from, or `fallback` when nothing is chosen for it. */
export function sheetIdForPart(
  plan: MaterialPlan | undefined,
  key: string,
  role: PanelRoleStudio | null,
  fallback: number | null = null,
): number | null {
  return (
    plan?.parts?.[key] ??
    (role ? plan?.groups?.[ROLE_GROUP[role]] : undefined) ??
    plan?.main ??
    fallback
  );
}

/** The sheet a group is cut from, or `fallback` when it follows an unset main. */
export function sheetIdForGroup(
  plan: MaterialPlan | undefined,
  group: MaterialGroup,
  fallback: number | null = null,
): number | null {
  return plan?.groups?.[group] ?? plan?.main ?? fallback;
}

// ── Mutations ────────────────────────────────────────────────────────────────

function finish(doc: StudioDocument, plan: MaterialPlan, picked?: SheetRef | null): StudioDocument {
  const used = new Set<number>();
  if (plan.main != null) used.add(plan.main);
  for (const id of Object.values(plan.groups ?? {})) if (id != null) used.add(id);
  for (const id of Object.values(plan.parts ?? {})) used.add(id);
  const names: Record<string, string> = {};
  for (const id of used) {
    const name = picked && picked.odooId === id ? picked.name : plan.names?.[String(id)];
    if (name) names[String(id)] = name;
  }
  const next: MaterialPlan = {};
  if (plan.main != null) next.main = plan.main;
  if (plan.groups && Object.keys(plan.groups).length > 0) next.groups = plan.groups;
  if (plan.parts && Object.keys(plan.parts).length > 0) next.parts = plan.parts;
  if (Object.keys(names).length > 0) next.names = names;
  const empty = Object.keys(next).length === 0;
  return { ...doc, materials: empty ? undefined : next, updatedAt: Date.now() };
}

/** The melamine of the whole piece. Groups and parts already on that sheet go back to following it. */
export function setMainMaterial(doc: StudioDocument, sheet: SheetRef | null): StudioDocument {
  const plan = doc.materials ?? {};
  if (!sheet) return finish(doc, { ...plan, main: undefined });
  const groups = Object.fromEntries(
    Object.entries(plan.groups ?? {}).filter(([, id]) => id !== sheet.odooId),
  ) as MaterialPlan["groups"];
  return finish(doc, { ...plan, main: sheet.odooId, groups }, sheet);
}

/** A different melamine for one group; null makes it follow the piece again. */
export function setGroupMaterial(
  doc: StudioDocument,
  group: MaterialGroup,
  sheet: SheetRef | null,
): StudioDocument {
  const plan = doc.materials ?? {};
  const groups = { ...(plan.groups ?? {}) };
  if (!sheet || sheet.odooId === plan.main) delete groups[group];
  else groups[group] = sheet.odooId;
  return finish(doc, { ...plan, groups }, sheet);
}

/**
 * A different melamine for one part; null makes it follow its group again.
 * `role` is null for a hand-added part, which follows the piece.
 */
export function setPartMaterial(
  doc: StudioDocument,
  key: string,
  role: PanelRoleStudio | null,
  sheet: SheetRef | null,
): StudioDocument {
  const plan = doc.materials ?? {};
  const parts = { ...(plan.parts ?? {}) };
  const inherited = sheetIdForPart({ ...plan, parts: {} }, key, role);
  if (!sheet || sheet.odooId === inherited) delete parts[key];
  else parts[key] = sheet.odooId;
  return finish(doc, { ...plan, parts }, sheet);
}

// ── Colors ───────────────────────────────────────────────────────────────────

/** Bare board, drawn when no melamine is chosen. */
export const NEUTRAL_BOARD = "#d7d2c8";

/**
 * Color words found in catalog names, longest first so "OLMO GRIS" wins over
 * "GRIS". The catalog carries no color of its own, so a name is all there is.
 */
const NAME_COLORS: [string, string][] = [
  ["OLMO GRIS", "#9b958b"],
  ["ROBLE GRIS", "#a39a8c"],
  ["GRIS OSCURO", "#55585b"],
  ["GRIS CLARO", "#b9bbbc"],
  ["CHOCOLATE", "#4a2f24"],
  ["ALUMINIO", "#b8bcc0"],
  ["ALMENDRA", "#e3d3b8"],
  ["CONCRETO", "#9a9a96"],
  ["DOLCETTO", "#5f4434"],
  ["AMARILLO", "#e8c53a"],
  ["TRIPLEX", "#d8b98a"],
  ["CEMENTO", "#9a9a96"],
  ["GRAFITO", "#45484b"],
  ["DUQUESA", "#b79a78"],
  ["BLANCO", "#f2f0eb"],
  ["WENGUE", "#3a2a22"],
  ["CEREZO", "#9c5a3c"],
  ["HABANA", "#7a5a3e"],
  ["MONACO", "#a59883"],
  ["GARDEN", "#8a8f6e"],
  ["MARFIL", "#ece3cd"],
  ["NEGRO", "#242322"],
  ["ROBLE", "#b08a5b"],
  ["NOGAL", "#6b4a32"],
  ["CAOBA", "#6e2f24"],
  ["CEDRO", "#a5623c"],
  ["CREMA", "#ebdfc6"],
  ["BEIGE", "#dccdb0"],
  ["ARENA", "#d8c7a6"],
  ["MAPLE", "#dcc096"],
  ["VERDE", "#5f8a5a"],
  ["CROMA", "#c9ccd0"],
  ["HAYA", "#d9b98a"],
  ["PINO", "#dcc08e"],
  ["TECA", "#a0703f"],
  ["AZUL", "#3f6ea8"],
  ["ROJO", "#b23a32"],
  ["CAFE", "#5a3d2c"],
  ["GRIS", "#8a8d90"],
  ["MDF", "#b89a74"],
];

function hslToHex(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/**
 * The color a sheet is drawn with, read from its catalog name. An unknown
 * name gets a steady, muted color of its own, so two sheets never look alike
 * by accident. It is a hint for telling sheets apart, not a sample.
 */
export function melamineColor(name: string): string {
  const upper = name.toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  for (const [word, color] of NAME_COLORS) if (upper.includes(word)) return color;
  let hash = 2166136261;
  for (let i = 0; i < upper.length; i += 1) {
    hash ^= upper.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hslToHex((hash >>> 0) % 360, 0.28, 0.58);
}

/** Catalog name without the product family: "MELAMINA KOR BLANCO 15mm" reads "Kor Blanco 15mm". */
export function shortSheetName(name: string): string {
  const bare = name.replace(/^\s*MELAMINA\s+/i, "").trim() || name.trim();
  return bare
    .toLowerCase()
    .replace(/(^|[\s/-])([a-záéíóúñ])/g, (_, lead: string, ch: string) => lead + ch.toUpperCase())
    .replace(/(\d+)\s*mm\b/gi, "$1 mm")
    .replace(/\bRh\b/g, "RH")
    .replace(/\bMdf\b/g, "MDF");
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
}

/** Ink that reads on top of a board color. */
export function inkOn(hex: string): string {
  return luminance(hex) > 0.55 ? "#1a1918" : "#f2efea";
}

/**
 * A board color lifted until it shows on the dark drawing: the 2D view is a
 * diagram, so a wengue front must still be seen.
 */
export function visibleOnDark(hex: string): string {
  const lum = luminance(hex);
  if (lum >= 0.3) return hex;
  const n = parseInt(hex.slice(1), 16);
  const mix = (0.3 - lum) / (1 - lum) + 0.12;
  const ch = (v: number) => Math.round(v + (255 - v) * mix).toString(16).padStart(2, "0");
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
}

const BOX_GROUP: Partial<Record<BoxRole, MaterialGroup>> = {
  side: "body",
  deck: "body",
  shelf: "body",
  "divider-panel": "body",
  "hanging-rail": "body",
  back: "backs",
  door: "fronts",
  "drawer-front": "fronts",
  "fixed-panel": "fronts",
  "door-stop": "fronts",
  top: "fronts",
  "drawer-side": "drawers",
  "drawer-back": "drawers",
  "drawer-bottom": "drawers",
  "drawer-inner-front": "drawers",
};

export interface DesignColors {
  /** Color of a group of parts. */
  group: (group: MaterialGroup) => string;
  /** Color of one 3D board, or null for a board that is not melamine (a metal bar). */
  box: (box: Box3D) => string | null;
}

/**
 * The colors the design is drawn with, or null while no melamine is chosen
 * (the design then keeps its plain look).
 */
export function designColors(plan: MaterialPlan | undefined): DesignColors | null {
  if (!plan || (plan.main == null && !plan.groups && !plan.parts)) return null;
  const colorOf = (id: number | null): string => {
    const name = id != null ? plan.names?.[String(id)] : undefined;
    return name ? melamineColor(name) : NEUTRAL_BOARD;
  };
  return {
    group: (group) => colorOf(sheetIdForGroup(plan, group)),
    box: (box) => {
      if (!BOX_GROUP[box.role]) return null;
      const part = partOfBox(box);
      if (!part) return null;
      // A top's part key carries its banding, which depends on the wall: try both.
      const free = partOfBox(box, false);
      const key = free && plan.parts?.[free.key] != null ? free.key : part.key;
      return colorOf(sheetIdForPart(plan, key, part.role));
    },
  };
}
