/**
 * lib/mcp/spec.ts
 * The design spec an assistant writes after reading a photo, and the
 * deterministic conversion between it and a StudioDocument.
 *
 * The spec is deliberately small: columns of stacked blocks, each block with
 * a height, what is inside and what closes it. Everything else (boards,
 * drawers, hinges, cut list) is derived by the same library the editor uses,
 * so a design made here opens in the app exactly as if it was built by hand.
 *
 * Units: cm for sizes, mm for board thickness.
 */
import { findUnsupportedBoards } from "../studio/checks";
import { computeDespiece } from "../studio/despiece";
import {
  cellFront,
  cellInterior,
  createStudioDocument,
  genId,
  MAX_MODULE_HEIGHT_CM,
  normalizeStudioTitle,
  setBlockDoors,
  setSubGrid,
  totalWidthCm,
  WIDE_FRONT_MAX_DOORS,
  type CellFront,
  type CellInterior,
  type MaterialGroup,
  type StudioCell,
  type StudioDocument,
} from "../studio/document";
import { groupOfRole, setGroupMaterial, setMainMaterial, type SheetRef } from "../studio/materials";

// ── Spec ─────────────────────────────────────────────────────────────────────

/** "gap": open wall with no boards (between base and wall cabinets, over a fridge). */
export type SpecInside = "empty" | "shelves" | "drawers" | "hanging" | "gap";
export type SpecDoor = CellFront;

export interface SpecBlock {
  height_cm: number;
  inside: SpecInside;
  /** Shelves inside (inside = "shelves"). Default 1. */
  shelves?: number;
  /** Drawers stacked in the block (inside = "drawers"). Default 2. */
  drawers?: number;
  /** What closes the block. Default "none" (open). */
  door?: SpecDoor;
  /** Doors side by side across the block, 2 to 6. Needs a door. */
  doors?: number;
  /** Split the block into a grid of equal parts: 2 × 3 drawers, a cubby wall. */
  split?: { cols: number; rows: number };
}

export interface SpecColumn {
  width_cm: number;
  /** The piece turns 90° (an L or U) just before this column. */
  corner_before?: boolean;
  /** Bottom to top. */
  blocks: SpecBlock[];
}

export interface SpecMaterials {
  body?: number;
  fronts?: number;
  drawers?: number;
  backs?: number;
}

export interface DesignSpec {
  depth_cm?: number;
  thickness_mm?: number;
  wall_mounted?: boolean;
  /** Left to right as seen from the front. */
  columns: SpecColumn[];
  /** Catalog sheet ids from list_materials. */
  materials?: SpecMaterials;
}

export const SPEC_LIMITS = {
  columns: 20,
  blocksPerColumn: 12,
  widthCm: [10, 300],
  heightCm: [5, MAX_MODULE_HEIGHT_CM],
  depthCm: [10, 120],
  thicknessMm: [9, 36],
  shelves: [0, 12],
  drawers: [1, 8],
  doors: [1, WIDE_FRONT_MAX_DOORS],
  split: [1, 6],
} as const;

const INSIDE: Record<SpecInside, CellInterior> = {
  empty: "empty",
  shelves: "shelf",
  drawers: "drawer",
  hanging: "hanging",
  gap: "empty",
};
const INSIDE_BACK: Partial<Record<CellInterior, SpecInside>> = {
  empty: "empty",
  shelf: "shelves",
  drawer: "drawers",
  hanging: "hanging",
};
const DOORS: SpecDoor[] = ["none", "double", "left", "right", "flip-up", "panel"];

// ── Validation ───────────────────────────────────────────────────────────────

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const inRange = (v: number, [lo, hi]: readonly [number, number]) => v >= lo && v <= hi;

/** Every problem with a spec, as sentences an assistant can act on. Empty = valid. */
export function validateSpec(spec: unknown): string[] {
  const errors: string[] = [];
  if (!spec || typeof spec !== "object") return ["spec must be an object"];
  const s = spec as DesignSpec;

  if (s.depth_cm != null && (!isNum(s.depth_cm) || !inRange(s.depth_cm, SPEC_LIMITS.depthCm))) {
    errors.push(`depth_cm must be ${SPEC_LIMITS.depthCm[0]}–${SPEC_LIMITS.depthCm[1]}`);
  }
  if (s.thickness_mm != null && (!isNum(s.thickness_mm) || !inRange(s.thickness_mm, SPEC_LIMITS.thicknessMm))) {
    errors.push(`thickness_mm must be ${SPEC_LIMITS.thicknessMm[0]}–${SPEC_LIMITS.thicknessMm[1]}`);
  }
  if (!Array.isArray(s.columns) || s.columns.length === 0) {
    errors.push("columns must list at least one column");
    return errors;
  }
  if (s.columns.length > SPEC_LIMITS.columns) errors.push(`at most ${SPEC_LIMITS.columns} columns`);

  s.columns.forEach((col, ci) => {
    const at = `columns[${ci}]`;
    if (!col || typeof col !== "object") {
      errors.push(`${at} must be an object`);
      return;
    }
    if (!isNum(col.width_cm) || !inRange(col.width_cm, SPEC_LIMITS.widthCm)) {
      errors.push(`${at}.width_cm must be ${SPEC_LIMITS.widthCm[0]}–${SPEC_LIMITS.widthCm[1]}`);
    }
    if (ci === 0 && col.corner_before) errors.push(`${at}.corner_before cannot be on the first column`);
    if (!Array.isArray(col.blocks) || col.blocks.length === 0) {
      errors.push(`${at}.blocks must list at least one block`);
      return;
    }
    if (col.blocks.length > SPEC_LIMITS.blocksPerColumn) {
      errors.push(`${at} has more than ${SPEC_LIMITS.blocksPerColumn} blocks`);
    }
    col.blocks.forEach((b, bi) => {
      const bat = `${at}.blocks[${bi}]`;
      if (!b || typeof b !== "object") {
        errors.push(`${bat} must be an object`);
        return;
      }
      if (!isNum(b.height_cm) || !inRange(b.height_cm, SPEC_LIMITS.heightCm)) {
        errors.push(`${bat}.height_cm must be ${SPEC_LIMITS.heightCm[0]}–${SPEC_LIMITS.heightCm[1]}`);
      }
      if (!(b.inside in INSIDE)) errors.push(`${bat}.inside must be one of ${Object.keys(INSIDE).join(", ")}`);
      if (b.door != null && !DOORS.includes(b.door)) errors.push(`${bat}.door must be one of ${DOORS.join(", ")}`);
      if (b.inside === "drawers" && b.door != null && b.door !== "none") {
        errors.push(`${bat}: drawers are their own fronts; leave door out of a drawer block`);
      }
      if (b.inside === "gap" && ((b.door != null && b.door !== "none") || b.shelves || b.drawers || b.doors || b.split)) {
        errors.push(`${bat} is a gap: no boards, so no door, shelves, drawers or split`);
      }
      if (b.shelves != null && (!Number.isInteger(b.shelves) || !inRange(b.shelves, SPEC_LIMITS.shelves))) {
        errors.push(`${bat}.shelves must be a whole number ${SPEC_LIMITS.shelves[0]}–${SPEC_LIMITS.shelves[1]}`);
      }
      if (b.drawers != null && (!Number.isInteger(b.drawers) || !inRange(b.drawers, SPEC_LIMITS.drawers))) {
        errors.push(`${bat}.drawers must be a whole number ${SPEC_LIMITS.drawers[0]}–${SPEC_LIMITS.drawers[1]}`);
      }
      if (b.doors != null) {
        if (!Number.isInteger(b.doors) || !inRange(b.doors, SPEC_LIMITS.doors)) {
          errors.push(`${bat}.doors must be a whole number ${SPEC_LIMITS.doors[0]}–${SPEC_LIMITS.doors[1]}`);
        } else if (b.doors > 1 && (b.door == null || b.door === "none" || b.door === "panel")) {
          errors.push(`${bat}.doors needs a door ("double", "left", "right" or "flip-up")`);
        } else if (b.doors > 1 && b.inside === "drawers") {
          errors.push(`${bat}: a block with drawers cannot also have doors across`);
        }
      }
      if (b.split != null) {
        const { cols, rows } = b.split;
        if (!Number.isInteger(cols) || !Number.isInteger(rows) || !inRange(cols, SPEC_LIMITS.split) || !inRange(rows, SPEC_LIMITS.split)) {
          errors.push(`${bat}.split cols and rows must be whole numbers ${SPEC_LIMITS.split[0]}–${SPEC_LIMITS.split[1]}`);
        } else if (cols * rows > 1 && b.inside !== "empty" && b.inside !== "drawers") {
          errors.push(`${bat}.split works with inside "empty" (open cubbies) or "drawers" (one drawer per part)`);
        }
      }
    });
  });

  if (s.materials != null) {
    if (typeof s.materials !== "object") errors.push("materials must be an object");
    else {
      for (const [key, id] of Object.entries(s.materials)) {
        if (!["body", "fronts", "drawers", "backs"].includes(key)) errors.push(`materials.${key} is not a part group`);
        else if (id != null && !Number.isInteger(id)) errors.push(`materials.${key} must be a sheet id from list_materials`);
      }
    }
  }
  return errors;
}

// ── Spec → document ──────────────────────────────────────────────────────────

/** Ids of the catalog sheets a spec uses. */
export function specSheetIds(spec: DesignSpec): number[] {
  return [...new Set(Object.values(spec.materials ?? {}).filter((id): id is number => id != null))];
}

/**
 * Build the project the editor would build by hand. `sheets` resolves the
 * catalog names of the chosen materials; an unknown id is an error the caller
 * reports. `base` keeps the id, title and dates of a project being replaced.
 */
export function specToDocument(
  title: string,
  spec: DesignSpec,
  sheets: SheetRef[],
  base?: Pick<StudioDocument, "id" | "createdAt" | "cutSetup" | "manualPanels">,
): { doc: StudioDocument; warnings: string[] } {
  const warnings: string[] = [];
  let doc = createStudioDocument(title);
  if (base) {
    doc = { ...doc, id: base.id, createdAt: base.createdAt, cutSetup: base.cutSetup, manualPanels: base.manualPanels ?? [] };
  }
  doc = {
    ...doc,
    globals: {
      ...doc.globals,
      depth: spec.depth_cm ?? 60,
      thickness: spec.thickness_mm ?? doc.globals.thickness,
      ...(spec.wall_mounted != null ? { wallMounted: spec.wall_mounted } : {}),
    },
  };

  // Blocks that get doors across or a split, applied after the columns exist.
  const doorsAcross: { cellId: string; doors: number; at: string }[] = [];
  const splits: { cellId: string; cols: number; rows: number }[] = [];

  doc.columns = spec.columns.map((col, ci) => ({
    id: genId("col"),
    width: col.width_cm,
    ...(ci > 0 && col.corner_before ? { turn: true } : {}),
    cells: col.blocks.map((b, bi) => {
      const split = b.split && b.split.cols * b.split.rows > 1 ? b.split : null;
      const cell: StudioCell = {
        id: genId("cell"),
        interior: INSIDE[b.inside],
        front: b.inside === "gap" ? "none" : (b.door ?? "none"),
        height: b.height_cm,
      };
      if (b.inside === "gap") cell.active = false;
      if (b.inside === "shelves") cell.shelfCount = b.shelves ?? 1;
      if (b.inside === "drawers") cell.drawerCount = split ? 1 : (b.drawers ?? 2);
      if (split) splits.push({ cellId: cell.id, cols: split.cols, rows: split.rows });
      if (b.doors != null && b.doors > 1) {
        doorsAcross.push({ cellId: cell.id, doors: b.doors, at: `columns[${ci}].blocks[${bi}]` });
      }
      return cell;
    }),
  }));

  for (const s of splits) doc = setSubGrid(doc, s.cellId, s.cols, s.rows);
  for (const d of doorsAcross) {
    const next = setBlockDoors(doc, d.cellId, d.doors);
    if (next === doc) warnings.push(`${d.at}: this block cannot take ${d.doors} doors; it keeps one door`);
    doc = next;
  }

  const byId = new Map(sheets.map((s) => [s.odooId, s]));
  const m = spec.materials ?? {};
  if (m.body != null) doc = setMainMaterial(doc, byId.get(m.body)!);
  for (const group of ["fronts", "drawers", "backs"] as const) {
    const id = m[group];
    if (id != null) doc = setGroupMaterial(doc, group, byId.get(id)!);
  }

  doc = { ...doc, title: normalizeStudioTitle(title), updatedAt: Date.now() };
  return { doc, warnings };
}

// ── Document → spec ──────────────────────────────────────────────────────────

/** The spec of a saved project, so an assistant can read it and send it back changed. */
export function documentToSpec(doc: StudioDocument): { spec: DesignSpec; notes: string[] } {
  const notes: string[] = [];
  const doorsOf = new Map<string, number>();
  for (const f of doc.globals.wideFronts ?? []) {
    if (f.cells.length === 1) doorsOf.set(f.cells[0], f.doors);
    else notes.push(`doors shared across ${f.cells.length} columns are not part of the spec and are dropped on update`);
  }
  if ((doc.spans ?? []).length > 0) notes.push("tops, plinths and casings are not part of the spec and are dropped on update");

  const columns: SpecColumn[] = doc.columns.map((col, ci) => ({
    width_cm: col.width,
    ...(ci > 0 && col.turn ? { corner_before: true } : {}),
    blocks: col.cells.map((cell) => {
      if (cell.active === false) return { height_cm: cell.height, inside: "gap" as const };
      const inside = INSIDE_BACK[cellInterior(cell)] ?? "empty";
      const b: SpecBlock = { height_cm: cell.height, inside };
      const door = cellFront(cell);
      if (door !== "none") b.door = door;
      if (inside === "shelves") b.shelves = cell.shelfCount ?? 1;
      const split = cell.subgrid && cell.subgrid.cols * cell.subgrid.rows > 1 ? cell.subgrid : null;
      if (inside === "drawers" && !split) b.drawers = cell.drawerCount ?? 2;
      if (split) b.split = { cols: split.cols, rows: split.rows };
      const doors = doorsOf.get(cell.id);
      if (doors && doors > 1) b.doors = doors;
      return b;
    }),
  }));

  const m = doc.materials;
  const materials: SpecMaterials = {};
  if (m?.main != null) materials.body = m.main;
  for (const [group, id] of Object.entries(m?.groups ?? {}) as [MaterialGroup, number][]) {
    if (group !== "body") materials[group] = id;
  }
  return {
    spec: {
      depth_cm: doc.globals.depth,
      thickness_mm: doc.globals.thickness,
      ...(doc.globals.wallMounted === false ? { wall_mounted: false } : {}),
      columns,
      ...(Object.keys(materials).length > 0 ? { materials } : {}),
    },
    notes,
  };
}

// ── Summary ──────────────────────────────────────────────────────────────────

export interface DesignSummary {
  outer_width_cm: number;
  tallest_column_cm: number;
  depth_cm: number;
  columns: string[];
  pieces: Record<MaterialGroup, number>;
  pieces_total: number;
  /** Boards that would rest on nothing: a design mistake worth fixing. */
  unsupported_boards: number;
}

const LETTERS = "ABCDEFGHIJKLMNOPQRST";

function describeBlock(doc: StudioDocument, cell: StudioCell): string {
  if (cell.active === false) return `${cell.height}cm gap`;
  const inside = INSIDE_BACK[cellInterior(cell)] ?? cellInterior(cell);
  const parts = [`${cell.height}cm ${inside}`];
  if (inside === "shelves") parts.push(`×${cell.shelfCount ?? 1}`);
  if (inside === "drawers" && !cell.subgrid) parts.push(`×${cell.drawerCount ?? 2}`);
  if (cell.subgrid) parts.push(`split ${cell.subgrid.cols}×${cell.subgrid.rows}`);
  const front = cellFront(cell);
  const wide = (doc.globals.wideFronts ?? []).find((f) => f.cells.includes(cell.id));
  if (wide) parts.push(`${wide.doors} doors`);
  else if (front !== "none") parts.push(`door ${front}`);
  return parts.join(" ");
}

/** What was built, in numbers an assistant can check against the photo. */
export function summarizeDocument(doc: StudioDocument): DesignSummary {
  const pieces: Record<MaterialGroup, number> = { body: 0, fronts: 0, drawers: 0, backs: 0 };
  for (const p of computeDespiece(doc).panels) pieces[groupOfRole(p.role)] += p.qty;
  const heights = doc.columns.map((c) => c.cells.reduce((s, cell) => s + cell.height, 0));
  return {
    outer_width_cm: totalWidthCm(doc),
    tallest_column_cm: Math.max(0, ...heights),
    depth_cm: doc.globals.depth,
    columns: doc.columns.map(
      (col, i) =>
        `${LETTERS[i] ?? i + 1}${col.turn ? " (corner)" : ""} ${col.width}cm wide: ` +
        col.cells.map((cell) => describeBlock(doc, cell)).join(" | "),
    ),
    pieces,
    pieces_total: pieces.body + pieces.fronts + pieces.drawers + pieces.backs,
    unsupported_boards: findUnsupportedBoards(doc).length,
  };
}
