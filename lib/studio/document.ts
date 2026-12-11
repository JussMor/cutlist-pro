/**
 * lib/studio/document.ts
 * Authoring model for the Studio redesign: columns of typed module cells plus
 * global dimensions. Pure interfaces + factory + pure mutators (each returns a
 * new document) so they slot directly into the Zustand `set` reducer.
 *
 * Units: width / height / depth are CENTIMETERS; thickness / overhang are MILLIMETERS.
 * The despiece + geometry engines convert to a single working unit.
 */
import type { CutResult, GrainDirection, GuillotineSplitPreference } from "../domain/types";


/**
 * Legacy single-axis cell type. Kept for backward compatibility with saved
 * documents; new code reads `interior` + `front` via the helpers below.
 */
export type CellType =
  | "multiple"
  | "shelf"
  | "drawer"
  | "doors"
  | "left-door"
  | "right-door";

/** What lives *inside* the compartment, independent of any door in front. */
export type CellInterior =
  | "empty"
  | "shelf"
  | "drawer"
  | "hanging"    // clothes rail with hanging space
  | "divider"    // vertical divider panel(s)
  | "appliance"; // reserved space for appliance (microwave, oven, etc.)

/** The door treatment on the *front* of the compartment, independent of interior. */
export type CellFront = "none" | "double" | "left" | "right" | "flip-up" | "panel"; // "panel" = fixed board, no hinge

/** Carcass boards of a block. Omitted or true = board present. */
export interface CellFaces {
  left?: boolean;
  right?: boolean;
  top?: boolean;
  bottom?: boolean;
  back?: boolean;
}
export type CellFace = keyof CellFaces;
export const CELL_FACES: CellFace[] = ["left", "right", "top", "bottom", "back"];

/** Only the values of a front that differ from the globals. */
export interface FrontSpec {
  thickness?: number; // mm. Default: globals.thickness
  /** The leaf sits inside its frame, flush with its front edge: a room door. */
  inset?: boolean;
}

/**
 * A board that runs across columns instead of belonging to one block.
 * - top:    one board over the columns (desk top, counter). It replaces their
 *           top decks; the total height stays as entered.
 * - plinth: raises the whole piece and adds a kick board.
 * - trim:   casing around the columns on the front plane (door frame).
 */
export interface StudioSpan {
  id: string;
  kind: SpanKind;
  fromColumnId?: string; // omitted = first column
  toColumnId?: string;   // omitted = last column
  thickness?: number;    // mm. Default: globals.thickness (trim: 12)
  height?: number;       // cm. Plinth height (default 10) or trim width (default 7)
  overhang?: number;     // mm on the front and both sides. Top only.
  /**
   * Top only: the block the board sits on. The board stays at the top of that
   * block, and blocks added above it stand on the board (a desk with shelves
   * over it, a vanity with its mirror tower). Omitted = on top of the piece.
   */
  onCellId?: string;
  /** Top only, cm. Set by geometry for the sides of a corner; never stored. */
  at?: number;
  sides?: 1 | 2;         // trim only: front, or front and back
}
export type SpanKind = "top" | "plinth" | "trim";
export const SPAN_DEFAULTS = { plinthHeight: 10, trimWidth: 7, trimThickness: 12 } as const;

export type CellAlign = "left" | "center" | "right";

export interface SubGridCell {
  id: string;
  row: number;
  col: number;
  active?: boolean; // false = void. Default true.
}

export interface StudioCell {
  id: string;
  /** @deprecated legacy single-axis type — read via cellInterior()/cellFront() */
  type?: CellType;
  interior?: CellInterior; // what's inside (empty / shelves / drawers / …)
  front?: CellFront; // door in front (none / double / left / right / flip-up)
  height: number; // centimeters (total exterior section height = lateral height for a single-cell column)
  shelfCount?: number;   // shelf interior
  drawerCount?: number;  // drawer interior
  dividerCount?: number; // divider interior — number of vertical panels
  active?: boolean;      // false = void/hole. Default true. Retrocompatible.
  /**
   * Own outer size in centimeters. Setting either one makes the block
   * independent: it is built as a complete box (own sides, top, bottom, back)
   * inside its slot instead of sharing boards with its neighbors.
   * Omitted = column width / global depth.
   */
  width?: number;
  depth?: number;
  /** Where a block narrower than its slot sits. Default "left". */
  align?: CellAlign;
  /** Carcass boards switched off one by one (see cellFaces()). */
  faces?: CellFaces;
  frontSpec?: FrontSpec;
  subgrid?: {            // optional subdivision of this cell into a cols×rows mini-grid
    cols: number;
    rows: number;
    cells: SubGridCell[];
  };
}

/**
 * Resolve a cell's interior, falling back to the legacy `type` so old documents
 * keep rendering without a migration pass.
 */
export function cellInterior(cell: StudioCell): CellInterior {
  if (cell.interior) return cell.interior;
  switch (cell.type) {
    case "shelf":
      return "shelf";
    case "drawer":
      return "drawer";
    default:
      // "multiple" | "doors" | "left-door" | "right-door" -> open box
      return "empty";
  }
}

/**
 * Single source of truth for which carcass boards a block has.
 * A shared board (between two blocks) exists when either block wants it.
 */
export function cellFaces(column: StudioColumn, cell: StudioCell): Required<CellFaces> {
  const on = cell.active !== false && !column.noCarcass;
  const f = cell.faces ?? {};
  return {
    left: on && f.left !== false,
    right: on && f.right !== false,
    top: on && f.top !== false,
    bottom: on && f.bottom !== false,
    back: on && f.back !== false,
  };
}

/** True when the block carries its own width or depth (see StudioCell.width). */
export function isIndependentCell(cell: StudioCell): boolean {
  return cell.active !== false && (cell.width != null || cell.depth != null);
}

/** Resolve a cell's front door, falling back to the legacy `type`. */
export function cellFront(cell: StudioCell): CellFront {
  if (cell.front) return cell.front;
  switch (cell.type) {
    case "doors":
      return "double";
    case "left-door":
      return "left";
    case "right-door":
      return "right";
    default:
      return "none";
  }
}

export interface StudioColumn {
  id: string;
  width: number; // centimeters
  cells: StudioCell[]; // bottom -> top
  noCarcass?: boolean; // when true, suppresses carcass panels (sides, decks, backs) — only drawer content
  /**
   * Corner: the piece turns 90° in plan view before this column. The columns
   * from here on form their own run with its own end boards. The 2D drawing
   * stays unfolded. Ignored on the first column.
   */
  turn?: boolean;
  /**
   * Depth in centimeters of the side of a corner this column belongs to. Set
   * on every column of that side. The first side always uses globals.depth.
   */
  depth?: number;
}

/**
 * Doors that split where the user says, not where the columns meet. Over
 * neighboring columns (a storage band over a wardrobe: two doors over three
 * columns) or over one block alone (three doors on one wide block). They
 * replace the door of each block they cover.
 */
export interface WideFront {
  id: string;
  cells: string[]; // one block, or one per neighboring column, left to right, on one level
  doors: number;   // leaves, 1 to WIDE_FRONT_MAX_DOORS
  first?: number;  // cm: width of the first leaf; the others share the rest. Omitted = all equal
}
export const WIDE_FRONT_MAX_DOORS = 6;
const WIDE_LEAF_MIN_CM = 5;

/**
 * Board thickness (mm) of a kind of part when it is not the piece's own
 * thickness: 4 mm drawer bottoms, 6 mm backs, 18 mm fronts. Missing = the
 * rule of before: backs and fronts as the piece, drawer boxes about 83% of
 * it, drawer bottoms about 28%.
 */
export interface PartThickness {
  back?: number;
  front?: number;
  drawerBox?: number;
  drawerBottom?: number;
}

export interface StudioGlobals {
  depth: number;     // centimeters
  thickness: number; // mm
  overhang: number;  // mm
  hiddenBackPanels?: string[]; // "${columnId}/${cellId}" keys for hidden fondos
  mergedDecks?: string[];      // "${leftColId}:${rightColId}/${mi}/${j}" — horizontal deck merges
  spanningFronts?: string[];   // "${colId}/${bottomCellId}/${topCellId}" — spanning door across two adj cells
  wideFronts?: WideFront[];    // doors that run across neighboring columns (see WideFront)
  openJoints?: string[];       // "${leftColId}:${rightColId}" — no separator panel between adjacent columns
  removedBoards?: string[];    // Box3D.key of boards removed one by one (see geometry.ts)
  /**
   * The piece is fixed to the wall behind it. A board that reaches the wall
   * counts as held, so wall cabinets, a floating desk or a shelf are not
   * reported as unsupported. Omitted = true: furniture is built against a
   * wall unless someone says it stands free (false).
   */
  wallMounted?: boolean;
  partThickness?: PartThickness;
  /**
   * Joined columns ("${leftColId}:${rightColId}" in openJoints): true = the
   * join runs over the gaps as one body (one back over the open wall); false =
   * each part between gaps is joined on its own. Missing = true, as joins
   * were before; a join made now starts as false.
   */
  jointGaps?: Record<string, boolean>;
  /**
   * Boards joined into one by hand in the exploded view: pairs of board keys
   * (Box3D.key). The joined board's key is "join:<a>+<b>", so it can be
   * joined again or separated.
   */
  joinedBoards?: [string, string][];
}

export interface ManualPanel {
  id: string;
  label: string;
  L: number; // largo (cm)
  W: number; // ancho (cm)
  thickness: number; // espesor (cm)
  qty: number;
  banding: { top: boolean; bottom: boolean; left: boolean; right: boolean };
}

export type BandingMap = Record<string, { top: boolean; bottom: boolean; left: boolean; right: boolean }>;

/** Parts that usually share one melamine color. */
export type MaterialGroup = "body" | "fronts" | "drawers" | "backs";

/**
 * Which melamine every part is cut from. A part takes its own color, else the
 * color of its group, else the color of the whole piece. Values are catalog
 * sheet ids (Odoo product ids).
 */
export interface MaterialPlan {
  main?: number;
  groups?: Partial<Record<MaterialGroup, number>>;
  /** Keyed by StudioPanel.key, or `manual-<id>` for a hand-added part. */
  parts?: Record<string, number>;
  /** Catalog name of every sheet chosen above: the drawing shows its color without the catalog. */
  names?: Record<string, string>;
}

/** How the parts are cut: sheet size, cut order, grain, and other projects cut along. */
export interface CutSetup {
  sheetL: number;
  sheetW: number;
  split: GuillotineSplitPreference;
  grain: GrainDirection;
  /** Saw blade width in cm; missing = the workshop default. */
  kerfCm?: number;
  /**
   * Edge trimmed off every side of a sheet before cutting (cm), for factory
   * edges that are not clean. Missing = 0.
   */
  trimCm?: number;
  /**
   * Sheet size of a material (cm), by catalog id, when it is not the one in
   * its name or the project's sheetL × sheetW.
   */
  sheetSizes?: Record<string, { L: number; W: number }>;
  extras?: { id: string; title: string; quantity: number }[];
  /** Identical pieces of this design to cut (three equal shelves = 3). Missing = 1. */
  copies?: number;
}

export const DEFAULT_CUT_SETUP: CutSetup = {
  sheetL: 244,
  sheetW: 215,
  split: "vertical-first",
  grain: "none",
};

/** The last optimization, kept with the project. */
export interface SavedOptimization {
  savedAt: number;
  /** Fingerprint of what was optimized; a different one today means the result is out of date. */
  signature: string;
  result: CutResult;
  /** Label of every part that was placed, by optimizer panel id. */
  labels: Record<string, string>;
}

export interface StudioDocument {
  id: string;
  title: string;
  columns: StudioColumn[];
  globals: StudioGlobals;
  manualPanels: ManualPanel[];
  bandingOverrides?: BandingMap; // keyed by StudioPanel.key — user overrides for auto panels
  spans?: StudioSpan[];
  materials?: MaterialPlan;
  cutSetup?: CutSetup;
  optimization?: SavedOptimization;
  /** 2 = one builder (blocks, faces, spans). Missing = saved before it; see migrate.ts. */
  schemaVersion?: 2;
  createdAt: number;
  updatedAt: number;
}

export const DEFAULT_COLUMN_WIDTH = 45;
export const DEFAULT_CELL_HEIGHT = 30;
export const MAX_MODULE_HEIGHT_CM = 240;
export const DEFAULT_GLOBALS: StudioGlobals = {
  depth: 45,
  thickness: 15,
  overhang: 0,
};

let counter = 0;
export function genId(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
}

export function createCell(): StudioCell {
  return {
    id: genId("cell"),
    interior: "shelf",
    front: "none",
    height: DEFAULT_CELL_HEIGHT,
    shelfCount: 1,
  };
}

export function createColumn(cells = 1): StudioColumn {
  return {
    id: genId("col"),
    width: DEFAULT_COLUMN_WIDTH,
    cells: Array.from({ length: Math.max(1, cells) }, () => createCell()),
  };
}

/** Placeholder names that must never be persisted as a project title. */
const PLACEHOLDER_TITLES = new Set(["untitled", "sin titulo", "sin título"]);

/** Trims and collapses whitespace. Non-strings normalize to "". */
export function normalizeStudioTitle(title: unknown): string {
  return typeof title === "string" ? title.trim().replace(/\s+/g, " ") : "";
}

/** A project can only be saved once it has a real name. */
export function isValidStudioTitle(title: unknown): boolean {
  const normalized = normalizeStudioTitle(title);
  return normalized !== "" && !PLACEHOLDER_TITLES.has(normalized.toLowerCase());
}

export function createStudioDocument(title = ""): StudioDocument {
  const now = Date.now();
  return {
    id: genId("studio"),
    title: normalizeStudioTitle(title),
    columns: [],
    globals: { ...DEFAULT_GLOBALS },
    manualPanels: [],
    schemaVersion: 2,
    createdAt: now,
    updatedAt: now,
  };
}

function touch(doc: StudioDocument): StudioDocument {
  return { ...doc, updatedAt: Date.now() };
}

export function columnIdOfCell(
  doc: StudioDocument,
  cellId: string,
): string | undefined {
  return doc.columns.find((c) => c.cells.some((cell) => cell.id === cellId))?.id;
}

export function addColumn(
  doc: StudioDocument,
  atIndex = doc.columns.length,
): StudioDocument {
  const columns = [...doc.columns];
  const idx = Math.max(0, Math.min(atIndex, columns.length));
  const column = createColumn(1);
  // Beside a worktop the new column is what goes under it: a drawer pedestal
  // as tall as the top, so the top runs over it.
  const worktop = tiedTop(doc);
  if (worktop) {
    // Beside a cabinet that stands on the floor up to the top (a kitchen
    // module, a pedestal), the new column repeats it, with what is above it.
    const level = spanLevelCm(doc, worktop);
    const neighbor = columns[Math.max(0, idx - 1)];
    const floor = neighbor?.cells[0];
    const repeats =
      floor != null &&
      floor.active !== false &&
      floor.faces?.bottom !== false &&
      Math.abs(floor.height - level) < 0.05;
    if (repeats) {
      columns.splice(idx, 0, returnColumn(neighbor));
      return touch({ ...doc, columns });
    }
    column.width = PEDESTAL_WIDTH;
    column.cells = [
      { id: genId("cell"), interior: "drawer", front: "none", drawerCount: 3, height: level },
    ];
  }
  columns.splice(idx, 0, column);
  return touch({ ...doc, columns });
}

export function addCell(
  doc: StudioDocument,
  columnId: string,
  atIndex?: number,
): StudioDocument {
  const columns = doc.columns.map((col) => {
    if (col.id !== columnId) return col;
    const cells = [...col.cells];
    const idx = atIndex == null ? cells.length : Math.max(0, Math.min(atIndex, cells.length));
    const cell = createCell();
    // On a worktop the new block is what stands on it: open shelves, shallower
    // than the top so the work surface stays free.
    const worktop = tiedTop(doc);
    const below = cells.slice(0, idx).reduce((y, c) => y + c.height, 0);
    if (worktop && idx === cells.length && below >= spanLevelCm(doc, worktop) - 0.05) {
      cell.height = HUTCH_HEIGHT;
      if (doc.globals.depth > HUTCH_DEPTH) cell.depth = HUTCH_DEPTH;
    }
    cells.splice(idx, 0, cell);
    return { ...col, cells };
  });
  return touch({ ...doc, columns });
}

export type CellPatch = Partial<
  Pick<
    StudioCell,
    | "interior"
    | "front"
    | "height"
    | "shelfCount"
    | "drawerCount"
    | "dividerCount"
    | "active"
    | "width"
    | "depth"
    | "align"
    | "frontSpec"
  >
>;

export function updateCells(
  doc: StudioDocument,
  ids: string[],
  patch: CellPatch,
): StudioDocument {
  const idSet = new Set(ids);
  const columns = doc.columns.map((col) => ({
    ...col,
    cells: col.cells.map((cell) =>
      idSet.has(cell.id) ? { ...cell, ...patch } : cell,
    ),
  }));
  return touch({ ...doc, columns });
}

export function updateColumnWidth(
  doc: StudioDocument,
  columnIds: string[],
  width: number,
): StudioDocument {
  const idSet = new Set(columnIds);
  const columns = doc.columns.map((col) =>
    idSet.has(col.id) ? { ...col, width: Math.max(5, width) } : col,
  );
  return touch({ ...doc, columns });
}

/** The columns split at every corner (see StudioColumn.turn). Always at least one run. */
export function columnRuns(doc: Pick<StudioDocument, "columns">): StudioColumn[][] {
  const runs: StudioColumn[][] = [[]];
  doc.columns.forEach((col, i) => {
    if (col.turn && i > 0) runs.push([]);
    runs[runs.length - 1].push(col);
  });
  return runs;
}

export function hasTurns(doc: Pick<StudioDocument, "columns">): boolean {
  return doc.columns.some((col, i) => col.turn && i > 0);
}

/** Put a corner before this column, or take it away. */
export function toggleColumnTurn(doc: StudioDocument, columnId: string): StudioDocument {
  const columns = doc.columns.map((col, i) => {
    if (col.id !== columnId || i === 0) return col;
    const { turn, ...rest } = col;
    return turn ? rest : { ...rest, turn: true };
  });
  return touch({ ...doc, columns });
}

const round1 = (v: number) => Math.round(v * 10) / 10;
const MIN_COLUMN_WIDTH_CM = 5;

/** Outer width of a straight piece in cm: the columns plus one board thickness. */
export function totalWidthCm(doc: StudioDocument): number {
  const sum = doc.columns.reduce((acc, col) => acc + col.width, 0);
  return round1(sum + doc.globals.thickness / 10);
}

/**
 * Fit the piece to an outer width. Every column keeps its share of the width;
 * the last column takes the rounding remainder so the total is exact.
 */
export function setTotalWidth(doc: StudioDocument, total: number): StudioDocument {
  const n = doc.columns.length;
  if (n === 0 || !Number.isFinite(total)) return doc;
  const current = doc.columns.reduce((acc, col) => acc + col.width, 0);
  const target = Math.max(n * MIN_COLUMN_WIDTH_CM, total - doc.globals.thickness / 10);
  if (current <= 0 || Math.abs(target - current) < 0.05) return doc;
  let used = 0;
  const columns = doc.columns.map((col, i) => {
    const width =
      i === n - 1
        ? Math.max(MIN_COLUMN_WIDTH_CM, round1(target - used))
        : Math.max(MIN_COLUMN_WIDTH_CM, round1((col.width * target) / current));
    used += width;
    return { ...col, width };
  });
  return touch({ ...doc, columns });
}

/** Depth in cm of one side of the piece (see columnRuns). */
export function runDepthCm(
  doc: Pick<StudioDocument, "globals">,
  runIndex: number,
  run: StudioColumn[],
): number {
  if (runIndex === 0) return doc.globals.depth;
  return run.find((col) => col.depth != null)?.depth ?? doc.globals.depth;
}

/** Outer length in cm of one side: its columns plus one board thickness. */
export function runWidthCm(doc: Pick<StudioDocument, "globals">, run: StudioColumn[]): number {
  return round1(run.reduce((acc, col) => acc + col.width, 0) + doc.globals.thickness / 10);
}

const MIN_DEPTH_CM = 5;

/** Set the depth of one side. The first side carries the depth of the piece. */
export function setRunDepth(doc: StudioDocument, runIndex: number, depth: number): StudioDocument {
  const runs = columnRuns(doc);
  const run = runs[runIndex];
  if (!run || !Number.isFinite(depth)) return doc;
  const value = Math.max(MIN_DEPTH_CM, round1(depth));
  if (runIndex === 0) {
    if (doc.globals.depth === value) return doc;
    // Sides that follow the piece keep following it; the others keep their own.
    return touch({ ...doc, globals: { ...doc.globals, depth: value } });
  }
  const ids = new Set(run.map((col) => col.id));
  const columns = doc.columns.map((col) => (ids.has(col.id) ? { ...col, depth: value } : col));
  return touch({ ...doc, columns });
}

/** Fit one side to an outer length, the way setTotalWidth fits a straight piece. */
export function setRunWidth(doc: StudioDocument, runIndex: number, total: number): StudioDocument {
  const run = columnRuns(doc)[runIndex];
  if (!run) return doc;
  const fitted = setTotalWidth({ ...doc, columns: run }, total);
  if (fitted.columns === run) return doc;
  const width = new Map(fitted.columns.map((col) => [col.id, col.width]));
  const columns = doc.columns.map((col) =>
    width.has(col.id) ? { ...col, width: width.get(col.id)! } : col,
  );
  return touch({ ...doc, columns });
}

export type PlanShape = "straight" | "l" | "u";
const RETURN_WIDTH_CM = 60;

/** The shape of the piece seen from above, or null for any other layout. */
export function planShape(doc: Pick<StudioDocument, "columns">): PlanShape | null {
  const turns = doc.columns.flatMap((col, i) => (col.turn && i > 0 ? [i] : []));
  // One corner is an L and two are a U, wherever they are: a side of a
  // kitchen is several columns long.
  if (turns.length === 0) return "straight";
  if (turns.length === 1) return "l";
  if (turns.length === 2) return "u";
  return null;
}

/**
 * A copy of a column to start a new side: same blocks, new ids. `blind` is the
 * length in cm this side loses to the corner it ends in (see setPlanShape).
 */
function returnColumn(source: StudioColumn, blind = 0): StudioColumn {
  return {
    id: genId("col"),
    width: round1(Math.min(source.width, RETURN_WIDTH_CM) + blind),
    noCarcass: source.noCarcass,
    cells: source.cells.map((cell) => ({
      ...cell,
      id: genId("cell"),
      subgrid: cell.subgrid && {
        ...cell.subgrid,
        cells: cell.subgrid.cells.map((sc) => ({ ...sc, id: genId("sg") })),
      },
    })),
  };
}

/**
 * Straight, L or U seen from above. The corners go to the ends of the piece:
 * an L turns before its last column, a U after its first and before its last.
 * A piece with too few columns gets a copy of its end column as the new side.
 * Going back to straight keeps every column.
 */
export function setPlanShape(doc: StudioDocument, shape: PlanShape): StudioDocument {
  if (doc.columns.length === 0 || planShape(doc) === shape) return doc;
  let columns = doc.columns.map((col) => {
    const straight: StudioColumn = { ...col };
    delete straight.turn;
    return straight;
  });
  if (shape === "l" && columns.length < 2) {
    columns = [...columns, returnColumn(columns[columns.length - 1])];
  }
  if (shape === "u") {
    // The piece so far stays in the middle or on the right; new sides go around it.
    if (columns.length < 2) columns = [...columns, returnColumn(columns[columns.length - 1])];
    // The end of a side stands behind the side that follows it, so the first
    // side is made longer by that depth: the part left in view is a return.
    if (columns.length < 3) {
      const blind = columns[0].depth ?? doc.globals.depth;
      columns = [returnColumn(columns[0], blind), ...columns];
    }
  }
  const last = columns.length - 1;
  columns = columns.map((col, i) =>
    (shape === "l" && i === last) || (shape === "u" && (i === 1 || i === last))
      ? { ...col, turn: true }
      : col,
  );
  return touch({ ...doc, columns });
}

export function deleteCells(doc: StudioDocument, ids: string[]): StudioDocument {
  const idSet = new Set(ids);
  const columns = doc.columns
    .map((col) => ({
      ...col,
      cells: col.cells.filter((cell) => !idSet.has(cell.id)),
    }))
    .filter((col) => col.cells.length > 0);
  return touch({ ...doc, columns });
}

export function setGlobals(
  doc: StudioDocument,
  patch: Partial<StudioGlobals>,
): StudioDocument {
  return touch({ ...doc, globals: { ...doc.globals, ...patch } });
}

export function addManualPanel(
  doc: StudioDocument,
  panel: Omit<ManualPanel, "id">,
): StudioDocument {
  const manualPanels = [...(doc.manualPanels ?? []), { ...panel, id: genId("mp") }];
  return touch({ ...doc, manualPanels });
}

export function updateManualPanel(
  doc: StudioDocument,
  id: string,
  patch: Partial<Omit<ManualPanel, "id">>,
): StudioDocument {
  const manualPanels = (doc.manualPanels ?? []).map((p) =>
    p.id === id ? { ...p, ...patch } : p,
  );
  return touch({ ...doc, manualPanels });
}

export function updateBandingOverride(
  doc: StudioDocument,
  panelKey: string,
  banding: { top: boolean; bottom: boolean; left: boolean; right: boolean },
): StudioDocument {
  return touch({ ...doc, bandingOverrides: { ...(doc.bandingOverrides ?? {}), [panelKey]: banding } });
}

export function deleteManualPanel(doc: StudioDocument, id: string): StudioDocument {
  const manualPanels = (doc.manualPanels ?? []).filter((p) => p.id !== id);
  return touch({ ...doc, manualPanels });
}

/** Toggle a horizontal deck merge between two adjacent columns.
 *  Key format: "${leftColId}:${rightColId}/${mi}/${j}"
 *  spanW = innerW_left + thickness + innerW_right (separator absorbed into the merged panel). */
export function toggleMergedDeck(
  doc: StudioDocument,
  leftColId: string,
  rightColId: string,
  mi: number,
  j: number,
): StudioDocument {
  const key = `${leftColId}:${rightColId}/${mi}/${j}`;
  const current = doc.globals.mergedDecks ?? [];
  const next = current.includes(key)
    ? current.filter((k) => k !== key)
    : [...current, key];
  return touch({ ...doc, globals: { ...doc.globals, mergedDecks: next } });
}

/** Toggle a spanning front between two vertically adjacent cells in the same column.
 *  Key format: "${colId}/${bottomCellId}/${topCellId}"
 *  Geometry builds a single tall door panel instead of two individual ones. */
export function toggleSpanningFront(
  doc: StudioDocument,
  colId: string,
  bottomCellId: string,
  topCellId: string,
): StudioDocument {
  const key = `${colId}/${bottomCellId}/${topCellId}`;
  const current = doc.globals.spanningFronts ?? [];
  const next = current.includes(key)
    ? current.filter((k) => k !== key)
    : [...current, key];
  return touch({ ...doc, globals: { ...doc.globals, spanningFronts: next } });
}

/** Toggle noCarcass mode on a column: suppresses structural panels (sides, decks, backs)
 *  so only the drawer content appears — a standalone drawer bank without a cabinet box. */
export function toggleNoCarcass(
  doc: StudioDocument,
  columnId: string,
): StudioDocument {
  const columns = doc.columns.map((col) =>
    col.id === columnId ? { ...col, noCarcass: !col.noCarcass } : col,
  );
  return touch({ ...doc, columns });
}

/** Toggle a cell's active state. Inactive cells are voids — no panels generated. */
export function toggleCellActive(doc: StudioDocument, cellId: string): StudioDocument {
  const columns = doc.columns.map((col) => ({
    ...col,
    cells: col.cells.map((cell) =>
      cell.id === cellId ? { ...cell, active: cell.active === false ? undefined : false } : cell,
    ),
  }));
  return touch({ ...doc, columns });
}

/** Switch one carcass board of the given blocks on or off. */
export function setCellsFace(
  doc: StudioDocument,
  ids: string[],
  face: CellFace,
  on: boolean,
): StudioDocument {
  const idSet = new Set(ids);
  const columns = doc.columns.map((col) => ({
    ...col,
    cells: col.cells.map((cell) => {
      if (!idSet.has(cell.id)) return cell;
      const faces: CellFaces = { ...cell.faces, [face]: on ? undefined : false };
      const anyOff = CELL_FACES.some((f) => faces[f] === false);
      return { ...cell, faces: anyOff ? faces : undefined };
    }),
  }));
  return touch({ ...doc, columns });
}

/**
 * The door of a piece: the first column that is one block with a hinged leaf,
 * open at the floor and at the back. -1 when the piece has none. Read from the
 * boards, not stored: a door made by hand counts, a door given a back or a
 * floor is a cabinet again, and columns added beside a door leave it a door.
 */
export function doorColumnIndex(doc: StudioDocument): number {
  return doc.columns.findIndex((column) => {
    if (column.cells.length !== 1 || column.noCarcass) return false;
    const [cell] = column.cells;
    if (cell.active === false || cell.subgrid) return false;
    const front = cellFront(cell);
    if (front !== "left" && front !== "right" && front !== "double") return false;
    return cell.faces?.bottom === false && cell.faces?.back === false;
  });
}

/** Put the given boards back, or take them off, in one step. */
export function setBoardsRemoved(doc: StudioDocument, keys: string[], removed: boolean): StudioDocument {
  const next = new Set(doc.globals.removedBoards ?? []);
  for (const key of keys) {
    if (removed) next.add(key);
    else next.delete(key);
  }
  return touch({ ...doc, globals: { ...doc.globals, removedBoards: [...next] } });
}

/** Sizes of what the editor adds around a worktop (cm). */
export const PEDESTAL_WIDTH = 40;
export const HUTCH_HEIGHT = 40;
export const HUTCH_DEPTH = 25;

/** The top board tied to a block (a worktop), if the piece has one. */
export function tiedTop(doc: Pick<StudioDocument, "spans" | "columns">): StudioSpan | undefined {
  const top = (doc.spans ?? []).find((s) => s.kind === "top" && s.onCellId != null);
  if (!top) return undefined;
  return doc.columns.some((c) => c.cells.some((cell) => cell.id === top.onCellId)) ? top : undefined;
}

/** Height of the drawers the editor hangs under a top (cm). */
export const DRAWER_BAND_HEIGHT = 12;

/** True for the block a worktop sits on when it is knee space: open at the floor, or a void. */
export function isKneeBlock(doc: Pick<StudioDocument, "spans" | "columns">, cellId: string): boolean {
  const top = tiedTop(doc);
  if (!top || top.onCellId !== cellId) return false;
  const cell = doc.columns.flatMap((c) => c.cells).find((c) => c.id === cellId);
  return cell != null && (cell.active === false || cell.faces?.bottom === false);
}

/**
 * Drawers under the top of a desk: the knee block gives its upper part to a
 * low drawer block, and the top moves onto it. The knee space stays below.
 * Returns the document and the id of the new block (null when it does not apply).
 */
export function addDrawerBand(doc: StudioDocument, cellId: string): { doc: StudioDocument; cellId: string | null } {
  const top = tiedTop(doc);
  if (!top || !isKneeBlock(doc, cellId)) return { doc, cellId: null };
  const band: StudioCell = {
    id: genId("cell"),
    interior: "drawer",
    drawerCount: 1,
    front: "none",
    height: DRAWER_BAND_HEIGHT,
  };
  let done = false;
  const columns = doc.columns.map((column) => {
    const i = column.cells.findIndex((c) => c.id === cellId);
    if (i < 0) return column;
    const knee = column.cells[i];
    if (knee.height < DRAWER_BAND_HEIGHT + 20) return column;
    done = true;
    const cells = [...column.cells];
    // The knee block gets its top board back: it is the floor of the drawers.
    cells[i] = {
      ...knee,
      height: Math.round((knee.height - DRAWER_BAND_HEIGHT) * 10) / 10,
      faces: knee.faces ? { ...knee.faces, top: undefined } : undefined,
    };
    cells.splice(i + 1, 0, band);
    return { ...column, cells };
  });
  if (!done) return { doc, cellId: null };
  const spans = (doc.spans ?? []).map((s) => (s.id === top.id ? { ...s, onCellId: band.id } : s));
  return { doc: touch({ ...doc, columns, spans }), cellId: band.id };
}

/**
 * Add a column to, or take it off, what a top covers. The covered columns stay
 * one stretch; the column of the block the top sits on always stays covered.
 */
export function toggleSpanColumn(doc: StudioDocument, id: string, index: number): StudioDocument {
  const span = (doc.spans ?? []).find((s) => s.id === id);
  if (!span || index < 0 || index >= doc.columns.length) return doc;
  let [a, b] = spanColumnRange(doc, span);
  const anchor = doc.columns.findIndex((c) => c.cells.some((cell) => cell.id === span.onCellId));
  if (index < a) a = index;
  else if (index > b) b = index;
  else if (index === anchor || a === b) return doc;
  else if (index === a) a += 1;
  else if (index === b) b -= 1;
  else if (anchor >= 0 && anchor < index) b = index - 1;
  else a = index + 1;
  const last = doc.columns.length - 1;
  return updateSpan(doc, id, {
    fromColumnId: a === 0 ? undefined : doc.columns[a].id,
    toColumnId: b === last ? undefined : doc.columns[b].id,
  });
}

/** First and last column a span covers. */
export function spanColumnRange(doc: Pick<StudioDocument, "columns">, span: StudioSpan): [number, number] {
  const last = doc.columns.length - 1;
  const from = doc.columns.findIndex((c) => c.id === span.fromColumnId);
  const to = doc.columns.findIndex((c) => c.id === span.toColumnId);
  const a = from < 0 ? 0 : from;
  return [a, to < 0 ? last : Math.max(a, to)];
}

/**
 * Heights (cm from the floor of the carcass) where a top board can sit: the
 * top of every block of the columns it covers, lowest first.
 */
export function spanLevels(doc: Pick<StudioDocument, "columns">, span: StudioSpan): { at: number; cellId: string }[] {
  const [a, b] = spanColumnRange(doc, span);
  const seen = new Map<number, string>();
  for (const column of doc.columns.slice(a, b + 1)) {
    let y = 0;
    for (const cell of column.cells) {
      y += cell.height;
      const at = Math.round(y * 10) / 10;
      if (!seen.has(at)) seen.set(at, cell.id);
    }
  }
  return [...seen.entries()].map(([at, cellId]) => ({ at, cellId })).sort((x, y) => x.at - y.at);
}

/** Height (cm) of the upper face of a top board. */
export function spanLevelCm(doc: Pick<StudioDocument, "columns">, span: StudioSpan): number {
  if (span.onCellId) {
    for (const column of doc.columns) {
      let y = 0;
      for (const cell of column.cells) {
        y += cell.height;
        if (cell.id === span.onCellId) return Math.round(y * 10) / 10;
      }
    }
  }
  const levels = spanLevels(doc, span);
  return levels.length > 0 ? levels[levels.length - 1].at : 0;
}

/** True when a top board has blocks above it. */
export function isSpanBelowTop(doc: Pick<StudioDocument, "columns">, span: StudioSpan): boolean {
  const levels = spanLevels(doc, span);
  return levels.length > 0 && spanLevelCm(doc, span) < levels[levels.length - 1].at - 0.05;
}

/** Move a top board one block boundary down (-1) or up (+1). It then stays on that block. */
export function stepSpanLevel(doc: StudioDocument, id: string, delta: number): StudioDocument {
  const span = (doc.spans ?? []).find((s) => s.id === id);
  if (!span) return doc;
  const levels = spanLevels(doc, span);
  if (levels.length === 0) return doc;
  const now = spanLevelCm(doc, span);
  let i = 0;
  levels.forEach((level, k) => {
    if (Math.abs(level.at - now) < Math.abs(levels[i].at - now)) i = k;
  });
  const next = levels[Math.min(levels.length - 1, Math.max(0, i + delta))];
  return updateSpan(doc, id, { onCellId: next.cellId });
}

/** The span of a kind, if the piece has one. The editor keeps one per kind. */
export function spanOf(doc: StudioDocument, kind: SpanKind): StudioSpan | undefined {
  return (doc.spans ?? []).find((s) => s.kind === kind);
}

/** Add a span of this kind over the whole piece, or remove it. */
export function toggleSpan(doc: StudioDocument, kind: SpanKind): StudioDocument {
  const spans = doc.spans ?? [];
  const next = spans.some((s) => s.kind === kind)
    ? spans.filter((s) => s.kind !== kind)
    : [...spans, { id: genId("span"), kind }];
  return touch({ ...doc, spans: next });
}

export function updateSpan(
  doc: StudioDocument,
  id: string,
  patch: Partial<Omit<StudioSpan, "id" | "kind">>,
): StudioDocument {
  const spans = (doc.spans ?? []).map((s) => (s.id === id ? { ...s, ...patch } : s));
  return touch({ ...doc, spans });
}

/** Remove one generated board, or put it back. `key` is a Box3D.key. */
export function toggleRemovedBoard(doc: StudioDocument, key: string): StudioDocument {
  const current = doc.globals.removedBoards ?? [];
  const removedBoards = current.includes(key)
    ? current.filter((k) => k !== key)
    : [...current, key];
  return touch({ ...doc, globals: { ...doc.globals, removedBoards } });
}

/** Set (or clear) a subgrid on a cell. cols=1 rows=1 removes the subgrid. */
export function setSubGrid(
  doc: StudioDocument,
  cellId: string,
  cols: number,
  rows: number,
): StudioDocument {
  const columns = doc.columns.map((col) => ({
    ...col,
    cells: col.cells.map((cell) => {
      if (cell.id !== cellId) return cell;
      if (cols <= 1 && rows <= 1) return { ...cell, subgrid: undefined };
      const existing = cell.subgrid;
      const subCells: SubGridCell[] = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const prev = existing?.cells.find((s) => s.row === r && s.col === c);
          subCells.push({ id: prev?.id ?? genId("sg"), row: r, col: c, active: prev?.active });
        }
      }
      return { ...cell, subgrid: { cols, rows, cells: subCells } };
    }),
  }));
  return touch({ ...doc, columns });
}

/** Toggle the active state of a single subcell within a cell's subgrid. */
export function toggleSubGridCell(
  doc: StudioDocument,
  cellId: string,
  row: number,
  col: number,
): StudioDocument {
  const columns = doc.columns.map((colObj) => ({
    ...colObj,
    cells: colObj.cells.map((cell) => {
      if (cell.id !== cellId || !cell.subgrid) return cell;
      const subCells = cell.subgrid.cells.map((sc) =>
        sc.row === row && sc.col === col
          ? { ...sc, active: sc.active === false ? undefined : false }
          : sc,
      );
      return { ...cell, subgrid: { ...cell.subgrid, cells: subCells } };
    }),
  }));
  return touch({ ...doc, columns });
}

/** Toggle column grouping between two adjacent columns.
 *  When grouped: floor, ceiling and back panels span both columns as one wide piece.
 *  The separator side panel between them is KEPT.
 *  Key format: "${leftColId}:${rightColId}" */
export function toggleOpenJoint(
  doc: StudioDocument,
  leftColId: string,
  rightColId: string,
): StudioDocument {
  const key = `${leftColId}:${rightColId}`;
  const current = doc.globals.openJoints ?? [];
  const on = current.includes(key);
  const next = on ? current.filter((k) => k !== key) : [...current, key];
  // A new join follows the gaps: each part is joined on its own.
  const gaps = { ...(doc.globals.jointGaps ?? {}) };
  delete gaps[key];
  const jointGaps = on ? gaps : { ...gaps, [key]: false };
  return touch({
    ...doc,
    globals: { ...doc.globals, openJoints: next, jointGaps: Object.keys(jointGaps).length > 0 ? jointGaps : undefined },
  });
}

/** Joined columns: run the join over the gaps as one body, or join each part on its own. */
export function setJointGaps(doc: StudioDocument, leftColId: string, rightColId: string, include: boolean): StudioDocument {
  const key = `${leftColId}:${rightColId}`;
  if (!(doc.globals.openJoints ?? []).includes(key)) return doc;
  return touch({ ...doc, globals: { ...doc.globals, jointGaps: { ...(doc.globals.jointGaps ?? {}), [key]: include } } });
}

/** Join two boards into one (see globals.joinedBoards). Check it first with previewBoardJoin. */
export function joinBoards(doc: StudioDocument, a: string, b: string): StudioDocument {
  const pairs = doc.globals.joinedBoards ?? [];
  if (pairs.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) return doc;
  return touch({ ...doc, globals: { ...doc.globals, joinedBoards: [...pairs, [a, b]] } });
}

/**
 * Separate a joined board ("join:<a>+<b>") back into its two boards, and any
 * join made later on top of it.
 */
export function separateBoards(doc: StudioDocument, joinedKey: string): StudioDocument {
  const pairs = doc.globals.joinedBoards ?? [];
  const gone = new Set<string>([joinedKey]);
  const keep: [string, string][] = [];
  for (const [a, b] of pairs) {
    const key = `join:${a}+${b}`;
    if (gone.has(key) || gone.has(a) || gone.has(b)) gone.add(key);
    else keep.push([a, b]);
  }
  if (keep.length === pairs.length) return doc;
  return touch({ ...doc, globals: { ...doc.globals, joinedBoards: keep.length > 0 ? keep : undefined } });
}

/** Does any of these two columns have a gap (an inactive block)? */
export function columnsHaveGap(doc: StudioDocument, leftColId: string, rightColId: string): boolean {
  return doc.columns.some((c) => (c.id === leftColId || c.id === rightColId) && c.cells.some((x) => x.active === false));
}

// ── Doors across columns (WideFront) ────────────────────────────────────────

/** A wide front that can be built: its blocks, in order, and the width it covers. */
export interface WideFrontRow {
  front: WideFront;
  columns: number[]; // column indexes, consecutive
  cells: StudioCell[];
  /**
   * From the first opening's left edge to the last one's right edge. For one
   * block with its own size it is the size as typed; the builder measures the
   * real opening (see blockLeafWidths in geometry.ts).
   */
  widthCm: number;
}

function locateCell(doc: StudioDocument, cellId: string) {
  for (let ci = 0; ci < doc.columns.length; ci++) {
    const idx = doc.columns[ci].cells.findIndex((c) => c.id === cellId);
    if (idx >= 0) {
      const cells = doc.columns[ci].cells;
      const bottom = cells.slice(0, idx).reduce((sum, c) => sum + c.height, 0);
      return { ci, idx, cell: cells[idx], bottom };
    }
  }
  return null;
}

/** Blocks, left to right, that one set of doors can cover; null when they cannot. */
function wideRow(doc: StudioDocument, front: WideFront): WideFrontRow | null {
  if (front.cells.length < 1 || new Set(front.cells).size !== front.cells.length) return null;
  const solo = front.cells.length === 1;
  const shared = new Set((doc.globals.spanningFronts ?? []).flatMap((key) => key.split("/").slice(1)));
  const found = front.cells.map((id) => locateCell(doc, id));
  if (found.some((f) => !f)) return null;
  const spots = found as NonNullable<(typeof found)[number]>[];
  for (let i = 0; i < spots.length; i++) {
    const { ci, cell, bottom } = spots[i];
    const col = doc.columns[ci];
    // A block with its own size keeps its own box: it takes doors alone, never joined.
    if (cell.active === false || col.noCarcass || (!solo && isIndependentCell(cell))) return null;
    if (cellInterior(cell) === "drawer" || shared.has(cell.id)) return null;
    if ((cell.subgrid?.cols ?? 1) > 1 || (cell.subgrid?.rows ?? 1) > 1) return null;
    if (i === 0) continue;
    // Next column, same side of any corner, same level and height.
    if (ci !== spots[i - 1].ci + 1 || col.turn === true) return null;
    if (Math.abs(bottom - spots[0].bottom) > 0.05) return null;
    if (Math.abs(cell.height - spots[0].cell.height) > 0.05) return null;
  }
  const own = solo && isIndependentCell(spots[0].cell);
  const widthCm = own
    ? (spots[0].cell.width ?? doc.columns[spots[0].ci].width) - (2 * doc.globals.thickness) / 10
    : spots.reduce((sum, s) => sum + doc.columns[s.ci].width, 0) - doc.globals.thickness / 10;
  return { front, columns: spots.map((s) => s.ci), cells: spots.map((s) => s.cell), widthCm: round1(widthCm) };
}

/** Every wide front that can be built. A block belongs to the first one that names it. */
export function wideFrontRows(doc: StudioDocument): WideFrontRow[] {
  const taken = new Set<string>();
  const rows: WideFrontRow[] = [];
  for (const front of doc.globals.wideFronts ?? []) {
    const row = wideRow(doc, front);
    if (!row || row.cells.some((c) => taken.has(c.id))) continue;
    row.cells.forEach((c) => taken.add(c.id));
    rows.push(row);
  }
  return rows;
}

/** Width in cm of each leaf, left to right. They add up to the width of the row. */
export function wideLeafWidths(row: Pick<WideFrontRow, "front" | "widthCm">): number[] {
  const n = Math.max(1, Math.min(WIDE_FRONT_MAX_DOORS, Math.round(row.front.doors) || 1));
  if (n === 1) return [row.widthCm];
  const rest = n - 1;
  const first =
    row.front.first == null
      ? row.widthCm / n
      : Math.max(WIDE_LEAF_MIN_CM, Math.min(row.widthCm - WIDE_LEAF_MIN_CM * rest, row.front.first));
  return [first, ...Array.from({ length: rest }, () => (row.widthCm - first) / rest)];
}

/** The block beside this one, in the next column, that could share its doors. */
export function wideNeighbor(doc: StudioDocument, cellId: string): StudioCell | null {
  const spot = locateCell(doc, cellId);
  const next = spot && doc.columns[spot.ci + 1];
  if (!spot || !next) return null;
  let bottom = 0;
  for (const cell of next.cells) {
    if (Math.abs(bottom - spot.bottom) <= 0.05) {
      const pair: WideFront = { id: "", cells: [cellId, cell.id], doors: 2 };
      return wideRow(doc, pair) ? cell : null;
    }
    bottom += cell.height;
  }
  return null;
}

const withWideFronts = (doc: StudioDocument, wideFronts: WideFront[]): StudioDocument =>
  touch({ ...doc, globals: { ...doc.globals, wideFronts: wideFronts.length ? wideFronts : undefined } });

/**
 * Tap on the joint between two neighboring blocks: their doors become one set
 * across both, or, when they already share one, the set is cut at that joint.
 */
export function toggleWideJoint(doc: StudioDocument, leftCellId: string, rightCellId: string): StudioDocument {
  if (wideNeighbor(doc, leftCellId)?.id !== rightCellId) return doc;
  const rows = wideFrontRows(doc);
  const valid = rows.map((r) => r.front);
  const a = valid.find((f) => f.cells.includes(leftCellId));
  const b = valid.find((f) => f.cells.includes(rightCellId));
  const others = valid.filter((f) => f !== a && f !== b);

  if (a && a === b) {
    // Cut here. A side left with one block goes back to its own door.
    const at = a.cells.indexOf(rightCellId);
    const parts = [a.cells.slice(0, at), a.cells.slice(at)].filter((cells) => cells.length > 1);
    const kept = parts.map((cells, i) => ({
      id: i === 0 ? a.id : genId("wide"),
      cells,
      doors: Math.min(a.doors, cells.length),
    }));
    return withWideFronts(doc, [...others, ...kept]);
  }

  const cells = [...(a?.cells ?? [leftCellId]), ...(b?.cells ?? [rightCellId])];
  const joined: WideFront = { id: a?.id ?? b?.id ?? genId("wide"), cells, doors: a?.doors ?? b?.doors ?? 2 };
  if (!wideRow(doc, joined)) return doc;
  return withWideFronts(doc, [...others, joined]);
}

/** Number of leaves and width of the first one. `first: null` = all equal again. */
export function setWideFront(
  doc: StudioDocument,
  id: string,
  patch: { doors?: number; first?: number | null },
): StudioDocument {
  const current = doc.globals.wideFronts ?? [];
  const front = current.find((f) => f.id === id);
  if (!front) return doc;
  const next: WideFront = { ...front };
  if (patch.doors != null) {
    next.doors = Math.max(1, Math.min(WIDE_FRONT_MAX_DOORS, Math.round(patch.doors)));
    if (next.doors === 1) delete next.first;
  }
  if (patch.first === null) delete next.first;
  else if (patch.first != null && Number.isFinite(patch.first)) next.first = round1(Math.max(WIDE_LEAF_MIN_CM, patch.first));
  if (next.doors === front.doors && next.first === front.first) return doc;
  return withWideFronts(doc, current.map((f) => (f.id === id ? next : f)));
}

/** True when this block can take doors of its own count and widths. */
export function canSplitDoors(doc: StudioDocument, cellId: string): boolean {
  return wideRow(doc, { id: "", cells: [cellId], doors: 2 }) != null;
}

/**
 * Doors of one block: two or more make a set of its own (a division under
 * every place two doors meet); one takes the block back to its own door.
 * A block that already shares doors with its neighbors changes that set.
 */
export function setBlockDoors(doc: StudioDocument, cellId: string, doors: number): StudioDocument {
  const n = Math.max(1, Math.min(WIDE_FRONT_MAX_DOORS, Math.round(doors) || 1));
  const row = wideFrontRows(doc).find((r) => r.cells.some((c) => c.id === cellId));
  if (row) {
    return row.cells.length === 1 && n === 1 ? removeWideFront(doc, row.front.id) : setWideFront(doc, row.front.id, { doors: n });
  }
  if (n < 2 || !canSplitDoors(doc, cellId)) return doc;
  // Sets that can no longer be built are dropped on the way, this block's first.
  const kept = (doc.globals.wideFronts ?? []).filter((f) => !f.cells.includes(cellId));
  return withWideFronts(doc, [...kept, { id: genId("wide"), cells: [cellId], doors: n }]);
}

/** Back to one door per block. */
export function removeWideFront(doc: StudioDocument, id: string): StudioDocument {
  const current = doc.globals.wideFronts ?? [];
  if (!current.some((f) => f.id === id)) return doc;
  return withWideFronts(doc, current.filter((f) => f.id !== id));
}
