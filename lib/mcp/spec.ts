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
  DEFAULT_CUT_SETUP,
  genId,
  MAX_MODULE_HEIGHT_CM,
  normalizeStudioTitle,
  setBlockDoors,
  setJointGaps,
  setSubGrid,
  toggleOpenJoint,
  totalWidthCm,
  WIDE_FRONT_MAX_DOORS,
  type CellFront,
  type CellInterior,
  type MaterialGroup,
  type PartThickness,
  type StudioSpan,
  type StudioCell,
  type StudioDocument,
} from "../studio/document";
import { canJoin } from "../studio/joins";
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
  /** The block's own depth (cm), shallower than the piece: wall cabinets of 35 cm. Flush with the back. */
  depth_cm?: number;
  /**
   * Boards the block does not have (false). A floating L shelf is a bottom
   * and one side: { left: false, top: false, back: false }. Missing = all.
   */
  boards?: SpecBoards;
}

export interface SpecBoards {
  left?: boolean;
  right?: boolean;
  top?: boolean;
  bottom?: boolean;
  back?: boolean;
}

export interface SpecColumn {
  width_cm: number;
  /** The piece turns 90° (an L or U) just before this column. */
  corner_before?: boolean;
  /** Bottom to top. */
  blocks: SpecBlock[];
  /**
   * Join this column with the next one into one body (floor, ceiling and back
   * shared). "parts": each stretch between gaps on its own; "with_gaps": one
   * body over the gaps too.
   */
  join_next?: "parts" | "with_gaps";
}

export interface SpecMaterials {
  body?: number;
  fronts?: number;
  drawers?: number;
  backs?: number;
}

/** A board laid over the columns: a countertop or the top of a piece. */
export interface SpecTop {
  thickness_mm?: number;
  /** Past the front and the free ends (mm). */
  overhang_mm?: number;
  /** The block of the first column it sits on (0 = the bottom one): a worktop with cabinets above it. Missing = on top of the piece. */
  on_block?: number;
}

/** Thickness (mm) of a kind of part when it is not the piece's own. */
export interface SpecPartThickness {
  back_mm?: number;
  front_mm?: number;
  drawer_box_mm?: number;
  drawer_bottom_mm?: number;
}

export interface DesignSpec {
  depth_cm?: number;
  thickness_mm?: number;
  wall_mounted?: boolean;
  top?: SpecTop;
  /** Kick board under the piece (toe kick), cm high. */
  plinth_cm?: number;
  part_thickness?: SpecPartThickness;
  /** Identical pieces of this design (three equal shelves = 3). The cut list multiplies every part. */
  copies?: number;
  /** Other designs cut on the same sheets as this one, each with how many of it. */
  cut_with?: { design_id: string; quantity?: number }[];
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
  topMm: [9, 60],
  overhangMm: [0, 100],
  plinthCm: [3, 30],
  partMm: [2, 40],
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
  if (s.top != null) {
    if (typeof s.top !== "object") errors.push("top must be an object");
    else {
      if (s.top.thickness_mm != null && (!isNum(s.top.thickness_mm) || !inRange(s.top.thickness_mm, SPEC_LIMITS.topMm))) {
        errors.push(`top.thickness_mm must be ${SPEC_LIMITS.topMm[0]}–${SPEC_LIMITS.topMm[1]}`);
      }
      if (s.top.overhang_mm != null && (!isNum(s.top.overhang_mm) || !inRange(s.top.overhang_mm, SPEC_LIMITS.overhangMm))) {
        errors.push(`top.overhang_mm must be ${SPEC_LIMITS.overhangMm[0]}–${SPEC_LIMITS.overhangMm[1]}`);
      }
      const first = Array.isArray(s.columns) ? s.columns[0] : undefined;
      if (s.top.on_block != null && (!Number.isInteger(s.top.on_block) || s.top.on_block < 0 || !first || s.top.on_block >= first.blocks.length)) {
        errors.push("top.on_block must be the index of a block of the first column (0 = bottom)");
      }
    }
  }
  if (s.plinth_cm != null && (!isNum(s.plinth_cm) || !inRange(s.plinth_cm, SPEC_LIMITS.plinthCm))) {
    errors.push(`plinth_cm must be ${SPEC_LIMITS.plinthCm[0]}–${SPEC_LIMITS.plinthCm[1]}`);
  }
  if (s.part_thickness != null) {
    if (typeof s.part_thickness !== "object") errors.push("part_thickness must be an object");
    else {
      for (const [key, v] of Object.entries(s.part_thickness)) {
        if (!["back_mm", "front_mm", "drawer_box_mm", "drawer_bottom_mm"].includes(key)) errors.push(`part_thickness.${key} is not a kind of part`);
        else if (v != null && (!isNum(v) || !inRange(v, SPEC_LIMITS.partMm))) {
          errors.push(`part_thickness.${key} must be ${SPEC_LIMITS.partMm[0]}–${SPEC_LIMITS.partMm[1]}`);
        }
      }
    }
  }
  if (s.copies != null && (!Number.isInteger(s.copies) || s.copies < 1 || s.copies > 50)) {
    errors.push("copies must be a whole number 1–50");
  }
  if (s.cut_with != null) {
    if (!Array.isArray(s.cut_with)) errors.push("cut_with must be a list of { design_id, quantity }");
    else s.cut_with.forEach((c, i) => {
      if (!c || typeof c.design_id !== "string" || c.design_id.length === 0) errors.push(`cut_with[${i}].design_id must be a design id from list_designs`);
      if (c?.quantity != null && (!Number.isInteger(c.quantity) || c.quantity < 1 || c.quantity > 50)) errors.push(`cut_with[${i}].quantity must be a whole number 1–50`);
    });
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
    if (col.join_next != null) {
      if (col.join_next !== "parts" && col.join_next !== "with_gaps") errors.push(`${at}.join_next must be "parts" or "with_gaps"`);
      else if (ci === s.columns.length - 1) errors.push(`${at}.join_next: there is no next column`);
      else if (s.columns[ci + 1]?.corner_before) errors.push(`${at}.join_next: columns are not joined across a corner`);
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
      if (b.depth_cm != null && (!isNum(b.depth_cm) || b.depth_cm < SPEC_LIMITS.depthCm[0] || b.depth_cm > (s.depth_cm ?? 60))) {
        errors.push(`${bat}.depth_cm must be ${SPEC_LIMITS.depthCm[0]}–${s.depth_cm ?? 60} (no deeper than the piece)`);
      }
      if (b.boards != null) {
        if (typeof b.boards !== "object") errors.push(`${bat}.boards must be an object`);
        else for (const [k, v] of Object.entries(b.boards)) {
          if (!["left", "right", "top", "bottom", "back"].includes(k)) errors.push(`${bat}.boards.${k} is not a board of a block (left, right, top, bottom, back)`);
          else if (typeof v !== "boolean") errors.push(`${bat}.boards.${k} must be true or false`);
        }
      }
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
  /** Titles of the designs named in cut_with, by id. */
  titles?: Map<string, string>,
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
      if (b.depth_cm != null && b.inside !== "gap" && b.depth_cm < (spec.depth_cm ?? 60)) cell.depth = b.depth_cm;
      const off = Object.entries(b.boards ?? {}).filter(([, on]) => on === false);
      if (off.length > 0 && b.inside !== "gap") cell.faces = Object.fromEntries(off.map(([k]) => [k, false]));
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

  // Boards over the columns: a countertop (on a block, or on top) and a kick board.
  const spans: StudioSpan[] = [];
  if (spec.top) {
    const on = spec.top.on_block != null ? doc.columns[0]?.cells[spec.top.on_block]?.id : undefined;
    spans.push({
      id: genId("span"),
      kind: "top",
      ...(spec.top.thickness_mm != null ? { thickness: spec.top.thickness_mm } : {}),
      ...(spec.top.overhang_mm != null ? { overhang: spec.top.overhang_mm } : {}),
      ...(on ? { onCellId: on } : {}),
    });
  }
  if (spec.plinth_cm != null) spans.push({ id: genId("span"), kind: "plinth", height: spec.plinth_cm });
  if (spans.length > 0) doc = { ...doc, spans };

  const pt = spec.part_thickness;
  if (pt) {
    const partThickness: PartThickness = {
      ...(pt.back_mm != null ? { back: pt.back_mm } : {}),
      ...(pt.front_mm != null ? { front: pt.front_mm } : {}),
      ...(pt.drawer_box_mm != null ? { drawerBox: pt.drawer_box_mm } : {}),
      ...(pt.drawer_bottom_mm != null ? { drawerBottom: pt.drawer_bottom_mm } : {}),
    };
    if (Object.keys(partThickness).length > 0) doc = { ...doc, globals: { ...doc.globals, partThickness } };
  }

  // Joined columns: only where every shared board fits the sheet.
  spec.columns.forEach((col, ci) => {
    const left = doc.columns[ci];
    const right = doc.columns[ci + 1];
    if (!col.join_next || !left || !right) return;
    if (!canJoin(doc, "group", left.id, right.id)) {
      warnings.push(`columns[${ci}].join_next: the joined boards would not fit one sheet; the columns stay apart`);
      return;
    }
    doc = toggleOpenJoint(doc, left.id, right.id);
    if (col.join_next === "with_gaps") doc = setJointGaps(doc, left.id, right.id, true);
  });

  // Identical copies and other designs cut on the same sheets.
  if (spec.copies != null || spec.cut_with != null) {
    doc = {
      ...doc,
      cutSetup: {
        ...DEFAULT_CUT_SETUP,
        ...(doc.cutSetup ?? {}),
        ...(spec.copies != null ? { copies: spec.copies } : {}),
        ...(spec.cut_with != null
          ? { extras: spec.cut_with.map((c) => ({ id: c.design_id, title: titles?.get(c.design_id) ?? c.design_id, quantity: c.quantity ?? 1 })) }
          : {}),
      },
    };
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
  for (const span of doc.spans ?? []) {
    if (span.kind === "trim") notes.push("casings (door trims) are not part of the spec and are dropped on update");
    else if (span.fromColumnId || span.toColumnId) notes.push(`a ${span.kind === "top" ? "top" : "plinth"} over only some columns becomes one over the whole piece on update`);
  }
  if ((doc.globals.mergedDecks ?? []).length > 0) notes.push("floors joined on their own are not part of the spec and are dropped on update");

  const joinOf = (ci: number): SpecColumn["join_next"] | undefined => {
    const right = doc.columns[ci + 1];
    if (!right) return undefined;
    const key = `${doc.columns[ci].id}:${right.id}`;
    if (!(doc.globals.openJoints ?? []).includes(key)) return undefined;
    return doc.globals.jointGaps?.[key] === false ? "parts" : "with_gaps";
  };
  const top = (doc.spans ?? []).find((s) => s.kind === "top");
  const plinth = (doc.spans ?? []).find((s) => s.kind === "plinth");
  // The block of the first column a countertop sits on: the one ending at its height.
  const onBlock = (() => {
    if (!top?.onCellId) return undefined;
    let level: number | undefined;
    for (const col of doc.columns) {
      let y = 0;
      for (const cell of col.cells) {
        y += cell.height;
        if (cell.id === top.onCellId) level = y;
      }
    }
    let y = 0;
    const first = doc.columns[0]?.cells ?? [];
    for (let i = 0; i < first.length; i++) {
      y += first[i].height;
      if (level != null && Math.abs(y - level) < 0.05) return i;
    }
    notes.push("the countertop's height does not match a block of the first column; it goes on top of the piece on update");
    return undefined;
  })();
  const pt = doc.globals.partThickness ?? {};
  const partThickness: SpecPartThickness = {
    ...(pt.back != null ? { back_mm: pt.back } : {}),
    ...(pt.front != null ? { front_mm: pt.front } : {}),
    ...(pt.drawerBox != null ? { drawer_box_mm: pt.drawerBox } : {}),
    ...(pt.drawerBottom != null ? { drawer_bottom_mm: pt.drawerBottom } : {}),
  };

  const columns: SpecColumn[] = doc.columns.map((col, ci) => ({
    width_cm: col.width,
    ...(ci > 0 && col.turn ? { corner_before: true } : {}),
    ...(joinOf(ci) ? { join_next: joinOf(ci) } : {}),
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
      if (cell.depth != null && cell.depth < doc.globals.depth) b.depth_cm = cell.depth;
      const off = Object.entries(cell.faces ?? {}).filter(([, on]) => on === false);
      if (off.length > 0) b.boards = Object.fromEntries(off.map(([k]) => [k, false]));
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
      ...(top
        ? {
            top: {
              ...(top.thickness != null ? { thickness_mm: top.thickness } : {}),
              ...(top.overhang != null ? { overhang_mm: top.overhang } : {}),
              ...(onBlock != null ? { on_block: onBlock } : {}),
            },
          }
        : {}),
      ...(plinth ? { plinth_cm: plinth.height ?? 10 } : {}),
      ...(Object.keys(partThickness).length > 0 ? { part_thickness: partThickness } : {}),
      ...((doc.cutSetup?.copies ?? 1) > 1 ? { copies: doc.cutSetup?.copies } : {}),
      ...((doc.cutSetup?.extras ?? []).length > 0
        ? { cut_with: (doc.cutSetup?.extras ?? []).map((e) => ({ design_id: e.id, quantity: e.quantity })) }
        : {}),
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
  /** Identical pieces of this design; pieces_all_copies = pieces_total × copies. */
  copies: number;
  pieces_all_copies: number;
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
    copies: Math.max(1, Math.floor(doc.cutSetup?.copies ?? 1)),
    pieces_all_copies:
      (pieces.body + pieces.fronts + pieces.drawers + pieces.backs) * Math.max(1, Math.floor(doc.cutSetup?.copies ?? 1)),
    unsupported_boards: findUnsupportedBoards(doc).length,
  };
}
