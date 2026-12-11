/**
 * lib/studio/geometry.ts
 * Pure builder: StudioDocument -> list of 3D boxes (the cabinet carcass + cell
 * content). Single source of truth consumed by the r3f viewer (Phase 4) and the
 * despiece engine (Phase 5).
 *
 * The Studio document stores authoring dimensions in centimeters. This builder
 * converts those values to meters for Three.js. Coordinate convention after
 * conversion: x = width (left->right), y = height (up), z = depth
 * (front face at z=0, back at z=D). `pos` is the box CENTER and
 * `size` is [w, h, d] — matching three.js boxGeometry which is centered.
 *
 * Stacked modules: when a column's total height exceeds MAX_MODULE_HEIGHT_M,
 * the column is split into independent stacked modules. Each module gets its
 * own lateral side panels and top/bottom deck panels — matching real furniture
 * construction where tall carcasses are built as two bolted units.
 */
import { CASING_COLOR, ROLE_COLORS } from "./colors";
import {
  SPAN_DEFAULTS,
  cellFaces,
  cellFront,
  cellInterior,
  columnRuns,
  doorColumnIndex,
  isIndependentCell,
  runDepthCm,
  spanLevelCm,
  wideFrontRows,
  wideLeafWidths,
} from "./document";
import type { CellFaces, CellFront, StudioCell, StudioColumn, StudioDocument, StudioSpan, WideFront } from "./document";

export type BoxRole =
  | "deck"
  | "side"
  | "back"
  | "door"
  | "drawer-front"
  | "drawer-side"
  | "drawer-back"
  | "drawer-bottom"
  | "drawer-inner-front"
  | "shelf"
  | "hanging-rail"   // horizontal clothes rod structural bar
  | "hanging-bar"    // individual hanging bar (not a cut panel)
  | "divider-panel"  // vertical divider panel
  | "fixed-panel"    // fixed vertical board: fixed front, casing, kick board
  | "door-stop"      // strip inside a door frame that the leaf closes against
  | "top";           // board laid over columns (desk top, counter)

export interface Box3D {
  id: string;
  /**
   * Stable identity built from column and cell ids, so it keeps pointing at the
   * same board when columns or cells are added, removed or reordered. This is
   * what `globals.removedBoards` stores.
   */
  key?: string;
  role: BoxRole;
  pos: [number, number, number]; // center, meters
  size: [number, number, number]; // [w, h, d], meters
  color: string;
  rotation?: [number, number, number];
  /**
   * Plan-view rotation about the vertical axis, in radians, applied around
   * `pos` before `rotation`. Only set by planAssembly() for runs after a corner.
   */
  yaw?: number;
  meta?: {
    run?: number; // run index after corners (0 or missing = first run)
    column?: number;
    columnRight?: number; // for merged spanning decks: the right-column index
    cell?: number;
    drawer?: number;
    side?: "left" | "right" | "up";
    deckIndex?: number;
    deckCount?: number;
    module?: number; // stacked module index (0 = bottom)
    merged?: boolean; // true when two adjacent-column decks are merged into one spanning panel
    /** A board along the piece (top, kick) meets another board at this end: no edge band there. */
    jointStart?: boolean;
    jointEnd?: boolean;
  };
}

export type AssemblyState = "closed" | "open";

const mm = (v: number) => v / 1000;
const cm = (v: number) => v / 100;
const cellH = (c: StudioCell) => Math.max(0.02, cm(c.height));
const isCellActive = (c: StudioCell) => c.active !== false;
/**
 * A split block with an emptied part gets one back per filled part, so the hole
 * is open at the rear. With every part filled it keeps its single back.
 */
const hasEmptiedPart = (c: StudioCell) =>
  c.subgrid?.cells.some((s) => s.active === false) ?? false;

function getCellAtY(mod: ModuleSegment, y: number): StudioCell | null {
  let cur = mod.startY;
  for (const cell of mod.cells) {
    const end = cur + cellH(cell);
    if (y >= cur && y <= end) return cell;
    cur = end;
  }
  return null;
}

// Each stacked module must be no taller than this (mirrors MAX_MODULE_HEIGHT_CM)
const MAX_MODULE_HEIGHT_M = 2.40;

interface ModuleSegment {
  cells: StudioCell[];
  startY: number;     // Y of the module's floor (meters)
  height: number;     // total height of this module (meters)
  cellOffset: number; // global index of the first cell in col.cells
}

/**
 * Split a column's cells into stacked module segments, each ≤ MAX_MODULE_HEIGHT_M.
 * Greedy: pack cells until the next one would overflow, then start a new segment.
 */
function splitColumnIntoModules(col: StudioColumn): ModuleSegment[] {
  const segments: ModuleSegment[] = [];
  let currentCells: StudioCell[] = [];
  let currentH = 0;
  let startY = 0;
  let segCellOffset = 0;

  for (let i = 0; i < col.cells.length; i++) {
    const cell = col.cells[i];
    const ch = cellH(cell);
    if (currentH > 0 && currentH + ch > MAX_MODULE_HEIGHT_M) {
      segments.push({ cells: [...currentCells], startY, height: currentH, cellOffset: segCellOffset });
      startY += currentH;
      currentCells = [];
      currentH = 0;
      segCellOffset = i;
    }
    currentCells.push(cell);
    currentH += ch;
  }
  if (currentCells.length > 0) {
    segments.push({ cells: currentCells, startY, height: currentH, cellOffset: segCellOffset });
  }
  return segments;
}

interface CellCtx {
  cx: number;
  innerW: number;
  bottom: number;
  top: number;
  D: number;
  t: number;
  ci: number;
  idx: number;
  state: AssemblyState;
  skipFront?: boolean; // true when this cell is part of a spanning front pair
  /** Thickness of the back board behind the content (m). Missing = t; 0 = no back. */
  backT?: number;
  /** A door of another block runs over this one: its drawers are inner drawers, with no front of their own. */
  behindDoor?: boolean;
  /** Thickness of each kind of part; missing = the piece's boards. */
  P?: PartT;
  /** Where the next side of a corner begins (x, meters): fronts keep to what stays in view. */
  frontLimit?: number;
}

/** Narrowest front that is still a door or a drawer; below it the part in view gets a filler strip. */
const MIN_FRONT_IN_VIEW = 0.15;

/**
 * The end of a side stands behind the side that follows it. The front of the
 * block there covers only the part left in view: a narrower door or drawers,
 * or a fixed filler strip when that part is too thin to open. Returns
 * undefined when the whole block is in view.
 */
function frontInView(
  cx: number,
  innerW: number,
  limit: number | undefined,
): { cx: number; innerW: number; filler: boolean } | null | undefined {
  if (limit == null) return undefined;
  const x0 = cx - innerW / 2;
  const x1 = Math.min(cx + innerW / 2, limit);
  if (x1 >= cx + innerW / 2 - 1e-6) return undefined;
  const w = x1 - x0;
  if (w < 0.005) return null; // nothing in view
  return { cx: (x0 + x1) / 2, innerW: w, filler: w < MIN_FRONT_IN_VIEW };
}

/** The front a block in a corner gets: it hinges on the side that stays in view. */
function frontAtCorner(front: CellFront, view: { filler: boolean }): CellFront {
  if (front === "none") return "none";
  if (view.filler) return "panel";
  return front === "right" || front === "double" ? "left" : front;
}

function addCellContent(boxes: Box3D[], cell: StudioCell, ctx: CellCtx): void {
  const { bottom, top, D, t, ci, idx, state } = ctx;
  const ch = Math.max(0.02, top - bottom);
  const cyc = (bottom + top) / 2;
  const gap = 0.003;

  // In a corner the fronts keep to the part in view; drawers go where their fronts go.
  const view = frontInView(ctx.cx, ctx.innerW, ctx.frontLimit);
  const narrowDrawers = view != null && !view.filler && cellInterior(cell) === "drawer";
  const cx = narrowDrawers ? view.cx : ctx.cx;
  const innerW = narrowDrawers ? view.innerW : ctx.innerW;
  // Drawers too thin to pull, or out of view: the box stays empty behind a filler.
  const interior = view !== undefined && !narrowDrawers && cellInterior(cell) === "drawer" ? "empty" : cellInterior(cell);
  const front = view ? frontAtCorner(cellFront(cell), view) : cellFront(cell);

  switch (interior) {
    case "shelf": {
      const n = Math.max(0, cell.shelfCount ?? 1);
      // 1 cm back from the front; it ends at the face of the back board, or 1 cm
      // short of the rear when there is none.
      const z0 = 0.01;
      const z1 = D - (ctx.backT ?? t) - (ctx.backT === 0 ? 0.01 : 0);
      for (let s = 1; s <= n; s += 1) {
        const yy = bottom + (ch * s) / (n + 1);
        boxes.push({
          id: `shelf-${ci}-${idx}-${s}`,
          role: "shelf",
          pos: [cx, yy, (z0 + z1) / 2],
          size: [innerW, t, Math.max(0.01, z1 - z0)],
          color: ROLE_COLORS.shelf,
          meta: { column: ci, cell: idx, deckIndex: s, deckCount: n + 1 },
        });
      }
      break;
    }
    case "drawer": {
      const n = Math.max(1, cell.drawerCount ?? 1);
      const fh = ch / n - gap;
      const sideT = ctx.P?.drawerBox ?? Math.min(t, Math.max(0.008, t * 0.83));
      const bottomT = ctx.P?.drawerBottom ?? Math.min(t, Math.max(0.004, t * 0.28));
      const drawerFrontT = frontT(cell, t, ctx.P);
      const backT = sideT;
      const drawerDepth = Math.max(0.05, D - t - 0.02);
      const sideH = Math.max(0.04, fh - 0.02);
      const drawerInnerW = Math.max(0.02, innerW - sideT * 2);
      const frontZ = -drawerFrontT / 2;
      const drawerCenterZ = t + drawerDepth / 2;
      for (let d = 0; d < n; d += 1) {
        const yy = bottom + gap / 2 + fh / 2 + d * (ch / n);
        const boxY = yy;
        const openZ = state === "open" ? -(0.14 + (n - 1 - d) * 0.06) : 0;
        if (!ctx.behindDoor) boxes.push({
          id: `drawer-${ci}-${idx}-${d}`,
          role: "drawer-front",
          pos: [cx, yy, frontZ + openZ],
          size: [innerW - gap, fh, drawerFrontT],
          color: ROLE_COLORS["drawer-front"],
          meta: { column: ci, cell: idx, drawer: d },
        });
        boxes.push({
          id: `drawer-side-l-${ci}-${idx}-${d}`,
          role: "drawer-side",
          pos: [cx - drawerInnerW / 2 - sideT / 2, boxY, drawerCenterZ + openZ],
          size: [sideT, sideH, drawerDepth],
          color: ROLE_COLORS["drawer-side"],
          meta: { column: ci, cell: idx, drawer: d, side: "left" },
        });
        boxes.push({
          id: `drawer-side-r-${ci}-${idx}-${d}`,
          role: "drawer-side",
          pos: [cx + drawerInnerW / 2 + sideT / 2, boxY, drawerCenterZ + openZ],
          size: [sideT, sideH, drawerDepth],
          color: ROLE_COLORS["drawer-side"],
          meta: { column: ci, cell: idx, drawer: d, side: "right" },
        });
        boxes.push({
          id: `drawer-back-${ci}-${idx}-${d}`,
          role: "drawer-back",
          pos: [cx, boxY, t + drawerDepth - backT / 2 + openZ],
          size: [drawerInnerW, sideH, backT],
          color: ROLE_COLORS["drawer-back"],
          meta: { column: ci, cell: idx, drawer: d },
        });
        boxes.push({
          id: `drawer-bottom-${ci}-${idx}-${d}`,
          role: "drawer-bottom",
          pos: [cx, boxY - sideH / 2 + bottomT / 2, drawerCenterZ + openZ],
          size: [drawerInnerW, bottomT, drawerDepth - backT],
          color: ROLE_COLORS["drawer-bottom"],
          meta: { column: ci, cell: idx, drawer: d },
        });
        boxes.push({
          id: `drawer-inner-front-${ci}-${idx}-${d}`,
          role: "drawer-inner-front",
          pos: [cx, boxY, t + backT / 2 + openZ],
          size: [drawerInnerW, sideH, backT],
          color: ROLE_COLORS["drawer-inner-front"],
          meta: { column: ci, cell: idx, drawer: d },
        });
      }
      break;
    }
    case "hanging": {
      // Horizontal clothes rail near the top of the compartment
      const railH = Math.min(t * 1.2, 0.025);
      const railY = top - railH / 2 - 0.005;
      boxes.push({
        id: `hanging-rail-${ci}-${idx}`,
        role: "hanging-rail",
        pos: [cx, railY, D / 2],
        size: [innerW, railH, D * 0.12],
        color: ROLE_COLORS["hanging-rail"],
        meta: { column: ci, cell: idx },
      });
      // Individual hanging bars below the rail (visual only, not cut panels)
      const nBars = Math.max(2, Math.round(innerW / 0.15));
      const barH = (top - bottom) * 0.50;
      const barY = railY - barH / 2 - railH / 2;
      for (let h = 0; h < nBars; h++) {
        const bx = cx - innerW / 2 + (innerW / (nBars + 1)) * (h + 1);
        boxes.push({
          id: `hanging-bar-${ci}-${idx}-${h}`,
          role: "hanging-bar",
          pos: [bx, barY, D * 0.40],
          size: [0.008, barH, 0.008],
          color: ROLE_COLORS["hanging-bar"],
          meta: { column: ci, cell: idx },
        });
      }
      break;
    }
    case "divider": {
      const n = Math.max(1, cell.dividerCount ?? 1);
      // From the floor to the top of the block: nothing sits between them.
      const divH = Math.max(0.02, ch);
      // Half a board back from the front, up to the face of the back board.
      const z1 = D - (ctx.backT ?? t);
      for (let d = 0; d < n; d++) {
        const dx = cx - innerW / 2 + (innerW * (d + 1)) / (n + 1);
        boxes.push({
          id: `divider-panel-${ci}-${idx}-${d}`,
          role: "divider-panel",
          pos: [dx, cyc, (t / 2 + z1) / 2],
          size: [t, divH, Math.max(0.01, z1 - t / 2)],
          color: ROLE_COLORS["divider-panel"],
          meta: { column: ci, cell: idx },
        });
      }
      break;
    }
    case "appliance":
      break; // open space reserved for appliance — no structural panels generated

    default:
      break; // "empty" -> open compartment, no interior parts
  }

  // Front doors are independent of the interior.
  // Skip if this cell is part of a spanning front pair — a single tall door is
  // added for the whole pair after the main loop.
  if (ctx.skipFront || view === null) return;
  // Drawers are their own fronts: no door over them (as the drawing shows).
  if (interior === "drawer") return;
  // Drawers out of the corner leave their part in view to a filler strip.
  const closing = view && interior === "empty" && cellInterior(cell) === "drawer" ? "panel" : front;
  addFront(boxes, closing, {
    cx: view ? view.cx : cx, innerW: view ? view.innerW : innerW,
    cyc, ch, top, t: frontT(cell, t, ctx.P), ci, idx, gap, state, inset: cell.frontSpec?.inset,
  });
}

/** Thickness of a block's front board, in meters. */
const frontT = (cell: StudioCell, t: number, P?: PartT) =>
  cell.frontSpec?.thickness != null ? Math.max(0.003, mm(cell.frontSpec.thickness)) : (P?.front ?? t);

/** Thickness of each kind of part, in meters (see PartThickness). */
interface PartT {
  back: number;
  front: number;
  drawerBox?: number;
  drawerBottom?: number;
}

function partThicknessOf(doc: StudioDocument): PartT {
  const t = mm(doc.globals.thickness);
  const p = doc.globals.partThickness ?? {};
  const of = (v?: number) => (v != null && v > 0 ? Math.max(0.002, mm(v)) : undefined);
  return { back: of(p.back) ?? t, front: of(p.front) ?? t, drawerBox: of(p.drawerBox), drawerBottom: of(p.drawerBottom) };
}

interface FrontCtx {
  /** The leaf sits inside the box, flush with its front edge (see FrontSpec.inset). */
  inset?: boolean;
  cx: number;
  innerW: number;
  cyc: number;
  ch: number;
  top: number;
  t: number;
  ci: number;
  idx: number | string; // string used for spanning-front unique IDs
  gap: number;
  state: AssemblyState;
}

function addFront(boxes: Box3D[], front: CellFront, ctx: FrontCtx): void {
  const first = boxes.length;
  addFrontBoards(boxes, front, ctx);
  if (!ctx.inset) return;
  // A cabinet front lies on the box; a room door sits one leaf deeper, inside it.
  for (let i = first; i < boxes.length; i += 1) {
    const [x, y, z] = boxes[i].pos;
    boxes[i] = { ...boxes[i], pos: [x, y, z + ctx.t] };
  }
}

/**
 * Front of a split block. A double door on a block split in three or more
 * parts across is one leaf per part: each leaf has a divider or a side to
 * hinge on (four doors on a wide upper cabinet). Any other case is the
 * block's one front, as before.
 */
function addSplitFront(boxes: Box3D[], cell: StudioCell, ctx: FrontCtx): void {
  const cols = cell.subgrid?.cols ?? 1;
  const front = cellFront(cell);
  if (front !== "double" || cols < 3) {
    addFront(boxes, front, ctx);
    return;
  }
  const { cx, innerW, cyc, ch, t, ci, idx, gap, state } = ctx;
  const w = innerW / cols;
  for (let c = 0; c < cols; c += 1) {
    const left = cx - innerW / 2 + c * w;
    const hinge = c % 2 === 0 ? "left" : "right";
    const leaf = doorBox(`door-${ci}-${idx}-p${c}`, hinge === "left" ? left : left + w, w - gap, cyc, ch - gap, t, hinge, state);
    boxes.push(ctx.inset ? { ...leaf, pos: [leaf.pos[0], leaf.pos[1], leaf.pos[2] + t] } : leaf);
  }
}

/** The front of a split block, kept to the part in view when the block ends a side of a corner. */
function addSplitFrontInView(boxes: Box3D[], cell: StudioCell, ctx: FrontCtx, limit: number | undefined): void {
  const view = frontInView(ctx.cx, ctx.innerW, limit);
  if (view === undefined) addSplitFront(boxes, cell, ctx);
  else if (view) addFront(boxes, frontAtCorner(cellFront(cell), view), { ...ctx, cx: view.cx, innerW: view.innerW });
}

function addFrontBoards(boxes: Box3D[], front: CellFront, ctx: FrontCtx): void {
  const { cx, innerW, cyc, ch, top, t, ci, idx, gap, state } = ctx;
  switch (front) {
    case "double": {
      const leafW = innerW / 2 - gap;
      boxes.push(doorBox(`door-${ci}-${idx}-l`, cx - innerW / 2, leafW, cyc, ch - gap, t, "left", state));
      boxes.push(doorBox(`door-${ci}-${idx}-r`, cx + innerW / 2, leafW, cyc, ch - gap, t, "right", state));
      break;
    }
    case "left":
      boxes.push(doorBox(`door-${ci}-${idx}`, cx - innerW / 2, innerW - gap, cyc, ch - gap, t, "left", state));
      break;
    case "right":
      boxes.push(doorBox(`door-${ci}-${idx}`, cx + innerW / 2, innerW - gap, cyc, ch - gap, t, "right", state));
      break;
    case "flip-up":
      boxes.push(flipDoorBox(`door-${ci}-${idx}`, cx, innerW - gap, cyc, ch - gap, t, top, state));
      break;
    case "panel":
      // Fixed board: same place as a door, never swings.
      boxes.push({
        id: `panel-${ci}-${idx}`,
        role: "fixed-panel",
        pos: [cx, cyc, -t / 2],
        size: [innerW - gap, ch - gap, t],
        color: ROLE_COLORS["fixed-panel"],
        meta: { column: ci },
      });
      break;
    default:
      break; // "none" -> open front
  }
}

/**
 * Lift-up door: hinged along the TOP edge, swinging the bottom outward/up.
 * Rotates about the X axis (vs. the Y-axis swing of side doors).
 */
function flipDoorBox(
  id: string,
  cx: number,
  width: number,
  cy: number,
  height: number,
  t: number,
  topY: number,
  state: AssemblyState,
): Box3D {
  if (state === "closed") {
    return {
      id,
      role: "door",
      pos: [cx, cy, -t / 2],
      size: [width, height, t],
      color: ROLE_COLORS.door,
      rotation: [0, 0, 0],
      meta: { side: "up" },
    };
  }

  const angle = Math.PI * 0.46;
  const hingeY = topY - gapless(t); // hinge sits at the top edge of the opening
  return {
    id,
    role: "door",
    pos: [
      cx,
      hingeY - Math.cos(angle) * (height / 2),
      -Math.sin(angle) * (height / 2) - Math.cos(angle) * (t / 2),
    ],
    size: [width, height, t],
    color: ROLE_COLORS.door,
    rotation: [angle, 0, 0],
    meta: { side: "up" },
  };
}

const gapless = (t: number) => t / 2;

function doorBox(
  id: string,
  hingeX: number,
  width: number,
  cy: number,
  height: number,
  t: number,
  hinge: "left" | "right",
  state: AssemblyState,
): Box3D {
  if (state === "closed") {
    const dir = hinge === "left" ? 1 : -1;
    return {
      id,
      role: "door",
      pos: [hingeX + dir * width / 2, cy, -t / 2],
      size: [width, height, t],
      color: ROLE_COLORS.door,
      rotation: [0, 0, 0],
      meta: { side: hinge },
    };
  }

  const angle = Math.PI * 0.46;
  const dir = hinge === "left" ? 1 : -1;
  return {
    id,
    role: "door",
    pos: [
      hingeX + dir * Math.cos(angle) * width / 2,
      cy,
      -t / 2 - Math.sin(angle) * width / 2,
    ],
    size: [width, height, t],
    color: ROLE_COLORS.door,
    rotation: [0, dir * angle, 0],
    meta: { side: hinge },
  };
}

function addSubgridContent(boxes: Box3D[], cell: StudioCell, ctx: CellCtx): void {
  const { subgrid } = cell;
  if (!subgrid) return;
  const { cols, rows, cells: subCells } = subgrid;
  const { cx, innerW, bottom, top, D, t, ci, idx } = ctx;

  const subW = innerW / cols;
  const subH = (top - bottom) / rows;
  const metaCell = typeof idx === "number" ? idx : 0;

  const isSubActive = (r: number, c: number): boolean => {
    const sc = subCells.find((s) => s.row === r && s.col === c);
    return sc ? sc.active !== false : true;
  };

  // Vertical dividers between subcell columns
  for (let c = 0; c < cols - 1; c++) {
    for (let r = 0; r < rows; r++) {
      if (!isSubActive(r, c) && !isSubActive(r, c + 1)) continue;
      const x = cx - innerW / 2 + (c + 1) * subW;
      const rBottom = bottom + r * subH;
      // From the block's floor (or the shelf under this row) to its top (or the
      // shelf over it): half a board is left only where a row shelf sits.
      const y0 = rBottom + (r > 0 ? t / 2 : 0);
      const y1 = rBottom + subH - (r < rows - 1 ? t / 2 : 0);
      boxes.push({
        id: `sg-vdiv-${ci}-${idx}-c${c}-r${r}`,
        role: "divider-panel",
        pos: [x, (y0 + y1) / 2, (t / 2 + D - (ctx.backT ?? t)) / 2],
        size: [t, Math.max(0.01, y1 - y0), Math.max(0.01, D - (ctx.backT ?? t) - t / 2)],
        color: ROLE_COLORS["divider-panel"],
        meta: { column: ci, cell: metaCell },
      });
    }
  }

  // Horizontal dividers between subcell rows
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols; c++) {
      if (!isSubActive(r, c) && !isSubActive(r + 1, c)) continue;
      // The board runs from side to side of its part: up to the block's own
      // side at the edge, up to the face of the divider between two parts.
      const x0 = cx - innerW / 2 + c * subW + (c > 0 ? t / 2 : 0);
      const x1 = cx - innerW / 2 + (c + 1) * subW - (c < cols - 1 ? t / 2 : 0);
      const y = bottom + (r + 1) * subH;
      boxes.push({
        id: `sg-hdiv-${ci}-${idx}-r${r}-c${c}`,
        role: "shelf",
        pos: [(x0 + x1) / 2, y, (t / 2 + D - (ctx.backT ?? t)) / 2],
        size: [Math.max(0.01, x1 - x0), t, Math.max(0.01, D - (ctx.backT ?? t) - t / 2)],
        color: ROLE_COLORS["shelf"],
        meta: { column: ci, cell: metaCell },
      });
    }
  }

  // Drawers in a split block: every filled part gets its own stack, so two
  // drawers sit side by side under a desk top with a divider between them.
  if (cellInterior(cell) === "drawer") {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!isSubActive(r, c)) continue;
        const x0 = cx - innerW / 2 + c * subW + (c > 0 ? t / 2 : 0);
        const x1 = cx - innerW / 2 + (c + 1) * subW - (c < cols - 1 ? t / 2 : 0);
        const y0 = bottom + r * subH + (r > 0 ? t / 2 : 0);
        const y1 = bottom + (r + 1) * subH - (r < rows - 1 ? t / 2 : 0);
        const first = boxes.length;
        addCellContent(
          boxes,
          { ...cell, subgrid: undefined, front: "none" },
          { ...ctx, cx: (x0 + x1) / 2, innerW: Math.max(0.02, x1 - x0), bottom: y0, top: y1, skipFront: true },
        );
        for (let i = first; i < boxes.length; i += 1) {
          boxes[i] = { ...boxes[i], id: `${boxes[i].id}-p${r}-${c}` };
        }
      }
    }
  }

  // Every part filled: the block's own single back covers them all.
  if (!hasEmptiedPart(cell)) return;

  // Back panels for each active subcell
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!isSubActive(r, c)) continue;
      const cLeft = cx - innerW / 2 + c * subW;
      const cCx = cLeft + subW / 2;
      const rBottom = bottom + r * subH;
      const rCy = rBottom + subH / 2;
      boxes.push({
        id: `sg-back-${ci}-${idx}-r${r}-c${c}`,
        role: "back",
        pos: [cCx, rCy, D - (ctx.P?.back ?? t) / 2],
        size: [Math.max(0.01, subW - t), Math.max(0.01, subH - t), ctx.P?.back ?? t],
        color: ROLE_COLORS.back,
        meta: { column: ci, cell: metaCell },
      });
    }
  }
}

/**
 * A block with its own set of doors: leaves as wide as asked, a division
 * under every place two leaves meet, and what is inside built once per bay.
 * Returns false, and builds nothing, when the block has no set or stands
 * partly behind the next side of a corner (its front then fits what is in view).
 */
function addLeafSet(boxes: Box3D[], cell: StudioCell, front: WideFront | undefined, ctx: CellCtx): boolean {
  if (!front || frontInView(ctx.cx, ctx.innerW, ctx.frontLimit) !== undefined) return false;
  const { cx, innerW, bottom, top, D, t, ci, idx, state } = ctx;
  const gap = 0.003;
  const ch = Math.max(0.02, top - bottom);
  const cyc = (bottom + top) / 2;
  const widths = wideLeafWidths({ front, widthCm: innerW * 100 });
  const edges = [cx - innerW / 2];
  for (const w of widths) edges.push(edges[edges.length - 1] + w / 100);
  const from = boxes.length;

  for (let k = 1; k < widths.length; k++) {
    boxes.push({
      id: `divider-${ci}-${idx}-l${k}`,
      role: "divider-panel",
      pos: [edges[k], cyc, (D - t) / 2],
      size: [t, ch, D - t],
      color: ROLE_COLORS["divider-panel"],
    });
  }
  widths.forEach((_, k) => {
    const xl = edges[k] + (k > 0 ? t / 2 : 0);
    const xr = edges[k + 1] - (k < widths.length - 1 ? t / 2 : 0);
    addCellContent(boxes, cell, {
      cx: (xl + xr) / 2, innerW: Math.max(0.02, xr - xl), bottom, top, D, t, ci,
      idx: 200000 + idx * 10 + k, state, skipFront: true, backT: ctx.backT, P: ctx.P,
    });
  });
  const frontThickness = frontT(cell, t, ctx.P);
  widths.forEach((_, k) => {
    // The last of several leaves hangs from the far side; the others from their left.
    const hinge = k > 0 && k === widths.length - 1 ? "right" : "left";
    boxes.push(
      doorBox(
        `door-${ci}-${idx}-l${k}`,
        hinge === "left" ? edges[k] : edges[k + 1],
        edges[k + 1] - edges[k] - gap, cyc, ch - gap, frontThickness, hinge, state,
      ),
    );
  });
  for (let i = from; i < boxes.length; i++) {
    boxes[i] = { ...boxes[i], meta: { ...(boxes[i].meta ?? {}), column: ci, cell: idx } };
  }
  return true;
}

interface BlockCtx {
  faces: Required<CellFaces>;
  xL: number; // slot limits (meters)
  xR: number;
  y0: number; // nominal floor and ceiling of the cell
  y1: number;
  D: number;  // depth of the piece; the block sits flush with its back
  t: number;
  ci: number;
  idx: number;
  state: AssemblyState;
  frontLimit?: number;
  /** The block's own set of doors (a WideFront over this block alone). */
  leafSet?: WideFront;
  P?: PartT;
}

/**
 * Build one independent block: a complete box (two sides, bottom, top, back)
 * at the block's own width and depth, with its fill and front inside.
 * Returns the block's interior bounds.
 */
function addIndependentBlock(
  boxes: Box3D[],
  cell: StudioCell,
  ctx: BlockCtx,
): { bottom: number; top: number; cx: number; innerW: number } {
  const { faces, xL, xR, y0, y1, D, t, ci, idx, state, frontLimit } = ctx;
  const slotW = Math.max(0.05, xR - xL);
  const minW = Math.min(slotW, 2 * t + 0.02);
  const w = cell.width != null ? Math.min(slotW, Math.max(minW, cm(cell.width))) : slotW;
  const d = cell.depth != null ? Math.max(0.05, cm(cell.depth)) : D;
  const x0 =
    cell.align === "right" ? xR - w : cell.align === "center" ? xL + (slotW - w) / 2 : xL;
  const h = Math.max(2 * t + 0.02, y1 - y0);
  const cx = x0 + w / 2;
  const cy = y0 + h / 2;
  const innerW = Math.max(0.02, w - 2 * t);
  const bottom = y0 + t;
  const top = y0 + h - t;
  const zc = D - d / 2; // back-flush

  const sideAt = (x: number, tag: "l" | "r", side: "left" | "right") =>
    boxes.push({
      id: `side-blk-${ci}-${idx}-${tag}`,
      role: "side",
      pos: [x, cy, zc],
      size: [t, h, d],
      color: ROLE_COLORS.side,
      meta: { column: ci, cell: idx, side },
    });
  if (faces.left) sideAt(x0 + t / 2, "l", "left");
  if (faces.right) sideAt(x0 + w - t / 2, "r", "right");

  const deckAt = (y: number, j: number) =>
    boxes.push({
      id: `deck-blk-${ci}-${idx}-${j}`,
      role: "deck",
      pos: [cx, y, zc],
      size: [innerW, t, d],
      color: ROLE_COLORS.deck,
      meta: { column: ci, cell: idx, deckIndex: j, deckCount: 1 },
    });
  if (faces.bottom) deckAt(y0 + t / 2, 0);
  if (faces.top) deckAt(y0 + h - t / 2, 1);

  // A split block with an emptied part makes its own per-part backs, as in a shared cell.
  const bt = ctx.P?.back ?? t;
  if (!hasEmptiedPart(cell) && faces.back) {
    boxes.push({
      id: `back-${ci}-${idx}`,
      role: "back",
      pos: [cx, cy, D - bt / 2],
      size: [innerW, Math.max(0.02, top - bottom), bt],
      color: ROLE_COLORS.back,
      meta: { column: ci, cell: idx },
    });
  }

  // Fill and front are laid out for a box of depth `d`, then pushed back so the
  // block's rear face lines up with the rest of the piece.
  const first = boxes.length;
  const backT = faces.back || hasEmptiedPart(cell) ? bt : 0;
  const cellCtx: CellCtx = { cx, innerW, bottom, top, D: d, t, ci, idx, state, frontLimit, backT, P: ctx.P };
  if (cell.subgrid) {
    addSubgridContent(boxes, cell, cellCtx);
    addSplitFrontInView(boxes, cell, {
      cx, innerW, cyc: (bottom + top) / 2, ch: Math.max(0.02, top - bottom), top, t: frontT(cell, t, ctx.P), ci, idx, gap: 0.003, state, inset: cell.frontSpec?.inset,
    }, frontLimit);
  } else if (!addLeafSet(boxes, cell, ctx.leafSet, cellCtx)) {
    addCellContent(boxes, cell, cellCtx);
  }
  const dz = D - d;
  if (dz !== 0) {
    for (let i = first; i < boxes.length; i++) {
      const [px, py, pz] = boxes[i].pos;
      boxes[i] = { ...boxes[i], pos: [px, py, pz + dz] };
    }
  }

  return { bottom, top, cx, innerW };
}

const BOARD_NAMES: Record<BoxRole, string> = {
  side: "Costado",
  deck: "Tapa horizontal",
  back: "Fondo",
  door: "Puerta",
  shelf: "Repisa",
  "drawer-front": "Frente de cajón",
  "drawer-side": "Lateral de cajón",
  "drawer-back": "Trasera de cajón",
  "drawer-bottom": "Fondo de cajón",
  "drawer-inner-front": "Contrafrente de cajón",
  "hanging-rail": "Barra de colgar",
  "hanging-bar": "Colgador",
  "divider-panel": "División",
  "fixed-panel": "Panel fijo",
  "door-stop": "Batiente",
  top: "Tapa corrida",
};

/** "Repisa 56.4 × 43 cm": a board's name with its two cut dimensions. */
export function boardLabel(box: Box3D): string {
  const [a, b] = [...box.size].sort((x, y) => y - x);
  const fmt = (v: number) => String(Math.round(v * 1000) / 10);
  return `${BOARD_NAMES[box.role]} ${fmt(a)} × ${fmt(b)} cm`;
}

/**
 * Widest an independent block can be in its place, in centimeters: from the
 * outer face of the piece, or from the neighbor's side board, on each side.
 */
export function blockSlotWidth(doc: StudioDocument, cellId: string): number | null {
  const col = doc.columns.find((c) => c.cells.some((x) => x.id === cellId));
  if (!col || col.noCarcass) return null;
  const probe: StudioDocument = {
    ...doc,
    columns: doc.columns.map((c) =>
      c.id !== col.id
        ? c
        : {
            ...c,
            cells: c.cells.map((x) =>
              x.id === cellId
                ? { ...x, active: undefined, width: undefined, depth: x.depth ?? doc.globals.depth }
                : x,
            ),
          },
    ),
  };
  const sides = buildAssembly(probe).filter(
    (b) => b.role === "side" && b.key?.startsWith(`${col.id}/${cellId}/`),
  );
  if (sides.length === 0) return null;
  const lo = Math.min(...sides.map((b) => b.pos[0] - b.size[0] / 2));
  const hi = Math.max(...sides.map((b) => b.pos[0] + b.size[0] / 2));
  return Math.round((hi - lo) * 1000) / 10;
}

/**
 * Width in centimeters of each door of a block that has its own set of doors,
 * left to right, measured on the piece as built. Null when the block has none.
 */
export function blockLeafWidths(doc: StudioDocument, cellId: string): number[] | null {
  const col = doc.columns.find((c) => c.cells.some((x) => x.id === cellId));
  if (!col) return null;
  const leaves = buildAssembly(doc, "closed")
    .filter((b) => b.role === "door" && b.key?.startsWith(`${col.id}/${cellId}/door/`) && /-l\d+(@|$)/.test(b.id))
    .sort((a, b) => a.pos[0] - b.pos[0]);
  if (leaves.length === 0) return null;
  return leaves.map((b) => Math.round((b.size[0] + 0.003) * 1000) / 10);
}

export interface CellBoard {
  box: Box3D;
  key: string;
  /** True for a carcass board the block shares with its neighbors. */
  shared: boolean;
}

/**
 * The boards that make up one block: everything generated for the cell, plus
 * the shared sides and decks that touch it. Removed boards are included.
 */
export function boardsOfCell(doc: StudioDocument, cellId: string): CellBoard[] {
  const ci = doc.columns.findIndex((c) => c.cells.some((x) => x.id === cellId));
  if (ci < 0) return [];
  const col = doc.columns[ci];
  const cell = col.cells.find((x) => x.id === cellId)!;
  const prefix = `${col.id}/${cell.id}/`;
  const boxes = buildAssembly(doc).filter((b) => b.key != null);
  const own: CellBoard[] = boxes
    .filter((b) => b.key!.startsWith(prefix))
    .map((box) => ({ box, key: box.key!, shared: false }));
  if (!isCellActive(cell) || (!col.noCarcass && isIndependentCell(cell))) return own;

  // Nominal slot of the cell: column boundaries (plus half a board) by cell height.
  const t = mm(doc.globals.thickness);
  let x0 = 0;
  for (let i = 0; i < ci; i++) x0 += Math.max(0.05, cm(doc.columns[i].width));
  const x1 = x0 + Math.max(0.05, cm(col.width));
  let y0 = 0;
  for (const c of col.cells) {
    if (c.id === cellId) break;
    y0 += cellH(c);
  }
  const y1 = y0 + cellH(cell);
  const overlaps = (b: Box3D, axis: 0 | 1, lo: number, hi: number) =>
    Math.min(b.pos[axis] + b.size[axis] / 2, hi) - Math.max(b.pos[axis] - b.size[axis] / 2, lo) > 1e-6;
  const shared: CellBoard[] = boxes
    .filter(
      (b) =>
        (b.role === "side" || b.role === "deck" || b.role === "back") &&
        !b.key!.startsWith(prefix) &&
        // Boards owned by another block are that block's to remove.
        (b.key!.startsWith("side/") || b.key!.startsWith("deck/") || b.key!.startsWith("back/")) &&
        overlaps(b, 0, x0 - t / 2, x1 + t / 2) &&
        overlaps(b, 1, y0, y1),
    )
    .map((box) => ({ box, key: box.key!, shared: true }));
  return [...shared, ...own];
}

/** Keys of the boards the user removed one by one. */
export function removedBoardKeys(doc: StudioDocument): Set<string> {
  return new Set(doc.globals.removedBoards ?? []);
}

/** Drop the boards the user removed. Boards without a key are always kept. */
export function withoutRemovedBoards(doc: StudioDocument, boxes: Box3D[]): Box3D[] {
  const removed = removedBoardKeys(doc);
  if (removed.size === 0) return boxes;
  // A board split to fit the sheet ("key#1", "key#2") goes with its whole board.
  return boxes.filter((b) => b.key == null || (!removed.has(b.key) && !removed.has(b.key.split("#")[0])));
}

/** Sheet of the project's cut setup (m), long side first; 244 × 215 cm unless set. */
function sheetOf(doc: StudioDocument): [number, number] {
  // What can be cut: the project's sheet less the trim on every edge.
  const trim = 2 * Math.max(0, doc.cutSetup?.trimCm ?? 0);
  const L = cm((doc.cutSetup?.sheetL ?? 244) - trim);
  const W = cm((doc.cutSetup?.sheetW ?? 215) - trim);
  return [Math.max(L, W), Math.min(L, W)];
}

/**
 * No board is bigger than the sheet it is cut from. A board that does not fit
 * (a countertop or kick board along a long run, a tall cladding) is cut into
 * the fewest pieces that fit, along its length. Along x the joints go over a
 * side or division where there is one, so every piece rests on a board.
 */
function splitToSheet(doc: StudioDocument, boxes: Box3D[]): Box3D[] {
  const [SL, SW] = sheetOf(doc);
  const EPS = 1e-6;
  const fits = (a: number, b: number) => (a <= SL + EPS && b <= SW + EPS) || (a <= SW + EPS && b <= SL + EPS);
  const lo = (b: Box3D, ax: number) => b.pos[ax] - b.size[ax] / 2;
  const hi = (b: Box3D, ax: number) => b.pos[ax] + b.size[ax] / 2;
  const supports = boxes.filter((b) => (b.role === "side" || b.role === "divider-panel") && (!b.rotation || b.rotation.every((r) => r === 0)));
  return boxes.flatMap((box): Box3D[] => {
    if (box.role === "hanging-bar" || (box.rotation && box.rotation.some((r) => r !== 0))) return [box];
    const axes = [0, 1, 2].sort((a, b) => box.size[b] - box.size[a]);
    const [long, wide] = axes;
    if (fits(box.size[long], box.size[wide])) return [box];
    // Longest piece allowed along the board's length, given its width.
    const limit = box.size[wide] <= SW + EPS ? SL : box.size[wide] <= SL + EPS ? SW : 0;
    if (limit <= 0) return [box];
    const start = lo(box, long);
    const end = hi(box, long);
    // Joints over a side or division under or over the board, in the same run.
    const seams =
      long === 0
        ? supports
            .filter(
              (s) =>
                (s.meta?.run ?? 0) === (box.meta?.run ?? 0) &&
                s.pos[0] > start + 0.1 && s.pos[0] < end - 0.1 &&
                lo(s, 1) <= hi(box, 1) + 0.02 && hi(s, 1) >= lo(box, 1) - 0.02,
            )
            .map((s) => s.pos[0])
            .sort((a, b) => a - b)
        : [];
    const cuts: number[] = [start];
    let at = start;
    while (end - at > limit + EPS) {
      const over = seams.filter((x) => x > at + 0.1 && x - at <= limit + EPS);
      const left = end - at;
      at = over.length > 0 ? over[over.length - 1] : at + left / Math.ceil(left / limit);
      cuts.push(at);
    }
    cuts.push(end);
    return cuts.slice(1).map((b, n): Box3D => {
      const a = cuts[n];
      const pos = [...box.pos] as [number, number, number];
      const size = [...box.size] as [number, number, number];
      pos[long] = (a + b) / 2;
      size[long] = b - a;
      const last = n === cuts.length - 2;
      return {
        ...box,
        ...(n > 0 ? { id: `${box.id}#${n}`, key: box.key ? `${box.key}#${n}` : undefined } : {}),
        pos,
        size,
        // Along x the pieces meet end to end: those ends are joints.
        ...(long === 0
          ? { meta: { ...box.meta, jointStart: box.meta?.jointStart || n > 0, jointEnd: box.meta?.jointEnd || !last } }
          : {}),
      };
    });
  });
}

/**
 * Every board the document generates, including the ones listed in
 * `globals.removedBoards` (the editor needs them to offer "restore").
 * Use withoutRemovedBoards() for what actually gets built and cut.
 */
/** Unfolded x offset of every run, in meters. */
function runOffsets(doc: StudioDocument, runs: StudioColumn[][]): number[] {
  const t = mm(doc.globals.thickness);
  const offsets: number[] = [];
  let offset = 0;
  for (const columns of runs) {
    offsets.push(offset);
    offset += columns.reduce((acc, col) => acc + Math.max(0.05, cm(col.width)), 0) + t;
  }
  return offsets;
}

/**
 * All boards of the piece, UNFOLDED: runs after a corner are laid side by
 * side along x, each one a complete carcass. This is what the cut list reads.
 * Use planAssembly() to place the runs around their corners for the 3D view.
 */
export function buildAssembly(doc: StudioDocument, state: AssemblyState = "closed"): Box3D[] {
  return splitToSheet(doc, assembleWhole(doc, state));
}

/** The project's sheet in cm, long side first. */
export function sheetSizeCm(doc: StudioDocument): [number, number] {
  const [L, W] = sheetOf(doc);
  return [Math.round(L * 1000) / 10, Math.round(W * 1000) / 10];
}

/**
 * Longest side (cm) of a board two joined columns share (a merged deck, a
 * shared back) that does not fit the sheet in one piece; null when they all fit.
 */
export function joinOversizeCm(doc: StudioDocument, leftIndex: number, rightIndex: number): number | null {
  const [SL, SW] = sheetOf(doc);
  let worst: number | null = null;
  for (const b of assembleWhole(doc)) {
    const shared = b.meta?.merged || b.id.includes("back-grouped-");
    if (!shared || b.meta?.column !== leftIndex || b.meta?.columnRight !== rightIndex) continue;
    const [a, c] = [...b.size].sort((x, y) => y - x);
    const fits = (a <= SL + 1e-6 && c <= SW + 1e-6) || (a <= SW + 1e-6 && c <= SL + 1e-6);
    if (!fits) worst = Math.max(worst ?? 0, Math.round(a * 1000) / 10);
  }
  return worst;
}

/** Key of the board two boards are joined into. */
export function joinedBoardKey(a: string, b: string): string {
  return `join:${a}+${b}`;
}

/** Board kinds that may be joined with each other. */
const JOIN_KIND: Partial<Record<BoxRole, string>> = {
  deck: "flat",
  shelf: "flat",
  back: "back",
  side: "upright",
  "divider-panel": "upright",
  top: "top",
  "fixed-panel": "panel",
};

export type BoardJoin =
  /** grows: the narrower board widens to the joined width (cm, from → to). */
  | { ok: true; box: Box3D; sizeCm: [number, number]; grows?: { fromCm: number; toCm: number } }
  | { ok: false; reason: string };

/**
 * Can these two boards be one? They must be the same kind and thickness, lie
 * in the same plane, follow each other end to end (touching, or with up to two
 * boards between them: two boxes side by side) and overlap along the other
 * side; and the board they make must fit the sheet. They need not be as wide:
 * the joined board takes the wider one's width.
 */
function joinTwo(doc: StudioDocument, boxes: Box3D[], a: string, b: string): BoardJoin {
  const A = boxes.find((x) => x.key === a);
  const B = boxes.find((x) => x.key === b);
  if (!A || !B) return { ok: false, reason: "Una de las tablas ya no existe." };
  if (A === B) return { ok: false, reason: "Es la misma tabla." };
  const kind = JOIN_KIND[A.role];
  if (!kind || kind !== JOIN_KIND[B.role]) return { ok: false, reason: "Solo se unen tablas del mismo tipo." };
  if ((A.meta?.run ?? 0) !== (B.meta?.run ?? 0)) return { ok: false, reason: "Están en lados distintos de una esquina." };
  const lo = (x: Box3D, k: number) => x.pos[k] - x.size[k] / 2;
  const hi = (x: Box3D, k: number) => x.pos[k] + x.size[k] / 2;
  const thin = [0, 1, 2].sort((p, q) => A.size[p] - A.size[q])[0];
  const E = 0.0006;
  if ([0, 1, 2].sort((p, q) => B.size[p] - B.size[q])[0] !== thin || Math.abs(A.size[thin] - B.size[thin]) > E) {
    return { ok: false, reason: "Tienen distinto grosor u orientación." };
  }
  if (Math.abs(A.pos[thin] - B.pos[thin]) > E) return { ok: false, reason: "No están en el mismo plano." };
  const t = mm(doc.globals.thickness);
  const [p, q] = [0, 1, 2].filter((k) => k !== thin);
  const gapOf = (k: number) => Math.max(lo(B, k) - hi(A, k), lo(A, k) - hi(B, k));
  const overlapOf = (k: number) => Math.min(hi(A, k), hi(B, k)) - Math.max(lo(A, k), lo(B, k));
  const meets = (along: number, other: number) =>
    gapOf(along) >= -E && gapOf(along) <= 2 * t + 0.0015 && overlapOf(other) > E;
  const along = meets(p, q) ? p : meets(q, p) ? q : null;
  if (along == null) {
    const gap = Math.max(gapOf(p), gapOf(q));
    if (overlapOf(p) <= E && overlapOf(q) <= E) return { ok: false, reason: "No están alineadas: una no sigue a la otra." };
    return {
      ok: false,
      reason: `Hay ${Math.round(gap * 1000) / 10} cm entre ellas: se unen pegadas o con hasta dos tablas en medio.`,
    };
  }
  const across = along === p ? q : p;
  const min = [0, 1, 2].map((k) => Math.min(lo(A, k), lo(B, k)));
  const max = [0, 1, 2].map((k) => Math.max(hi(A, k), hi(B, k)));
  const size = [0, 1, 2].map((k) => max[k] - min[k]) as [number, number, number];
  const [SL, SW] = sheetOf(doc);
  const [l, w] = [...size].sort((x, y) => y - x);
  const r1 = (v: number) => Math.round(v * 1000) / 10;
  const narrow = Math.min(A.size[across], B.size[across]);
  const grows = size[across] - narrow > 0.0011 ? { fromCm: r1(narrow), toCm: r1(size[across]) } : undefined;
  if (!((l <= SL + 1e-6 && w <= SW + 1e-6) || (l <= SW + 1e-6 && w <= SL + 1e-6))) {
    return { ok: false, reason: `Unidas medirían ${r1(l)} × ${r1(w)} cm y no caben en la plancha de ${r1(SL)} × ${r1(SW)}.` };
  }
  const box: Box3D = {
    ...A,
    id: `join-${A.id}+${B.id}`,
    key: joinedBoardKey(a, b),
    pos: [0, 1, 2].map((k) => (min[k] + max[k]) / 2) as [number, number, number],
    size,
    meta: { ...A.meta, merged: undefined },
  };
  return { ok: true, box, sizeCm: [r1(l), r1(w)], ...(grows ? { grows } : {}) };
}

/**
 * A board that crosses a joined board gives way to it: cut in two around it
 * when the joined board runs through it, else stopped at its face.
 */
function cutAround(other: Box3D, joined: Box3D): Box3D[] {
  if (other.role === "hanging-bar" || (other.rotation && other.rotation.some((r) => r !== 0))) return [other];
  const lo = (x: Box3D, k: number) => x.pos[k] - x.size[k] / 2;
  const hi = (x: Box3D, k: number) => x.pos[k] + x.size[k] / 2;
  const E = 0.0005;
  const overlap = [0, 1, 2].map((k) => Math.min(hi(other, k), hi(joined, k)) - Math.max(lo(other, k), lo(joined, k)));
  if (overlap.some((v) => v <= E)) return [other];
  const covers = [0, 1, 2].map((k) => lo(joined, k) <= lo(other, k) + E && hi(joined, k) >= hi(other, k) - E);
  const along = (k: number, ranges: [number, number][]): Box3D[] =>
    ranges
      .filter(([a, b]) => b - a >= 0.005)
      .map(([a, b], n) => {
        const pos = [...other.pos] as [number, number, number];
        const size = [...other.size] as [number, number, number];
        pos[k] = (a + b) / 2;
        size[k] = b - a;
        return { ...other, ...(n > 0 ? { id: `${other.id}~j${n}`, key: other.key ? `${other.key}~j${n}` : undefined } : {}), pos, size };
      });
  // Runs right through it: two pieces, one each side.
  const through = [0, 1, 2].find((k) => !covers[k] && [0, 1, 2].filter((j) => j !== k).every((j) => covers[j]));
  if (through != null) return along(through, [[lo(other, through), lo(joined, through)], [hi(joined, through), hi(other, through)]]);
  // Else it stops at the joined board's face, on the side where they meet least.
  const k = [0, 1, 2].filter((j) => !covers[j]).sort((x, y) => overlap[x] - overlap[y])[0];
  if (k == null) return [];
  return joined.pos[k] > other.pos[k]
    ? along(k, [[lo(other, k), lo(joined, k)]])
    : along(k, [[hi(joined, k), hi(other, k)]]);
}

function applyBoardJoins(doc: StudioDocument, input: Box3D[]): Box3D[] {
  let boxes = input;
  for (const [a, b] of doc.globals.joinedBoards ?? []) {
    const join = joinTwo(doc, boxes, a, b);
    if (!join.ok) continue; // the design changed under it: the join waits
    boxes = boxes.filter((x) => x.key !== a && x.key !== b).flatMap((x) => cutAround(x, join.box));
    boxes.push(join.box);
  }
  return boxes;
}

/** Would these two boards join? With the board they make, or why not. */
export function previewBoardJoin(doc: StudioDocument, a: string, b: string): BoardJoin {
  return joinTwo(doc, assembleWhole(doc), a, b);
}

/** Every board as designed, before boards longer than the sheet are cut in pieces. */
function assembleWhole(
  doc: StudioDocument,
  state: AssemblyState = "closed",
): Box3D[] {
  return applyBoardJoins(doc, assembleRuns(doc, state));
}

function assembleRuns(doc: StudioDocument, state: AssemblyState): Box3D[] {
  const runs = columnRuns(doc);
  if (runs.length <= 1) return buildRun(doc, state);

  const offsets = runOffsets(doc, runs);
  // A top tied to a block keeps that height on every side of a corner.
  const tiedSpans = doc.spans?.map((s) =>
    s.kind === "top" && s.onCellId ? { ...s, at: spanLevelCm(doc, s) } : s,
  );
  const out: Box3D[] = [];
  let firstColumn = 0;
  runs.forEach((columns, r) => {
    // Every side is built at its own depth. After a corner, the top board
    // starts where the top of the side before ends.
    const depth = runDepthCm(doc, r, columns);
    const side = { ...doc, columns, globals: { ...doc.globals, depth }, spans: tiedSpans };
    const reach = r > 0 ? cornerReach(runs[r - 1], runDepthCm(doc, r - 1, runs[r - 1])) : undefined;
    const cover = r + 1 < runs.length ? cornerCover(runs[r + 1], runDepthCm(doc, r + 1, runs[r + 1])) : undefined;
    for (const b of buildRun(side, state, r > 0, reach, cover)) {
      const meta = { ...b.meta, run: r };
      // A top or kick board meets the next side's board at a corner.
      if (b.key?.startsWith("span/") && (b.role === "top" || b.key.includes("/kick"))) {
        if (r > 0) meta.jointStart = true;
        if (r < runs.length - 1) meta.jointEnd = true;
      }
      if (meta.column != null) meta.column += firstColumn;
      if (meta.columnRight != null) meta.columnRight += firstColumn;
      out.push({
        ...b,
        // Board ids and the keys of whole-piece boards repeat in every run.
        id: r === 0 ? b.id : `r${r}:${b.id}`,
        key: r > 0 && b.key?.startsWith("span/") ? `${b.key}@r${r}` : b.key,
        pos: [b.pos[0] + offsets[r], b.pos[1], b.pos[2]],
        meta,
      });
    }
    firstColumn += columns.length;
  });
  return out;
}

/**
 * How far a shallow block at the start of a side reaches into the corner, in
 * meters, for a height range. A side starts in front of the full depth of the
 * side before it. Where that side ends in a shallower block (an upper cabinet
 * over a deeper base), the space in front of that block is free, and a shallow
 * block of the next side runs on to it: the upper cabinets meet at the corner.
 */
function cornerReach(prev: StudioColumn[], prevDepthCm: number): (y0: number, y1: number, depth: number) => number {
  const end = prev[prev.length - 1];
  let y = 0;
  const blocks = (end?.cells ?? []).map((cell) => {
    const range = { y0: cm(y), y1: cm(y + cell.height), cell };
    y += cell.height;
    return range;
  });
  return (y0, y1, depth) => {
    // The reach stays in front of the end column alone: its neighbors may be deeper.
    if (!end || cm(end.width) < depth - 1e-4) return 0;
    const met = blocks.filter((b) => b.y0 < y1 - 1e-4 && b.y1 > y0 + 1e-4 && b.cell.active !== false);
    if (met.length === 0 || met.some((b) => b.cell.depth == null)) return 0;
    const deepest = Math.max(...met.map((b) => b.cell.depth as number));
    return Math.max(0, cm(prevDepthCm) - cm(deepest));
  };
}

/**
 * How deep the side after a corner stands in front of the end of this one, in
 * meters, for a height range: the depth of the blocks its first column has
 * there. Nothing there (free wall, a shorter column) covers nothing.
 */
function cornerCover(next: StudioColumn[], nextDepthCm: number): (y0: number, y1: number) => number {
  const start = next[0];
  let y = 0;
  const blocks = (start?.cells ?? []).map((cell) => {
    const range = { y0: cm(y), y1: cm(y + cell.height), cell };
    y += cell.height;
    return range;
  });
  return (y0, y1) => {
    const met = blocks.filter((b) => b.y0 < y1 - 1e-4 && b.y1 > y0 + 1e-4 && b.cell.active !== false);
    return met.length === 0 ? 0 : Math.max(...met.map((b) => cm(b.cell.depth ?? nextDepthCm)));
  };
}

/**
 * Place the runs of an unfolded assembly around their corners. Every corner is
 * an inside corner: the next run stands in front of the end of the previous
 * one, one board thickness clear of its fronts, and faces 90° from it. Two
 * corners make a U. Boards keep their size; the turn is carried in `yaw`.
 */
export function planAssembly(doc: StudioDocument, boxes: Box3D[]): Box3D[] {
  const plan = planLayout(doc);
  if (plan.runs.length <= 1) return boxes;
  return boxes.map((b) => {
    const r = b.meta?.run ?? 0;
    if (r === 0) return b;
    const [x, z] = quarterTurns(r, b.pos[0] - plan.offsets[r], b.pos[2]);
    return {
      ...b,
      pos: [plan.origins[r][0] + x, b.pos[1], plan.origins[r][1] + z],
      yaw: (r * Math.PI) / 2,
    };
  });
}

/** q quarter turns about the vertical axis: (x, z) -> (z, -x) per turn. */
const quarterTurns = (q: number, x: number, z: number): [number, number] =>
  q % 4 === 0 ? [x, z] : q % 4 === 1 ? [z, -x] : q % 4 === 2 ? [-x, -z] : [-z, x];

/** Where every side of the piece sits in plan view, in meters. */
function planLayout(doc: StudioDocument) {
  const runs = columnRuns(doc);
  const t = mm(doc.globals.thickness);
  const widths = runs.map((run) => run.reduce((acc, col) => acc + Math.max(0.05, cm(col.width)), 0));
  const depths = runs.map((run, r) => Math.max(0.05, cm(runDepthCm(doc, r, run))));
  const origins: [number, number][] = [[0, 0]];
  for (let r = 0; r + 1 < runs.length; r += 1) {
    // The back of the next side lines up with the end of this one.
    const [dx, dz] = quarterTurns(r, widths[r] + t / 2 - depths[r + 1], -1.5 * t);
    origins.push([origins[r][0] + dx, origins[r][1] + dz]);
  }
  return { runs, t, widths, depths, origins, offsets: runOffsets(doc, runs) };
}

export interface PlanFootprint {
  run: number;
  /** Outer rectangle seen from above, in meters. z grows toward the back. */
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** The edge the fronts are on. */
  front: [[number, number], [number, number]];
}

/** The outline of every side of the piece seen from above. */
export function planFootprints(doc: StudioDocument): PlanFootprint[] {
  const plan = planLayout(doc);
  return plan.runs.map((_, r) => {
    const at = (x: number, z: number): [number, number] => {
      const [px, pz] = quarterTurns(r, x, z);
      return [plan.origins[r][0] + px, plan.origins[r][1] + pz];
    };
    const xa = -plan.t / 2;
    const xb = plan.widths[r] + plan.t / 2;
    const front: [[number, number], [number, number]] = [at(xa, 0), at(xb, 0)];
    const back = [at(xa, plan.depths[r]), at(xb, plan.depths[r])];
    const pts = [...front, ...back];
    return {
      run: r,
      x0: Math.min(...pts.map((pt) => pt[0])),
      x1: Math.max(...pts.map((pt) => pt[0])),
      z0: Math.min(...pts.map((pt) => pt[1])),
      z1: Math.max(...pts.map((pt) => pt[1])),
      front,
    };
  });
}

function buildRun(
  doc: StudioDocument,
  state: AssemblyState = "closed",
  afterCorner = false,
  reachLeft?: (y0: number, y1: number, depth: number) => number,
  coverRight?: (y0: number, y1: number) => number,
): Box3D[] {
  const t = mm(doc.globals.thickness);
  const P = partThicknessOf(doc);
  const bt = P.back;
  const D = Math.max(0.05, cm(doc.globals.depth));
  const boxes: Box3D[] = [];

  // cumulative x boundaries (N columns -> N+1 boundaries)
  const xs: number[] = [0];
  for (const col of doc.columns) {
    xs.push(xs[xs.length - 1] + Math.max(0.05, cm(col.width)));
  }

  // Split every column into module segments
  const columnModules = doc.columns.map(splitColumnIntoModules);
  const maxModules = columnModules.length > 0
    ? Math.max(...columnModules.map((m) => m.length))
    : 0;

  const colIdToIdx = new Map(doc.columns.map((c, i) => [c.id, i]));

  // ── Independent blocks ────────────────────────────────────────────────────
  // A block with its own width or depth is a complete box inside its slot. For
  // every shared-board rule it counts as a void, so its neighbors close
  // themselves with their own boards.
  const independent = new Set<string>();
  // Nominal vertical extent of every cell, per column.
  const cellRanges: { cell: StudioCell; y0: number; y1: number }[][] = doc.columns.map((col) => {
    let y = 0;
    return col.cells.map((cell) => {
      if (!col.noCarcass && isIndependentCell(cell)) independent.add(cell.id);
      const y0 = y;
      y += cellH(cell);
      return { cell, y0, y1: y };
    });
  });
  const isShared = (c: StudioCell) => isCellActive(c) && !independent.has(c.id);
  // Faces per cell (column.noCarcass and voids already resolved to "all off").
  const facesById = new Map<string, Required<CellFaces>>();
  for (const col of doc.columns) for (const c of col.cells) facesById.set(c.id, cellFaces(col, c));
  // ── Doors across columns: the blocks under one set of doors are one
  //    compartment. No upright between them; its divisions follow the doors.
  //    One block with a set of its own keeps its box (see addLeafSet).
  const doorSets = wideFrontRows(doc);
  const wideRows = doorSets.filter((row) => row.cells.length > 1);
  const leafSets = new Map(doorSets.filter((row) => row.cells.length === 1).map((row) => [row.cells[0].id, row.front]));
  const wideCells = new Set<string>();
  /** Per boundary between columns: the heights where a wide row has no upright. */
  const wideJoints = new Map<number, { y0: number; y1: number }[]>();
  for (const row of wideRows) {
    row.cells.forEach((cell, i) => {
      wideCells.add(cell.id);
      const faces = { ...facesById.get(cell.id)! };
      if (i > 0) faces.left = false;
      if (i < row.cells.length - 1) faces.right = false;
      facesById.set(cell.id, faces);
      if (i === 0) return;
      const range = cellRanges[row.columns[i]].find((r) => r.cell.id === cell.id);
      if (!range) return;
      const list = wideJoints.get(row.columns[i]) ?? [];
      list.push({ y0: range.y0, y1: range.y1 });
      wideJoints.set(row.columns[i], list);
    });
  }
  const face = (c: StudioCell, f: keyof CellFaces) => facesById.get(c.id)?.[f] ?? true;
  const hasIndependent = (cells: (StudioCell | undefined)[]) =>
    cells.some((c) => c != null && independent.has(c.id));

  /**
   * How far an independent block in column `ci` may reach toward one side
   * (-1 = left, 1 = right) over the height [y0, y1].
   */
  const slotEdge = (ci: number, side: -1 | 1, y0: number, y1: number): number => {
    const b = side < 0 ? ci : ci + 1;
    const ni = ci + side;
    const neighbor = doc.columns[ni];
    let sharedSide = false;
    let touching = false;
    if (neighbor) {
      for (const r of cellRanges[ni]) {
        if (r.y1 <= y0 + 1e-6 || r.y0 >= y1 - 1e-6) continue;
        if (!isCellActive(r.cell)) continue;
        // The neighbor's side board is there only if its facing face is on.
        if (isShared(r.cell) && face(r.cell, side < 0 ? "right" : "left")) sharedSide = true;
        else touching = true;
      }
    }
    if (sharedSide) return xs[b] - side * (t / 2); // inner face of the neighbor's side board
    if (touching) return xs[b];                    // meet the neighbor on the boundary
    return xs[b] + side * (t / 2);                 // flush with the outer face of the piece
  };

  /**
   * Horizontal room of a shared cell. With both of its sides in place this is
   * the classic "between the two side boards". Where a side is switched off
   * the cell reaches as far as an independent block would.
   */
  // The side that follows a corner stands in front of the end of this one:
  // where it begins, for the blocks of the last column in a height range.
  const frontLimit = (ci: number, y0: number, y1: number): number | undefined => {
    if (!coverRight || ci !== doc.columns.length - 1) return undefined;
    const cover = coverRight(y0, y1);
    return cover > 0 ? xs[xs.length - 1] + t / 2 - cover : undefined;
  };

  const cellExtent = (ci: number, cell: StudioCell, y0: number, y1: number) => {
    const col = doc.columns[ci];
    const cx = (xs[ci] + xs[ci + 1]) / 2;
    const innerW = xs[ci + 1] - xs[ci] - t;
    if (col.noCarcass || (face(cell, "left") && face(cell, "right"))) return { cx, innerW };
    const xl = face(cell, "left") ? xs[ci] + t / 2 : slotEdge(ci, -1, y0, y1);
    const xr = face(cell, "right") ? xs[ci + 1] - t / 2 : slotEdge(ci, 1, y0, y1);
    return { cx: (xl + xr) / 2, innerW: Math.max(0.02, xr - xl) };
  };

  // ── Horizontal deck merges ────────────────────────────────────────────────
  // Keys format: "${leftColId}:${rightColId}/${mi}/${j}"
  /** j: the deck of the left column's module; jR: the right column's, when its blocks differ. */
  interface HMerge { ciL: number; ciR: number; mi: number; j: number; jR?: number }
  const hMerges: HMerge[] = [];
  for (const key of doc.globals.mergedDecks ?? []) {
    const m = key.match(/^([^:]+):([^/]+)\/(\d+)\/(\d+)$/);
    if (!m) continue;
    const ciL = colIdToIdx.get(m[1]);
    const ciR = colIdToIdx.get(m[2]);
    if (ciL == null || ciR == null || ciR !== ciL + 1) continue;
    const mi = Number(m[3]);
    const j = Number(m[4]);
    const modL = columnModules[ciL]?.[mi];
    const modR = columnModules[ciR]?.[mi];
    // A deck next to an independent block is never merged.
    if (hasIndependent([modL?.cells[j - 1], modL?.cells[j], modR?.cells[j - 1], modR?.cells[j]])) continue;
    hMerges.push({ ciL, ciR, mi, j });
  }
  // ── Column grouping: floor, ceiling and back span both columns as one body.
  //    The separator side panel between grouped columns is KEPT (structural).
  //    Key format: "${leftColId}:${rightColId}"
  //
  //    Per module: floor (j=0) and ceiling (j=k) decks are auto-spanned.
  //    Max module height constraint is preserved — each module gets its own panels.
  // Where each deck of a module sits (m): k + 1 centers. The outer ones sit t/2
  // inside the module. Next to a gap or an independent block a deck sits fully
  // inside the block it closes. Merged decks use the same places.
  const deckCentersOf = (mod: ModuleSegment): number[] => {
    const k = mod.cells.length;
    const centers: number[] = [mod.startY + t / 2];
    let cumH = 0;
    for (let j = 1; j <= k; j++) {
      cumH += cellH(mod.cells[j - 1]);
      if (j === k) {
        centers.push(mod.startY + mod.height - t / 2);
        continue;
      }
      const belowOwn = independent.has(mod.cells[j - 1].id);
      const aboveOwn = independent.has(mod.cells[j].id);
      const belowVoid = !isCellActive(mod.cells[j - 1]);
      const aboveVoid = !isCellActive(mod.cells[j]);
      const shift =
        aboveVoid && !belowVoid ? -t / 2
        : belowVoid && !aboveVoid ? t / 2
        : belowOwn && !aboveOwn ? t / 2
        : aboveOwn && !belowOwn ? -t / 2
        : 0;
      centers.push(mod.startY + cumH + shift);
    }
    return centers;
  };

  const groupedBackSkip = new Set<string>(); // `${ci}/${globalIdx}` — skip individual back
  /** j0/j1: the part between gaps it covers (cells j0..j1-1); missing = the whole module. */
  interface GroupedBack { ciL: number; ciR: number; mi: number; j0?: number; j1?: number }
  const groupedBacks: GroupedBack[] = [];
  const rightCeilings = new Set<string>();

  for (const key of doc.globals.openJoints ?? []) {
    const sep = key.indexOf(":");
    if (sep < 0) continue;
    const ciL = colIdToIdx.get(key.slice(0, sep));
    const ciR = colIdToIdx.get(key.slice(sep + 1));
    if (ciL == null || ciR == null || ciR !== ciL + 1) continue;

    const maxMi = Math.max(columnModules[ciL]?.length ?? 0, columnModules[ciR]?.length ?? 0);
    const overGaps = doc.globals.jointGaps?.[key] !== false;
    for (let mi = 0; mi < maxMi; mi++) {
      const modL = columnModules[ciL]?.[mi];
      const modR = columnModules[ciR]?.[mi];
      if (!modL && !modR) continue;
      // A module that holds an independent block keeps its own decks and backs.
      if (hasIndependent([...(modL?.cells ?? []), ...(modR?.cells ?? [])])) continue;

      // Joined part by part: each stretch between gaps is a body of its own,
      // and the gaps stay open. A part is joined when it starts and ends at
      // the same heights in both columns, whatever blocks it holds inside.
      const gapIn = [...(modL?.cells ?? []), ...(modR?.cells ?? [])].some((c) => !isCellActive(c));
      if (!overGaps && gapIn) {
        if (!modL || !modR) continue;
        const partsOf = (mod: ModuleSegment) => {
          const parts: { j0: number; j1: number; y0: number; y1: number }[] = [];
          let y = mod.startY;
          let open: { j0: number; y0: number } | null = null;
          mod.cells.forEach((c, j) => {
            if (isCellActive(c)) open ??= { j0: j, y0: y };
            else if (open) {
              parts.push({ ...open, j1: j, y1: y });
              open = null;
            }
            y += cellH(c);
          });
          if (open) parts.push({ ...(open as { j0: number; y0: number }), j1: mod.cells.length, y1: y });
          return parts;
        };
        const right = partsOf(modR);
        for (const a of partsOf(modL)) {
          const b = right.find((p) => Math.abs(p.y0 - a.y0) < 1e-6 && Math.abs(p.y1 - a.y1) < 1e-6);
          if (!b) continue;
          for (const [j, jR] of [[a.j0, b.j0], [a.j1, b.j1]]) {
            if (!hMerges.some((hm) => hm.ciL === ciL && hm.ciR === ciR && hm.mi === mi && hm.j === j)) {
              hMerges.push({ ciL, ciR, mi, j, jR });
            }
          }
          for (let li = a.j0; li < a.j1; li++) groupedBackSkip.add(`${ciL}/${modL.cellOffset + li}`);
          for (let li = b.j0; li < b.j1; li++) groupedBackSkip.add(`${ciR}/${modR.cellOffset + li}`);
          groupedBacks.push({ ciL, ciR, mi, j0: a.j0, j1: a.j1 });
        }
        continue;
      }

      // Auto-span floor deck (j=0)
      if (!hMerges.some((hm) => hm.ciL === ciL && hm.ciR === ciR && hm.mi === mi && hm.j === 0)) {
        hMerges.push({ ciL, ciR, mi, j: 0 });
      }
      // Auto-span ceiling deck (j=k per column)
      const kCeil = modL?.cells.length ?? modR?.cells.length ?? 0;
      if (kCeil > 0 && !hMerges.some((hm) => hm.ciL === ciL && hm.ciR === ciR && hm.mi === mi && hm.j === kCeil)) {
        hMerges.push({ ciL, ciR, mi, j: kCeil });
      }
      // The right column's own ceiling goes too, whatever its count of blocks:
      // the spanning ceiling replaces it.
      if (modR && modR.cells.length !== kCeil) rightCeilings.add(`${ciR}/${mi}/${modR.cells.length}`);

      // Mark per-cell back panels for both columns to be replaced by one spanning back
      for (const [ci, mod] of [[ciL, modL], [ciR, modR]] as const) {
        if (!mod) continue;
        for (let li = 0; li < mod.cells.length; li++) {
          groupedBackSkip.add(`${ci}/${mod.cellOffset + li}`);
        }
      }
      groupedBacks.push({ ciL, ciR, mi });
    }
  }

  // Decks that are replaced by a merged spanning panel are skipped in per-column rendering
  const skipDeck = new Set<string>(rightCeilings);
  for (const hm of hMerges) {
    skipDeck.add(`${hm.ciL}/${hm.mi}/${hm.j}`);
    skipDeck.add(`${hm.ciR}/${hm.mi}/${hm.jR ?? hm.j}`);
  }
  // The floor and the top of a wide row are one long board each.
  columnModules.forEach((modules, ci) =>
    modules.forEach((mod, mi) =>
      mod.cells.forEach((cell, j) => {
        if (!wideCells.has(cell.id)) return;
        skipDeck.add(`${ci}/${mi}/${j}`);
        skipDeck.add(`${ci}/${mi}/${j + 1}`);
      }),
    ),
  );

  // ── Spanning fronts: cells whose individual door is replaced by a joint panel ──
  // Key format: "${colId}/${bottomCellId}/${topCellId}"
  const spanSkipCells = new Set<string>();
  for (const key of doc.globals.spanningFronts ?? []) {
    const parts = key.split("/");
    if (parts.length === 3 && !independent.has(parts[1]) && !independent.has(parts[2])) {
      spanSkipCells.add(parts[1]); // bottomCellId
      spanSkipCells.add(parts[2]); // topCellId
    }
  }

  // Doors across columns replace the door of every block they cover.
  for (const id of wideCells) spanSkipCells.add(id);
  // Deck levels around each block of a wide row (filled in the main loop).
  const wideLevels = new Map<string, { below: number; above: number; hasBelow: boolean; hasAbove: boolean; mi: number }>();

  // Maps cell.id → its computed 3D bounds (filled during the main loop below)
  const cellBoundsMap = new Map<string, { bottom: number; top: number; cx: number; innerW: number; ci: number }>();

  // Vertical sides: cell-aware segments.
  // For each boundary between columns, collect Y events from both sides,
  // then emit one panel per contiguous run of active cells.
  for (let b = 0; b < xs.length; b++) {
    const leftCol = b > 0 ? doc.columns[b - 1] : undefined;
    const rightCol = b < doc.columns.length ? doc.columns[b] : undefined;
    const leftIsCarcass = leftCol && !leftCol.noCarcass;
    const rightIsCarcass = rightCol && !rightCol.noCarcass;
    if (!leftIsCarcass && !rightIsCarcass) continue;

    for (let mi = 0; mi < maxModules; mi++) {
      const leftMod = b > 0 ? columnModules[b - 1][mi] : undefined;
      const rightMod = b < doc.columns.length ? columnModules[b][mi] : undefined;
      if (!leftMod && !rightMod) continue;

      // Collect all Y boundaries from both columns' cells
      const ySet = new Set<number>();
      if (leftMod) {
        let y = leftMod.startY;
        ySet.add(y);
        for (const cell of leftMod.cells) { y += cellH(cell); ySet.add(y); }
      }
      if (rightMod) {
        let y = rightMod.startY;
        ySet.add(y);
        for (const cell of rightMod.cells) { y += cellH(cell); ySet.add(y); }
      }
      const ys = Array.from(ySet).sort((a, b) => a - b);

      // Emit merged side panel segments for contiguous active regions
      let segStart: number | null = null;
      let segCount = 0;
      const metaSide = b === 0 ? "left" : b === xs.length - 1 ? "right" : undefined;

      const emitSegment = (rawEnd: number, idx: number) => {
        // Under a wide row its long floor deck rests on this upright, and over
        // it the long top deck carries the next one: half a board each way.
        let segFrom = segStart!;
        let segEnd = rawEnd;
        for (const band of wideJoints.get(b) ?? []) {
          if (Math.abs(segEnd - band.y0) < 1e-6) segEnd -= t / 2;
          if (Math.abs(segFrom - band.y1) < 1e-6) segFrom += t / 2;
        }
        const segH = segEnd - segFrom;
        if (segH <= 0) { segStart = null; return; }
        boxes.push({
          id: `side-${b}-m${mi}-s${idx}`,
          key: `side/${leftCol?.id ?? ""}|${rightCol?.id ?? ""}/m${mi}/${segCount++}`,
          role: "side",
          pos: [xs[b], segFrom + segH / 2, D / 2],
          size: [t, segH, D],
          color: ROLE_COLORS.side,
          meta: { side: metaSide, module: mi },
        });
        segStart = null;
      };

      for (let i = 0; i < ys.length - 1; i++) {
        const yMid = (ys[i] + ys[i + 1]) / 2;
        const lCell = leftMod ? getCellAtY(leftMod, yMid) : null;
        const rCell = rightMod ? getCellAtY(rightMod, yMid) : null;
        const active =
          (lCell && isShared(lCell) && !!leftIsCarcass && face(lCell, "right")) ||
          (rCell && isShared(rCell) && !!rightIsCarcass && face(rCell, "left"));

        if (active) {
          if (segStart === null) segStart = ys[i];
        } else if (segStart !== null) {
          emitSegment(ys[i], i);
        }
      }
      if (segStart !== null) emitSegment(ys[ys.length - 1], ys.length);
    }
  }

  doc.columns.forEach((col, ci) => {
    const colCx = (xs[ci] + xs[ci + 1]) / 2;
    const colInnerW = xs[ci + 1] - xs[ci] - t;
    const modules = columnModules[ci];

    modules.forEach((mod, mi) => {
      const k = mod.cells.length;
      const startY = mod.startY;

      // Deck centers: k+1 horizontal panels per module.
      const deckCenters = deckCentersOf(mod);
      // Nominal cell boundaries: nominalY[j] is the floor of cell j.
      const nominalY: number[] = [startY];
      let cumH = 0;
      for (let j = 1; j <= k; j++) {
        cumH += cellH(mod.cells[j - 1]);
        nominalY.push(startY + cumH);
      }

      // Which decks to generate depends on adjacent cell active states
      const generateDeck = (j: number): boolean => {
        if (k === 0) return false;
        const below = mod.cells[j - 1];
        const above = mod.cells[j];
        const fromBelow = below != null && isShared(below) && face(below, "top");
        const fromAbove = above != null && isShared(above) && face(above, "bottom");
        return fromBelow || fromAbove;
      };

      // A deck is as wide as the cells it closes.
      const deckExtent = (j: number) => {
        let lo = Infinity;
        let hi = -Infinity;
        for (const jj of [j - 1, j]) {
          const c = mod.cells[jj];
          if (!c || !isShared(c)) continue;
          const e = cellExtent(ci, c, nominalY[jj], nominalY[jj + 1]);
          lo = Math.min(lo, e.cx - e.innerW / 2);
          hi = Math.max(hi, e.cx + e.innerW / 2);
        }
        const plain = Math.abs(lo - (colCx - colInnerW / 2)) < 1e-9 && Math.abs(hi - (colCx + colInnerW / 2)) < 1e-9;
        return plain || lo > hi ? { cx: colCx, innerW: colInnerW } : { cx: (lo + hi) / 2, innerW: hi - lo };
      };
      const deckPresent = (j: number) =>
        col.noCarcass || generateDeck(j) || skipDeck.has(`${ci}/${mi}/${j}`);

      if (!col.noCarcass) {
        deckCenters.forEach((dc, j) => {
          if (skipDeck.has(`${ci}/${mi}/${j}`)) return;
          if (!generateDeck(j)) return;
          const { cx, innerW } = deckExtent(j);
          boxes.push({
            id: `deck-${ci}-m${mi}-${j}`,
            key: `deck/${col.id}/${mod.cells[j - 1]?.id ?? "_"}~${mod.cells[j]?.id ?? "_"}`,
            role: "deck",
            pos: [cx, dc, D / 2],
            size: [innerW, t, D],
            color: ROLE_COLORS.deck,
            meta: { column: ci, deckIndex: j, deckCount: k, module: mi },
          });
        });
      }

      mod.cells.forEach((cell, localIdx) => {
        const globalIdx = mod.cellOffset + localIdx;
        // Where a deck is switched off, the cell reaches its nominal boundary.
        const bottom = deckPresent(localIdx) ? deckCenters[localIdx] + t / 2 : nominalY[localIdx];
        const top = deckPresent(localIdx + 1) ? deckCenters[localIdx + 1] - t / 2 : nominalY[localIdx + 1];
        const cyc = (bottom + top) / 2;
        const { cx, innerW } = cellExtent(ci, cell, nominalY[localIdx], nominalY[localIdx + 1]);

        // Skip all panels for inactive (void) cells
        if (!isCellActive(cell)) {
          cellBoundsMap.set(cell.id, { bottom, top, cx, innerW, ci });
          return;
        }

        if (wideCells.has(cell.id)) {
          // One compartment with its neighbors: decks, back, divisions, inside
          // and doors are built for the whole row after this loop.
          wideLevels.set(cell.id, {
            below: deckCenters[localIdx],
            above: deckCenters[localIdx + 1],
            hasBelow: generateDeck(localIdx),
            hasAbove: generateDeck(localIdx + 1),
            mi,
          });
          cellBoundsMap.set(cell.id, { bottom, top, cx, innerW, ci });
          return;
        }

        const before = boxes.length;
        // Every board made for this cell gets a key and its module index.
        const tagCellBoards = () => {
          const perRole = new Map<string, number>();
          for (let i = before; i < boxes.length; i++) {
            const n = perRole.get(boxes[i].role) ?? 0;
            perRole.set(boxes[i].role, n + 1);
            boxes[i] = {
              ...boxes[i],
              key: `${col.id}/${cell.id}/${boxes[i].role}/${n}`,
              meta: { ...(boxes[i].meta ?? {}), module: mi },
            };
          }
        };

        if (independent.has(cell.id)) {
          const y0 = nominalY[localIdx];
          const y1 = nominalY[localIdx + 1];
          const block = addIndependentBlock(boxes, cell, {
            faces: facesById.get(cell.id)!,
            // A shallow block at the start of a side runs on into the corner.
            xL: slotEdge(ci, -1, y0, y1) - (ci === 0 && cell.depth != null && reachLeft ? reachLeft(y0, y1, cm(cell.depth)) : 0),
            xR: slotEdge(ci, 1, y0, y1),
            y0, y1, D, t, ci, idx: globalIdx, state, frontLimit: frontLimit(ci, y0, y1),
            leafSet: leafSets.get(cell.id),
            P,
          });
          cellBoundsMap.set(cell.id, { ...block, ci });
          tagCellBoards();
          return;
        }

        const isGroupedBack = groupedBackSkip.has(`${ci}/${globalIdx}`);

        // Back panel: skip for noCarcass, grouped columns, or a split block with an
        // emptied part (it makes one back per filled part; grouped gets a spanning back)
        if (!col.noCarcass && !isGroupedBack && !hasEmptiedPart(cell) && face(cell, "back")) {
          boxes.push({
            id: `back-${ci}-${globalIdx}`,
            role: "back",
            pos: [cx, cyc, D - bt / 2],
            size: [innerW, Math.max(0.02, top - bottom), bt],
            color: ROLE_COLORS.back,
            meta: { column: ci, cell: globalIdx, module: mi },
          });
        }

        cellBoundsMap.set(cell.id, { bottom, top, cx, innerW, ci });
        // What stands inside stops at the face of the back board, when there is one.
        const backT = col.noCarcass || (!hasEmptiedPart(cell) && !face(cell, "back")) ? 0 : bt;

        if (cell.subgrid) {
          addSubgridContent(boxes, cell, { cx, innerW, bottom, top, D, t, ci, idx: globalIdx, state, backT, P });
          if (!spanSkipCells.has(cell.id)) {
            addSplitFrontInView(
              boxes, cell,
              { cx, innerW, cyc, ch: Math.max(0.02, top - bottom), top, t: frontT(cell, t, P), ci, idx: globalIdx, gap: 0.003, state, inset: cell.frontSpec?.inset },
              frontLimit(ci, nominalY[localIdx], nominalY[localIdx + 1]),
            );
          }
        } else {
          const content: CellCtx = {
            cx, innerW, bottom, top, D, t, ci, idx: globalIdx, state, backT, P,
            skipFront: spanSkipCells.has(cell.id),
            behindDoor: spanSkipCells.has(cell.id),
            frontLimit: frontLimit(ci, nominalY[localIdx], nominalY[localIdx + 1]),
          };
          if (!addLeafSet(boxes, cell, leafSets.get(cell.id), content)) addCellContent(boxes, cell, content);
        }
        tagCellBoards();
      });
    });
  });

  // ── Add spanning panels for each horizontal merge ─────────────────────────
  for (const { ciL, ciR, mi, j } of hMerges) {
    const modL = columnModules[ciL]?.[mi];
    if (!modL) continue;
    const k = modL.cells.length;
    // Where the left column's own deck would be: next to a gap, inside the block.
    const dcs = deckCentersOf(modL);
    if (j >= dcs.length) continue;
    // Span between inner faces of the two outer side panels:
    //   spanW = (xR - T/2) - (xL + T/2) = xR - xL - T
    //         = innerW_L + T_separator + innerW_R  (separator absorbed)
    const xL = xs[ciL];
    const xR = xs[ciR + 1];
    const spanW = xR - xL - t;
    const cxSpan = (xL + xR) / 2;
    boxes.push({
      id: `deck-hmerge-${ciL}-${ciR}-m${mi}-j${j}`,
      key: `deck/${doc.columns[ciL].id}:${doc.columns[ciR].id}/m${mi}/j${j}`,
      role: "deck",
      pos: [cxSpan, dcs[j], D / 2],
      size: [spanW, t, D],
      color: ROLE_COLORS.deck,
      meta: { column: ciL, columnRight: ciR, deckIndex: j, deckCount: k, module: mi, merged: true },
    });
  }

  // ── Add spanning back panels for grouped column pairs ─────────────────────
  // One wide back panel per module replaces the individual per-cell backs.
  for (const { ciL, ciR, mi, j0, j1 } of groupedBacks) {
    const modL = columnModules[ciL]?.[mi];
    const modR = columnModules[ciR]?.[mi];
    if (!modL && !modR) continue;
    let innerH: number;
    let cyc: number;
    if (modL && j0 != null && j1 != null) {
      // One part between gaps: from the face of its floor to the face of its ceiling.
      const dcs = deckCentersOf(modL);
      const bottom = dcs[j0] + t / 2;
      const top = dcs[j1] - t / 2;
      innerH = Math.max(0.02, top - bottom);
      cyc = (bottom + top) / 2;
    } else {
      const startY = modL?.startY ?? modR!.startY;
      const totalH = Math.max(modL?.height ?? 0, modR?.height ?? 0);
      // Inner height: from inner top face of floor deck to inner bottom face of ceiling deck = totalH - 2t
      innerH = Math.max(0.02, totalH - 2 * t);
      cyc = startY + totalH / 2;
    }
    const part = j0 != null ? `-p${j0}` : "";
    // Span from inner face of left outer side to inner face of right outer side
    const xL = xs[ciL];
    const xR = xs[ciR + 1];
    const spanW = xR - xL - t;
    const cxSpan = (xL + xR) / 2;
    boxes.push({
      id: `back-grouped-${ciL}-${ciR}-m${mi}${part}`,
      key: `back/${doc.columns[ciL].id}:${doc.columns[ciR].id}/m${mi}${part ? `/p${j0}` : ""}`,
      role: "back",
      pos: [cxSpan, cyc, D - bt / 2],
      size: [spanW, innerH, bt],
      color: ROLE_COLORS.back,
      meta: { column: ciL, columnRight: ciR, module: mi },
    });
  }

  // ── The side between two joined columns stands inside the joined box ──────
  // A deck merged across it runs on through: the side is cut above and below
  // it. A back shared by both columns runs behind it: the side stops at it.
  {
    const lo = (b: Box3D, ax: number) => b.pos[ax] - b.size[ax] / 2;
    const hi = (b: Box3D, ax: number) => b.pos[ax] + b.size[ax] / 2;
    const merged = boxes.filter((b) => b.role === "deck" && b.meta?.merged);
    const shared = boxes.filter((b) => b.id.startsWith("back-grouped-"));
    const across = (side: Box3D, b: Box3D) =>
      lo(b, 0) < lo(side, 0) + 1e-6 && hi(b, 0) > hi(side, 0) - 1e-6 && lo(b, 1) < hi(side, 1) - 1e-6 && hi(b, 1) > lo(side, 1) + 1e-6;
    for (let i = boxes.length - 1; i >= 0; i -= 1) {
      const side = boxes[i];
      if (side.role !== "side" || (side.rotation && side.rotation.some((r) => r !== 0))) continue;
      const decks = merged.filter((d) => across(side, d));
      const back = shared.find((b) => across(side, b));
      if (decks.length === 0 && !back) continue;
      const z1 = back ? Math.min(hi(side, 2), lo(back, 2)) : hi(side, 2);
      const z0 = lo(side, 2);
      const cuts = decks.map((d) => [lo(d, 1), hi(d, 1)]).sort((a, b) => a[0] - b[0]);
      const pieces: [number, number][] = [];
      let y = lo(side, 1);
      for (const [d0, d1] of cuts) {
        if (d0 - y > 0.005) pieces.push([y, Math.min(d0, hi(side, 1))]);
        y = Math.max(y, d1);
      }
      if (hi(side, 1) - y > 0.005) pieces.push([y, hi(side, 1)]);
      boxes.splice(
        i,
        1,
        ...pieces.map(([y0, y1], n): Box3D => ({
          ...side,
          ...(n > 0 ? { id: `${side.id}~${n}`, key: side.key ? `${side.key}~${n}` : undefined } : {}),
          pos: [side.pos[0], (y0 + y1) / 2, (z0 + z1) / 2],
          size: [side.size[0], y1 - y0, z1 - z0],
        })),
      );
    }
  }

  // A deck that meets a back shared by two columns (it runs the full height
  // behind the decks) stops at that back's face.
  for (let i = 0; i < boxes.length; i += 1) {
    const deck = boxes[i];
    if (deck.role !== "deck") continue;
    const back = boxes.find(
      (b) =>
        b.id.startsWith("back-grouped-") &&
        Math.min(deck.pos[0] + deck.size[0] / 2, b.pos[0] + b.size[0] / 2) - Math.max(deck.pos[0] - deck.size[0] / 2, b.pos[0] - b.size[0] / 2) > 1e-6 &&
        Math.min(deck.pos[1] + deck.size[1] / 2, b.pos[1] + b.size[1] / 2) - Math.max(deck.pos[1] - deck.size[1] / 2, b.pos[1] - b.size[1] / 2) > 1e-6 &&
        deck.pos[2] + deck.size[2] / 2 > b.pos[2] - b.size[2] / 2 + 1e-6,
    );
    if (!back) continue;
    const z0 = deck.pos[2] - deck.size[2] / 2;
    const z1 = back.pos[2] - back.size[2] / 2;
    boxes[i] = { ...deck, pos: [deck.pos[0], deck.pos[1], (z0 + z1) / 2], size: [deck.size[0], deck.size[1], z1 - z0] };
  }

  // ── Add spanning door panels for shared fronts ───────────────────────────
  // Key format: "${colId}/${bottomCellId}/${topCellId}"
  const gap = 0.003;
  for (const key of doc.globals.spanningFronts ?? []) {
    const parts = key.split("/");
    if (parts.length !== 3) continue;
    const [colId, bottomCellId, topCellId] = parts;
    if (independent.has(bottomCellId) || independent.has(topCellId)) continue;
    const bBounds = cellBoundsMap.get(bottomCellId);
    const tBounds = cellBoundsMap.get(topCellId);
    if (!bBounds || !tBounds || bBounds.ci !== tBounds.ci) continue;

    const { cx, innerW, ci } = bBounds;
    const combinedBottom = bBounds.bottom;
    const combinedTop = tBounds.top;
    const combinedH = combinedTop - combinedBottom;
    const cyc = (combinedBottom + combinedTop) / 2;

    // Use the bottom cell's front type for the spanning door
    const col = doc.columns[ci];
    const bottomCell = col?.cells.find((c) => c.id === bottomCellId);
    if (!bottomCell) continue;
    const front = cellFront(bottomCell);

    const firstSpan = boxes.length;
    addFront(boxes, front, { cx, innerW, cyc, ch: combinedH, top: combinedTop, t: frontT(bottomCell, t, P), ci, idx: `span-${colId}-${bottomCellId}`, gap, state });
    for (let i = firstSpan; i < boxes.length; i++) {
      boxes[i] = { ...boxes[i], key: `${colId}/${bottomCellId}~${topCellId}/door/${i - firstSpan}` };
    }
  }

  // ── Doors across columns: one compartment, divided where the doors meet ──
  wideRows.forEach((row, ri) => {
    const bounds = row.cells.map((c) => cellBoundsMap.get(c.id));
    const levels = row.cells.map((c) => wideLevels.get(c.id));
    const first = bounds[0];
    const last = bounds[bounds.length - 1];
    const level = levels[0];
    if (!first || !last || !level) return;
    const { bottom, top, ci } = first;
    const left = first.cx - first.innerW / 2;
    const right = last.cx + last.innerW / 2;
    const span = right - left;
    const ch = Math.max(0.02, top - bottom);
    const cyc = (bottom + top) / 2;
    const base = `wide/${row.front.id}`;
    const meta = { column: ci, columnRight: last.ci, module: level.mi };

    // Floor and top: one board each, resting on whatever stands below.
    (["below", "above"] as const).forEach((which, n) => {
      const present = levels.some((l) => (which === "below" ? l?.hasBelow : l?.hasAbove));
      if (!present) return;
      boxes.push({
        id: `deck-wide-${row.front.id}-${n}`,
        key: `${base}/deck/${n}`,
        role: "deck",
        pos: [(left + right) / 2, level[which], D / 2],
        size: [span, t, D],
        color: ROLE_COLORS.deck,
        meta: { ...meta, merged: true },
      });
    });

    // One back for the whole row.
    if (row.cells.some((c) => face(c, "back"))) {
      boxes.push({
        id: `back-wide-${row.front.id}`,
        key: `${base}/back/0`,
        role: "back",
        pos: [(left + right) / 2, cyc, D - bt / 2],
        size: [span, ch, bt],
        color: ROLE_COLORS.back,
        meta,
      });
    }

    // Leaves, and one division under every place two leaves meet.
    const widths = wideLeafWidths(row);
    const edges = [left];
    for (const cm of widths) edges.push(edges[edges.length - 1] + (cm / row.widthCm) * span);
    for (let k = 1; k < widths.length; k++) {
      boxes.push({
        id: `divider-wide-${row.front.id}-${k}`,
        key: `${base}/divider/${k - 1}`,
        role: "divider-panel",
        pos: [edges[k], cyc, (D - t) / 2],
        size: [t, ch, D - t],
        color: ROLE_COLORS["divider-panel"],
        meta,
      });
    }

    // What is inside (shelves, rail…) is the first block's, once per compartment.
    widths.forEach((_, k) => {
      const xl = edges[k] + (k > 0 ? t / 2 : 0);
      const xr = edges[k + 1] - (k < widths.length - 1 ? t / 2 : 0);
      const from = boxes.length;
      addCellContent(boxes, row.cells[0], {
        cx: (xl + xr) / 2, innerW: Math.max(0.02, xr - xl), bottom, top, D, t, ci,
        idx: 100000 + ri * 100 + k, state, skipFront: true, backT: bt, P,
      });
      for (let i = from; i < boxes.length; i++) {
        boxes[i] = { ...boxes[i], key: `${base}/inside/${k}/${i - from}`, meta: { ...(boxes[i].meta ?? {}), module: level.mi } };
      }
    });

    const frontThickness = frontT(row.cells[0], t, P);
    widths.forEach((_, i) => {
      const w = edges[i + 1] - edges[i];
      // The last of several leaves hangs from the far side; the others from their left.
      const hinge = i > 0 && i === widths.length - 1 ? "right" : "left";
      const door = doorBox(
        `door-wide-${row.front.id}-${i}`,
        hinge === "left" ? edges[i] : edges[i + 1],
        w - gap, cyc, ch - gap, frontThickness, hinge, state,
      );
      boxes.push({ ...door, key: `${base}/door/${i}`, meta: { ...door.meta, column: ci } });
    });
  });

  finishDoorFrame(doc, boxes, xs, t, D);
  return applySpans(doc, boxes, xs, t, D, afterCorner);
}

/**
 * The door of a piece (see doorColumnIndex), when its leaf hangs inside its
 * frame (FrontSpec.inset):
 * - the frame reads as one piece, so its head takes the color of its legs;
 * - it gets the stop: a strip around the inside of the frame that the leaf
 *   closes against. It runs from right behind the leaf to the back edge of
 *   the frame, as a door frame is always built. Same board as the frame.
 * Any other piece comes back untouched.
 */
function finishDoorFrame(doc: StudioDocument, boxes: Box3D[], xs: number[], t: number, D: number): void {
  const di = doorColumnIndex(doc);
  if (di < 0) return;
  const col = doc.columns[di];
  const [cell] = col.cells;
  if (!cell.frontSpec?.inset) return;
  const faces = cellFaces(col, cell);
  if (!faces.left || !faces.right || !faces.top) return;

  for (let i = 0; i < boxes.length; i += 1) {
    const b = boxes[i];
    if (b.role === "deck" && b.meta?.column === di) boxes[i] = { ...b, color: ROLE_COLORS.side };
  }

  const leafT = frontT(cell, t);
  const depth = D - leafT;
  if (depth < 0.01) return; // the leaf fills the wall: no room for a stop
  const clearH = cellH(cell) - t;
  const x0 = xs[di] + t / 2;
  const x1 = xs[di + 1] - t / 2;
  const z = leafT + depth / 2;
  const strip = (n: number, tag: string, pos: [number, number, number], size: [number, number, number]) =>
    boxes.push({
      id: `door-stop-${di}-${tag}`,
      key: `${col.id}/${cell.id}/door-stop/${n}`,
      role: "door-stop",
      pos,
      size,
      color: ROLE_COLORS["door-stop"],
      meta: { column: di, cell: 0 },
    });
  strip(0, "l", [x0 + t / 2, clearH / 2, z], [t, clearH, depth]);
  strip(1, "r", [x1 - t / 2, clearH / 2, z], [t, clearH, depth]);
  strip(2, "head", [(x0 + x1) / 2, clearH - t / 2, z], [Math.max(0.01, x1 - x0 - 2 * t), t, depth]);
}

/** Height (m) of the upper face of a top board: the top of the block it sits on, else `H`. */
function topLevel(doc: StudioDocument, span: StudioSpan, H: number): number {
  if (span.onCellId) {
    for (const col of doc.columns) {
      let y = 0;
      for (const cell of col.cells) {
        y += cellH(cell);
        if (cell.id === span.onCellId) return Math.min(H, y);
      }
    }
  }
  return span.at != null ? Math.min(H, Math.max(0.01, cm(span.at))) : H;
}

/** Boards that stand on a worktop and are stretched down to it when the deck under them goes. */
const STANDS_ON_TOP = new Set<BoxRole>(["side", "back", "divider-panel", "fixed-panel"]);

/**
 * A top board with blocks above it: a worktop. The board runs over the blocks
 * under it and the blocks above stand on it.
 * - The deck at that height is replaced by the board.
 * - A board that crosses it is cut in two: the lower part ends under the
 *   board, the upper part starts on it.
 * - At the end of the piece the board covers the side. Next to a column it
 *   does not cover, it stops at that column's side when the side goes on up
 *   (a desk between towers).
 */
function insertWorktop(
  input: Box3D[],
  span: StudioSpan,
  p: {
    a: number; b: number; last: number; xs: number[];
    level: number; T: number; o: number; t: number; D: number; afterCorner: boolean;
  },
): Box3D[] {
  const { a, b, last, xs, level, T, o, t, D, afterCorner } = p;
  const lo = (x: Box3D, axis: 0 | 1 | 2) => x.pos[axis] - x.size[axis] / 2;
  const hi = (x: Box3D, axis: 0 | 1 | 2) => x.pos[axis] + x.size[axis] / 2;
  const upright = (x: Box3D) => !x.rotation || x.rotation.every((r) => r === 0);
  const cut = level - T;
  const EPS = 1e-4;
  // Does the side on a column boundary go on above the board?
  const sideGoesUp = (x: number) =>
    input.some(
      (s) => s.role === "side" && upright(s) && Math.abs(s.pos[0] - x) < t / 2 && hi(s, 1) > level + EPS && lo(s, 1) < level,
    );
  const stopLeft = a > 0 && sideGoesUp(xs[a]);
  const stopRight = b < last && sideGoesUp(xs[b + 1]);
  const x0 = stopLeft ? xs[a] + t / 2 : xs[a] - t / 2;
  const x1 = stopRight ? xs[b + 1] - t / 2 : xs[b + 1] + t / 2;
  const oL = stopLeft ? 0 : o;
  const oR = stopRight ? 0 : o;
  const join = afterCorner && !stopLeft ? t - 2 * o : 0;

  const boxes = relayDrawersUnder(input, cut, x0, x1).flatMap((box): Box3D[] => {
    if (!upright(box) || box.pos[0] < x0 - EPS || box.pos[0] > x1 + EPS) return [box];
    const bottom = lo(box, 1);
    const top = hi(box, 1);
    if (box.role === "deck") return bottom < level - EPS && top > cut + EPS ? [] : [box];
    if (DRAWER_BOX.has(box.role)) return [fitDrawerBox(box, cut)];
    if (!CLIPPED_BY_TOP.has(box.role) || top <= cut + EPS) return [box];
    const resize = (y0: number, y1: number, upper: boolean): Box3D => ({
      ...box,
      ...(upper ? { id: `${box.id}~up`, key: box.key ? `${box.key}~up` : undefined } : {}),
      pos: [box.pos[0], (y0 + y1) / 2, box.pos[2]],
      size: [box.size[0], y1 - y0, box.size[2]],
    });
    if (bottom >= level - EPS) {
      // The deck it stood on is gone: it stands on the board now.
      return STANDS_ON_TOP.has(box.role) && bottom > level + EPS && bottom <= level + t / 2 + 0.001
        ? [resize(level, top, false)]
        : [box];
    }
    const parts: Box3D[] = [];
    const hasLower = cut - bottom >= 0.005;
    if (hasLower) parts.push(resize(bottom, cut, false));
    if (top - level >= 0.005) parts.push(resize(level, top, hasLower));
    return parts;
  });
  boxes.push({
    id: `span-top-${span.id}`,
    key: `span/${span.id}/top`,
    role: "top",
    pos: [(x0 - oL + x1 + oR) / 2 - join / 2, level - T / 2, (D - o) / 2],
    size: [x1 - x0 + oL + oR + join, T, D + o],
    color: ROLE_COLORS.top,
  });
  return boxes;
}

/**
 * Drawers that a top board cuts into are laid out again in the room left
 * under it: equal fronts from the block's floor to the board, each box 2 cm
 * lower than its front, as addCellContent builds them. Without this the top
 * drawer alone would lose what the board takes.
 */
function relayDrawersUnder(input: Box3D[], cut: number, x0: number, x1: number): Box3D[] {
  const lo = (b: Box3D) => b.pos[1] - b.size[1] / 2;
  const hi = (b: Box3D) => b.pos[1] + b.size[1] / 2;
  const upright = (b: Box3D) => !b.rotation || b.rotation.every((r) => r === 0);
  const inRange = (b: Box3D) => b.pos[0] >= x0 - 1e-4 && b.pos[0] <= x1 + 1e-4;
  // One stack: the fronts of one block (one column of a split block), by x.
  const stackOf = (b: Box3D) => `${b.meta?.run ?? 0}/${b.meta?.column}/${b.meta?.cell}/${Math.round(b.pos[0] * 1000)}`;
  const crossing = new Set(
    input.filter((b) => b.role === "drawer-front" && upright(b) && inRange(b) && hi(b) > cut + 1e-4 && lo(b) < cut).map(stackOf),
  );
  if (crossing.size === 0) return input;
  const gap = 0.003;
  const boxes = [...input];
  for (const stack of crossing) {
    const fronts = boxes
      .map((b, i) => ({ b, i }))
      .filter(({ b }) => b.role === "drawer-front" && upright(b) && stackOf(b) === stack)
      .sort((a, c) => a.b.pos[1] - c.b.pos[1]);
    const n = fronts.length;
    const floor = lo(fronts[0].b) - gap / 2;
    const pitch = (cut - floor) / n;
    if (pitch <= 0.03) continue;
    const fh = pitch - gap;
    fronts.forEach(({ b, i }, d) => {
      const y = floor + gap / 2 + d * pitch + fh / 2;
      boxes[i] = { ...b, pos: [b.pos[0], y, b.pos[2]], size: [b.size[0], fh, b.size[2]] };
      // Its box: the same drawer of the same block, under the same front.
      const sideH = Math.max(0.04, fh - 0.02);
      boxes.forEach((part, j) => {
        if (
          !part.role.startsWith("drawer-") || part.role === "drawer-front" ||
          part.meta?.column !== b.meta?.column || part.meta?.cell !== b.meta?.cell || part.meta?.drawer !== b.meta?.drawer ||
          (part.meta?.run ?? 0) !== (b.meta?.run ?? 0) || Math.abs(part.pos[0] - b.pos[0]) > b.size[0] / 2
        ) return;
        if (part.role === "drawer-bottom") {
          const t = part.size[1];
          boxes[j] = { ...part, pos: [part.pos[0], y - sideH / 2 + t / 2, part.pos[2]] };
        } else {
          boxes[j] = { ...part, pos: [part.pos[0], y, part.pos[2]], size: [part.size[0], sideH, part.size[2]] };
        }
      });
    });
  }
  return boxes;
}

/** The parts of a drawer box that stand up: they are lowered under a top board. */
const DRAWER_BOX = new Set<BoxRole>(["drawer-side", "drawer-back", "drawer-inner-front"]);
/** How far a drawer box stays under its front's top edge, as built in addCellContent. */
const DRAWER_TOP_GAP = 0.01;

/**
 * A drawer box under a top board ends 1 cm below it, as it ends 1 cm below
 * its front. Without this the box would run into the board.
 */
function fitDrawerBox(box: Box3D, cut: number): Box3D {
  const bottom = box.pos[1] - box.size[1] / 2;
  const top = box.pos[1] + box.size[1] / 2;
  const limit = cut - DRAWER_TOP_GAP;
  if (!DRAWER_BOX.has(box.role) || top <= limit + 1e-6 || bottom >= cut) return box;
  const h = Math.max(0.02, limit - bottom);
  return { ...box, pos: [box.pos[0], bottom + h / 2, box.pos[2]], size: [box.size[0], h, box.size[2]] };
}

/** Roles a top board may shorten: upright boards that would otherwise poke through it. */
const CLIPPED_BY_TOP = new Set<BoxRole>(["side", "back", "door", "fixed-panel", "divider-panel", "drawer-front"]);

/**
 * Boards that run across columns: top, trim, plinth (see StudioSpan).
 * A document without spans comes back untouched.
 */
function applySpans(
  doc: StudioDocument,
  input: Box3D[],
  xs: number[],
  t: number,
  D: number,
  afterCorner: boolean,
): Box3D[] {
  const spans = doc.spans ?? [];
  if (spans.length === 0 || doc.columns.length === 0) return input;
  let boxes = input;
  const last = doc.columns.length - 1;
  const colTop = doc.columns.map((col) => col.cells.reduce((y, c) => y + cellH(c), 0));
  const rangeOf = (span: { fromColumnId?: string; toColumnId?: string }) => {
    const from = doc.columns.findIndex((c) => c.id === span.fromColumnId);
    const to = doc.columns.findIndex((c) => c.id === span.toColumnId);
    const a = from < 0 ? 0 : from;
    const b = to < 0 ? last : Math.max(a, to);
    return rangeOfColumns(a, b);
  };
  const rangeOfColumns = (a: number, b: number) => ({
    a,
    b,
    x0: xs[a] - t / 2,
    x1: xs[b + 1] + t / 2,
    H: Math.max(...colTop.slice(a, b + 1)),
  });
  // A casing belongs to the door: columns added beside it never stretch it.
  const door = doorColumnIndex(doc);
  const lo = (b: Box3D, a: 0 | 1 | 2) => b.pos[a] - b.size[a] / 2;
  const hi = (b: Box3D, a: 0 | 1 | 2) => b.pos[a] + b.size[a] / 2;
  const upright = (b: Box3D) => !b.rotation || b.rotation.every((r) => r === 0);

  for (const span of spans) {
    if (span.kind !== "top") continue;
    const { a, b: bCol, x0, x1, H } = rangeOf(span);
    const T = Math.max(0.003, mm(span.thickness ?? doc.globals.thickness));
    const o = Math.max(0, mm(span.overhang ?? 0));
    const level = topLevel(doc, span, H);
    // Blocks above it, or a neighbor it does not cover that may go on up: a worktop.
    if (level < H - 1e-4 || a > 0 || bCol < last) {
      boxes = insertWorktop(boxes, span, { a, b: bCol, last, xs, level, T, o, t, D, afterCorner });
      continue;
    }
    const cut = H - T;
    // After a corner the side stands one board clear of the fronts before it.
    // Its top closes that gap, so the two tops meet edge to edge.
    const join = afterCorner ? t - 2 * o : 0;
    boxes = relayDrawersUnder(boxes, cut, x0, x1).flatMap((b) => {
      if (b.pos[0] < x0 - 1e-6 || b.pos[0] > x1 + 1e-6) return [b];
      // The top replaces the top deck of every column it covers.
      if (b.role === "deck" && hi(b, 1) > H - 1e-6) return [];
      if (DRAWER_BOX.has(b.role) && upright(b)) return [fitDrawerBox(b, cut)];
      if (!CLIPPED_BY_TOP.has(b.role) || !upright(b) || hi(b, 1) <= cut + 1e-6) return [b];
      const bottom = lo(b, 1);
      if (cut - bottom < 0.005) return [];
      return [{
        ...b,
        pos: [b.pos[0], (bottom + cut) / 2, b.pos[2]] as [number, number, number],
        size: [b.size[0], cut - bottom, b.size[2]] as [number, number, number],
      }];
    });
    boxes.push({
      id: `span-top-${span.id}`,
      key: `span/${span.id}/top`,
      role: "top",
      pos: [(x0 + x1) / 2 - join / 2, H - T / 2, (D - o) / 2],
      size: [x1 - x0 + 2 * o + join, T, D + o],
      color: ROLE_COLORS.top,
    });
  }

  for (const span of spans) {
    if (span.kind !== "trim") continue;
    const whole = span.fromColumnId == null && span.toColumnId == null;
    const onDoor = whole && door >= 0;
    let { x0, x1, H } = onDoor ? rangeOfColumns(door, door) : rangeOf(span);
    if (onDoor) {
      // The casing lies over the edge of the inner frame and ends at the clear
      // opening, so from the front the frame is covered: only the casing shows.
      const faces = cellFaces(doc.columns[door], doc.columns[door].cells[0]);
      if (faces.left) x0 += t;
      if (faces.right) x1 -= t;
      if (faces.top) H -= t;
    }
    const w = Math.max(0.01, cm(span.height ?? SPAN_DEFAULTS.trimWidth));
    const T = Math.max(0.003, mm(span.thickness ?? SPAN_DEFAULTS.trimThickness));
    const planes = span.sides === 2 ? [-T / 2, D + T / 2] : [-T / 2];
    planes.forEach((z, pi) => {
      const board = (tag: string, pos: [number, number, number], size: [number, number, number]) =>
        boxes.push({
          id: `span-trim-${span.id}-${pi}-${tag}`,
          key: `span/${span.id}/${tag}${pi}`,
          role: "fixed-panel",
          pos,
          size,
          color: CASING_COLOR,
        });
      board("leg-l", [x0 - w / 2, H / 2, z], [w, H, T]);
      board("leg-r", [x1 + w / 2, H / 2, z], [w, H, T]);
      board("head", [(x0 + x1) / 2, H + w / 2, z], [x1 - x0 + 2 * w, w, T]);
    });
  }

  const plinth = spans.find((s) => s.kind === "plinth");
  if (plinth) {
    const h = Math.max(0.01, cm(plinth.height ?? SPAN_DEFAULTS.plinthHeight));
    const T = Math.max(0.003, mm(plinth.thickness ?? doc.globals.thickness));
    const x0 = xs[0] - t / 2;
    const x1 = xs[xs.length - 1] + t / 2;
    const recess = Math.min(0.05, D / 4); // toe space
    boxes = boxes.map((b) => ({
      ...b,
      pos: [b.pos[0], b.pos[1] + h, b.pos[2]] as [number, number, number],
    }));
    boxes.push({
      id: `span-plinth-${plinth.id}`,
      key: `span/${plinth.id}/kick`,
      role: "fixed-panel",
      pos: [(x0 + x1) / 2, h / 2, recess + T / 2],
      size: [x1 - x0, h, T],
      color: ROLE_COLORS["fixed-panel"],
    });
  }

  return boxes;
}

export interface Bounds {
  min: [number, number, number];
  max: [number, number, number];
  center: [number, number, number];
  size: [number, number, number];
}

export function assemblyBounds(boxes: Box3D[]): Bounds {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const b of boxes) {
    // A board turned a quarter in plan view swaps its width and depth.
    const quarter = Math.abs(Math.round((b.yaw ?? 0) / (Math.PI / 2))) % 2 === 1;
    const size = quarter ? [b.size[2], b.size[1], b.size[0]] : b.size;
    for (let a = 0; a < 3; a += 1) {
      min[a] = Math.min(min[a], b.pos[a] - size[a] / 2);
      max[a] = Math.max(max[a], b.pos[a] + size[a] / 2);
    }
  }
  if (!boxes.length) {
    return { min: [0, 0, 0], max: [0, 0, 0], center: [0, 0, 0], size: [0, 0, 0] };
  }
  return {
    min,
    max,
    center: [
      (min[0] + max[0]) / 2,
      (min[1] + max[1]) / 2,
      (min[2] + max[2]) / 2,
    ],
    size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]],
  };
}

const isDrawer = (b: Box3D): boolean => b.role.startsWith("drawer");
const drawerKey = (b: Box3D): string =>
  `${b.meta?.run ?? 0}-${b.meta?.column ?? 0}-${b.meta?.cell ?? 0}-${b.meta?.drawer ?? 0}`;

/** How far apart the boards stand in the exploded view: 1 is the piece as built. */
const EXPLODE_PLAN = 1.5; // across and in depth
const EXPLODE_UP = 1.4;

/**
 * Exploded layout for inspection. Every board moves straight away from one
 * reference point, the middle of the piece on the floor, and its distance to
 * that point grows by the same ratio for all of them. Boards that stood apart
 * on one axis stand farther apart on that axis, so no two boards cross, at
 * the end or on the way there (`factor` runs from 0, as built, to 1). Nothing
 * goes under the floor. A drawer moves as one box.
 *
 * Works on the piece as it stands in the room: for a piece with corners, call
 * it after planAssembly, so its sides move away from each other too.
 */
export function expandAssembly(boxes: Box3D[], factor = 1): Box3D[] {
  if (boxes.length === 0) return boxes;
  const { center, min } = assemblyBounds(boxes);
  const ref = [center[0], min[1], center[2]];
  const grow = [
    (EXPLODE_PLAN - 1) * factor,
    (EXPLODE_UP - 1) * factor,
    (EXPLODE_PLAN - 1) * factor,
  ];

  // The middle of each drawer: its five boards follow it together.
  const drawers = new Map<string, Box3D[]>();
  for (const box of boxes) {
    if (!isDrawer(box)) continue;
    const list = drawers.get(drawerKey(box)) ?? [];
    list.push(box);
    drawers.set(drawerKey(box), list);
  }
  const drawerCenter = new Map<string, [number, number, number]>();
  for (const [key, parts] of drawers) drawerCenter.set(key, assemblyBounds(parts).center);

  return boxes.map((box) => {
    const from = isDrawer(box) ? drawerCenter.get(drawerKey(box))! : box.pos;
    return {
      ...box,
      pos: [
        box.pos[0] + (from[0] - ref[0]) * grow[0],
        box.pos[1] + (from[1] - ref[1]) * grow[1],
        box.pos[2] + (from[2] - ref[2]) * grow[2],
      ],
    };
  });
}
