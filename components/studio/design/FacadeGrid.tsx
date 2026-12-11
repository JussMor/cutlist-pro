"use client";

import {
  CookingPot,
  ArrowLeftRight,
  ArrowUpDown,
  CornerDownRight,
  DoorClosed,
  Frame,
  Link,
  PanelBottom,
  PanelTop,
  Plus,
  RectangleVertical,
  Table2,
  Trash2,
  Unlink,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

import {
  cellFront,
  doorColumnIndex,
  isSpanBelowTop,
  MAX_MODULE_HEIGHT_CM,
  spanColumnRange,
  spanLevelCm,
  SPAN_DEFAULTS,
  spanOf,
  wideFrontRows,
  wideLeafWidths,
  wideNeighbor,
} from "@/lib/studio/document";
import type { CellFace, SpanKind, StudioCell, StudioColumn, WideFrontRow } from "@/lib/studio/document";
import { casingParts, doorFrameParts } from "@/lib/studio/doorParts";
import { joinSize, joinSizeNote, type JoinSize } from "@/lib/studio/joins";
import { cn } from "@/lib/utils";
import { hasDoorFrame, type StarterKind } from "@/lib/studio/starters";
import { useStudioStore } from "@/store/studioStore";

import { AddAffordance } from "./AddAffordance";
import { FrameParts } from "./FrameParts";
import { cellPx, DECK_PX, useFacadePalette, GridCell } from "./GridCell";
import { SPAN_LABELS } from "./SpanInspector";

const LETTERS = "ABCDEFGHIJ";

const UPRIGHT_PX = 4; // side panels
const COLUMN_PAD_PX = 6; // gap between an upright and the fronts
// Below this the drawing scrolls instead of shrinking: only very large pieces get there.
const MIN_SCALE = 0.3; // px per cm
const MAX_SCALE = 3.4;
const SCALE_STEP = 0.05;
const ADD_PX = 32; // the "+" above a column
const PANE_BG = "#121110"; // the page behind the drawing (see StudioApp)
const COLUMN_GAP_PX = 8; // gap-2 between the parts of a column
const FOOTER_PX = 72; // letter and width under a column
const CHIP_ROW_PX = 48; // a row of whole-piece chips and its gap
const MIN_COLUMN_PX = 52; // a column never draws narrower than this
const PANE_PAD_PX = 48; // p-6 around the drawing
const SIDE_ADD_PX = 2 * (ADD_PX + 16); // the "+" at each end and its margin
const TURN_GAP_PX = 24; // ml-6 before a column that turns a corner
const FIT_SLACK_PX = 8; // room for rounding and a scrollbar

const columnHeight = (col: StudioColumn) =>
  col.cells.reduce((sum, cell) => sum + cell.height, 0);

/**
 * Size of the drawing on screen at a given scale. It follows the layout below:
 * the minimum width of a column, the minimum height of a block, the corner gaps,
 * the "+" buttons, the footers and the chip rows.
 */
function drawingSize(columns: StudioColumn[], plinthCm: number, chipRows: number, scale: number) {
  let w = PANE_PAD_PX + SIDE_ADD_PX + UPRIGHT_PX;
  let tallest = 0;
  columns.forEach((col, ci) => {
    w += Math.max(MIN_COLUMN_PX, Math.round(col.width * scale)) + 2 * COLUMN_PAD_PX + UPRIGHT_PX;
    if (ci > 0 && col.turn) w += TURN_GAP_PX + UPRIGHT_PX;
    tallest = Math.max(tallest, col.cells.reduce((sum, cell) => sum + cellPx(cell.height, scale), 0));
  });
  const plinthPx = plinthCm > 0 ? Math.max(10, Math.round(plinthCm * scale)) : 0;
  const h =
    PANE_PAD_PX +
    chipRows * CHIP_ROW_PX +
    ADD_PX +
    2 * COLUMN_GAP_PX +
    tallest +
    plinthPx +
    FOOTER_PX;
  return { w, h };
}

/**
 * Drawing scale (px per cm) that fits the whole piece in the pane, so a small
 * nightstand and a 3 m closet both fill the canvas instead of sitting in a corner.
 * The largest scale whose drawing fits wins; the pane scrolls only below MIN_SCALE.
 */
function useFitScale(columns: StudioColumn[], plinthCm: number, chipRows: number) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [pane, setPane] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const el = rootRef.current?.parentElement;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setPane({ w: Math.round(width), h: Math.round(height) });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  let scale = 1.6;
  if (pane.w > 0 && pane.h > 0 && columns.length > 0) {
    const availW = pane.w - FIT_SLACK_PX;
    const availH = pane.h - FIT_SLACK_PX;
    let fitsBoth: number | null = null;
    let fitsHeight: number | null = null;
    for (let s = MAX_SCALE; s >= MIN_SCALE - 1e-6; s -= SCALE_STEP) {
      const at = Math.round(s * 100) / 100;
      const size = drawingSize(columns, plinthCm, chipRows, at);
      if (fitsHeight == null && size.h <= availH) fitsHeight = at;
      if (size.w <= availW && size.h <= availH) {
        fitsBoth = at;
        break;
      }
    }
    // A run too long for the pane scrolls sideways at the largest scale that
    // fits the height, so its blocks stay big enough to read and tap.
    scale = fitsBoth ?? fitsHeight ?? MIN_SCALE;
  }
  return { rootRef, scale };
}

function moduleCount(col: StudioColumn): number {
  let count = 1;
  let cumH = 0;
  for (const cell of col.cells) {
    if (cumH > 0 && cumH + cell.height > MAX_MODULE_HEIGHT_CM) {
      count++;
      cumH = 0;
    }
    cumH += cell.height;
  }
  return count;
}

/**
 * Pixel offsets from the TOP of the cell stack for each cell (bottom→top order).
 * Used to position spanning-front overlays.
 */
function computeCellTopOffsets(
  cells: StudioCell[],
  scale: number,
): { topPx: number; heightPx: number }[] {
  const heights = cells.map((c) => cellPx(c.height, scale));
  const totalPx = heights.reduce((a, b) => a + b, 0);
  const result: { topPx: number; heightPx: number }[] = [];
  let fromBottom = 0;
  for (const h of heights) {
    result.push({ topPx: totalPx - fromBottom - h, heightPx: h });
    fromBottom += h;
  }
  return result;
}

/** True when the user switched this board off on the block (see StudioCell.faces). */
const faceOff = (cell: StudioCell | undefined, face: CellFace) =>
  cell?.active !== false && cell?.faces?.[face] === false;
const sideOff = (col: StudioColumn, face: "left" | "right") =>
  col.cells.length > 0 && col.cells.every((cell) => cell.active === false || faceOff(cell, face));

const STARTERS: { kind: StarterKind; label: string; Icon: typeof Link }[] = [
  { kind: "kitchen", label: "Cocina", Icon: CookingPot },
  { kind: "desk", label: "Escritorio", Icon: Table2 },
  { kind: "door", label: "Puerta", Icon: DoorClosed },
];

const SPAN_ICONS: Record<SpanKind, typeof Link> = { top: PanelTop, plinth: PanelBottom, trim: Frame };

/**
 * A whole-piece board, placed where the board goes: the top above the piece,
 * the plinth below it. Off: one tap adds the board. On: a tap opens its sizes.
 */
function SpanChip({
  kind,
  value,
  open,
  onClick,
}: {
  kind: SpanKind;
  /** Size shown while the board is on. undefined = the board is off. */
  value?: string;
  open: boolean;
  onClick: () => void;
}) {
  const on = value != null;
  const { label, hint } = SPAN_LABELS[kind];
  const Icon = on ? SPAN_ICONS[kind] : Plus;
  return (
    <button
      type="button"
      title={hint}
      aria-pressed={on}
      aria-label={on ? `${label}, ${value}. Cambiar medidas` : `Agregar ${label.toLowerCase()}`}
      data-testid={`span-${kind}`}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={cn(
        "relative flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors before:absolute before:-inset-x-1 before:-inset-y-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
        on
          ? "bg-[#ffb800]/15 text-[#ffb800]"
          : "border border-dashed border-[#4a4744] text-[#a8a39d] hover:border-[#ffb800] hover:text-[#ffb800]",
        open && "outline-2 outline-offset-2 outline-white",
      )}
    >
      <Icon className="size-4" />
      {label}
      {on && <span className="font-normal tabular-nums opacity-80">{value}</span>}
    </button>
  );
}

export function FacadeGrid() {
  const doc = useStudioStore((s) => s.doc);
  const selection = useStudioStore((s) => s.selection);
  const toggleSelect = useStudioStore((s) => s.toggleSelect);
  const addColumn = useStudioStore((s) => s.addColumn);
  const addCell = useStudioStore((s) => s.addCellToColumn);
  const clearSelection = useStudioStore((s) => s.clearSelection);
  const applyStarter = useStudioStore((s) => s.applyStarter);
  const toggleColumnTurn = useStudioStore((s) => s.toggleColumnTurn);
  const toggleMergedDeck = useStudioStore((s) => s.toggleMergedDeck);
  const toggleOpenJoint = useStudioStore((s) => s.toggleOpenJoint);
  const toggleSpanningFront = useStudioStore((s) => s.toggleSpanningFront);
  const toggleSubGridCell = useStudioStore((s) => s.toggleSubGridCell);
  const toggleSpan = useStudioStore((s) => s.toggleSpan);
  const setDoorFrame = useStudioStore((s) => s.setDoorFrame);
  const selectSpan = useStudioStore((s) => s.selectSpan);
  const activeSpan = useStudioStore((s) => s.activeSpan);

  const top = spanOf(doc, "top");
  const plinth = spanOf(doc, "plinth");
  const trim = spanOf(doc, "trim");
  const plinthCm = plinth ? (plinth.height ?? SPAN_DEFAULTS.plinthHeight) : 0;
  // The frames belong to a door. A board already on the piece keeps its chip,
  // so nothing saved is left without a way to change or remove it.
  const doorIndex = doorColumnIndex(doc);
  const isDoor = doorIndex >= 0;
  const doorFrame = isDoor && hasDoorFrame(doc);
  const showTrim = isDoor || trim != null;
  // The casing stays around the door, however many columns stand beside it.
  const trimOnDoor = trim != null && isDoor && trim.fromColumnId == null && trim.toColumnId == null;
  const frameParts = useMemo(() => (doorFrame ? doorFrameParts(doc) : []), [doc, doorFrame]);
  // A hidden leg or head of the casing is not drawn.
  const trimHidden = useMemo(() => {
    const gone = new Set(doc.globals.removedBoards ?? []);
    const hidden = new Set<string>();
    if (trim && gone.size > 0) {
      for (const part of casingParts(doc, trim.id)) {
        if (part.keys.every((k) => gone.has(k))) hidden.add(part.id);
      }
    }
    return hidden;
  }, [doc, trim]);

  // One row of whole-piece chips above the piece: top, frame, casing, plinth.
  const hasChips = Boolean(top || isDoor || showTrim || plinth);
  const chipRows = hasChips ? 1 : 0;
  const { rootRef, scale } = useFitScale(doc.columns, plinthCm, chipRows);
  const pal = useFacadePalette();
  const selSet = new Set(selection);
  const toggleWideJoint = useStudioStore((s) => s.toggleWideJoint);
  // Doors across columns: which row a block belongs to, and its place in it.
  const wideByCell = new Map<string, { row: WideFrontRow; index: number }>();
  for (const row of wideFrontRows(doc)) {
    row.cells.forEach((cell, index) => wideByCell.set(cell.id, { row, index }));
  }
  const spanningFronts = doc.globals.spanningFronts ?? [];
  const mergedDecks = doc.globals.mergedDecks ?? [];
  const openJoints = doc.globals.openJoints ?? [];
  // Each join between neighbors, measured against the sheet (see lib/studio/joins.ts).
  const joinSizes = useMemo(() => {
    const sizes = new Map<string, { group: JoinSize; floor: JoinSize }>();
    doc.columns.forEach((c, i) => {
      const n = doc.columns[i + 1];
      if (!n || n.turn) return;
      sizes.set(`${c.id}:${n.id}`, { group: joinSize(doc, "group", c.id, n.id), floor: joinSize(doc, "floor", c.id, n.id) });
    });
    return sizes;
  }, [doc]);
  // Why a join was refused, shown for a moment over the drawing (no hover on a phone).
  const [joinNote, setJoinNote] = useState<string | null>(null);
  useEffect(() => {
    if (!joinNote) return;
    const done = setTimeout(() => setJoinNote(null), 4000);
    return () => clearTimeout(done);
  }, [joinNote]);
  // The first tap on a chip adds the board. Every tap opens its sizes.
  const openSpan = (kind: SpanKind) => {
    if (!spanOf(doc, kind)) toggleSpan(kind);
    selectSpan(kind);
  };
  const topMm = top ? (top.thickness ?? doc.globals.thickness) : 0;
  const topPx = Math.min(7, Math.max(4, Math.round((topMm / 10) * scale)));
  const overhangPx = top ? Math.round(((top.overhang ?? 0) / 10) * scale) : 0;
  const plinthPx = Math.max(10, Math.round(plinthCm * scale));
  const trimCm = trim ? (trim.height ?? SPAN_DEFAULTS.trimWidth) : 0;
  const trimPx = Math.max(5, Math.round(trimCm * scale));
  const openOutline = "outline-2 outline-offset-2 outline-white";
  // A worktop: the top sits on a block and other blocks stand on it.
  const topRange = top ? spanColumnRange(doc, top) : [0, -1];
  // Drawn column by column when blocks stand on it or it covers part of the piece.
  const topBelow =
    top != null && (isSpanBelowTop(doc, top) || topRange[0] > 0 || topRange[1] < doc.columns.length - 1);
  const topLevel = top ? spanLevelCm(doc, top) : 0;
  /** Pixels from the floor of a column up to the worktop. */
  const levelPx = (cells: StudioCell[]) => {
    let y = 0;
    let px = 0;
    for (const c of cells) {
      if (y + c.height <= topLevel + 0.05) {
        y += c.height;
        px += cellPx(c.height, scale);
      } else {
        px += Math.round(((topLevel - y) / c.height) * cellPx(c.height, scale));
        y = topLevel;
        break;
      }
    }
    return y < topLevel - 0.05 ? px + Math.round((topLevel - y) * scale) : px;
  };
  const trimBorders = {
    borderStyle: "solid",
    borderTopWidth: trimHidden.has("head") ? 0 : trimPx,
    borderLeftWidth: trimHidden.has("left") ? 0 : trimPx,
    borderRightWidth: trimHidden.has("right") ? 0 : trimPx,
    borderBottomWidth: 0,
    borderColor: activeSpan === "trim" ? "#ffffffb3" : `${pal.frame}66`,
  } as const;

  if (doc.columns.length === 0) {
    return (
      <div
        ref={rootRef}
        className="flex min-h-full flex-col items-center justify-center gap-4 p-6 text-center"
        onClick={clearSelection}
      >
        <AddAffordance
          title="Agregar primera columna"
          testId="facade-add-first"
          onClick={() => addColumn(0)}
          className="size-12"
        />
        <p className="max-w-56 text-sm leading-6 text-[#a8a39d]">
          Empieza con una columna. Luego agrega secciones encima o columnas a
          los lados.
        </p>
        {/* One-tap starting points. They insert ordinary blocks. */}
        <div className="mt-2 flex flex-wrap items-center justify-center gap-2" role="group" aria-label="Empezar con">
          {STARTERS.map(({ kind, label, Icon }) => (
            <button
              key={kind}
              type="button"
              data-testid={`starter-${kind}`}
              onClick={(e) => {
                e.stopPropagation();
                applyStarter(kind);
              }}
              className="flex h-11 items-center gap-2 rounded-full bg-[#242221] px-4 text-sm font-medium text-[#e7e4df] transition-colors hover:bg-[#2f2d2b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800]"
            >
              <Icon className="size-4 text-[#ffb800]" />
              {label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      // w-max + min-w-full: a piece wider than the pane grows the box, so the
      // scroll reaches its left end instead of cutting it off.
      className="relative flex min-h-full w-max min-w-full select-none items-center justify-center p-6"
      onClick={clearSelection}
    >
      {joinNote && (
        <div className="pointer-events-none absolute inset-x-0 top-2 z-10 flex justify-center px-4" role="status" data-testid="facade-join-note">
          <p className="max-w-sm rounded-2xl bg-[#3a2a12] px-3.5 py-2 text-center text-[13px] text-[#ffd27a] shadow-lg">{joinNote}</p>
        </div>
      )}
      <div className="flex flex-col items-center gap-3">
      {hasChips && (
      <div className="flex items-center gap-2" role="group" aria-label={isDoor ? "Marcos de la puerta" : "Tableros de todo el mueble"}>
        {top && (
        <SpanChip
          kind="top"
          value={`${topMm} mm`}
          open={activeSpan === "top"}
          onClick={() => openSpan("top")}
        />
        )}
        {isDoor && !doorFrame && (
          <button
            type="button"
            title="Marco interior: los dos parantes, el cabezal y el batiente donde cierra la hoja"
            aria-label="Agregar marco"
            data-testid="door-frame"
            onClick={(e) => {
              e.stopPropagation();
              setDoorFrame(true);
            }}
            className="relative flex h-9 items-center gap-1.5 rounded-full border border-dashed border-[#4a4744] px-3.5 text-sm font-medium text-[#a8a39d] transition-colors before:absolute before:-inset-x-1 before:-inset-y-1 hover:border-[#ffb800] hover:text-[#ffb800] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800]"
          >
            <Plus className="size-4" />
            Marco
          </button>
        )}
        {isDoor && doorFrame && (
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                title="Marco interior: los dos parantes, el cabezal y el batiente donde cierra la hoja"
                aria-label={`Marco, ${doc.globals.depth} cm de fondo. Ver sus partes`}
                data-testid="door-frame"
                onClick={(e) => e.stopPropagation()}
                className="relative flex h-9 items-center gap-1.5 rounded-full bg-[#ffb800]/15 px-3.5 text-sm font-medium text-[#ffb800] transition-colors before:absolute before:-inset-x-1 before:-inset-y-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800] data-[state=open]:outline-2 data-[state=open]:outline-offset-2 data-[state=open]:outline-white"
              >
                <RectangleVertical className="size-4" />
                Marco
                <span className="font-normal tabular-nums opacity-80">{doc.globals.depth} cm</span>
              </button>
            </PopoverTrigger>
            <PopoverContent
              align="center"
              className="w-[min(92vw,20rem)] space-y-1.5 rounded-2xl p-2"
              onClick={(e) => e.stopPropagation()}
            >
              <FrameParts parts={frameParts} testId="frame-part" />
              <button
                type="button"
                data-testid="door-frame-remove"
                onClick={() => setDoorFrame(false)}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[#161514] text-sm font-medium text-[#e8a9a2] transition-colors hover:bg-[#3a1512] focus-visible:outline-2 focus-visible:outline-[#ffb800]"
              >
                <Trash2 className="size-4" />
                Quitar marco
              </button>
            </PopoverContent>
          </Popover>
        )}
        {showTrim && (
        <SpanChip
          kind="trim"
          value={trim ? `${trimCm} cm` : undefined}
          open={activeSpan === "trim"}
          onClick={() => openSpan("trim")}
        />
        )}
        {/* The plinth is no longer offered. One already on a piece keeps its chip,
            in this row so the drawing keeps the height a second row would take. */}
        {plinth && (
        <SpanChip
          kind="plinth"
          value={`${plinthCm} cm`}
          open={activeSpan === "plinth"}
          onClick={() => openSpan("plinth")}
        />
        )}
      </div>
      )}
      <div className="flex items-end">
      <AddAffordance
        title="Agregar columna al inicio"
        testId="facade-add-column-start"
        onClick={() => addColumn(0)}
        className="mr-4 mb-[88px]"
      />
      <div className="relative flex items-end">
      {doc.columns.map((col, ci) => {
        const mCount = moduleCount(col);
        const isLast = ci === doc.columns.length - 1;
        const nextCol = doc.columns[ci + 1];

        // ── Spanning front state for this column ──────────────────────────
        const spanHideSet = new Set<string>();
        const spanOverlays: { bottomIdx: number; topIdx: number; front: string }[] = [];
        for (const key of spanningFronts) {
          const parts = key.split("/");
          if (parts.length !== 3 || parts[0] !== col.id) continue;
          const [, bottomCellId, topCellId] = parts;
          const bi = col.cells.findIndex((c) => c.id === bottomCellId);
          const ti = col.cells.findIndex((c) => c.id === topCellId);
          if (bi < 0 || ti < 0 || Math.abs(bi - ti) !== 1) continue;
          spanHideSet.add(bottomCellId);
          spanHideSet.add(topCellId);
          const bottomCell = col.cells[Math.min(bi, ti)];
          spanOverlays.push({
            bottomIdx: Math.min(bi, ti),
            topIdx: Math.max(bi, ti),
            front: cellFront(bottomCell),
          });
        }

        // ── Adjacent-column controls ──────────────────────────────────────
        const jointKey = nextCol ? `${col.id}:${nextCol.id}` : null;
        const isGrouped = jointKey ? openJoints.includes(jointKey) : false;

        // Manual floor-deck merge (only show when columns are NOT grouped;
        // grouping auto-spans floor + ceiling)
        const floorMergeKey = nextCol ? `${col.id}:${nextCol.id}/0/0` : null;
        const isFloorMerged = floorMergeKey ? mergedDecks.includes(floorMergeKey) : false;
        const sizes = jointKey ? joinSizes.get(jointKey) : undefined;
        const groupNote = sizes ? joinSizeNote(sizes.group) : null;
        const floorNote = sizes ? joinSizeNote(sizes.floor) : null;

        // Pixel offsets for spanning-front overlay
        const cellOffsets = computeCellTopOffsets(col.cells, scale);
        const widthPx = Math.max(MIN_COLUMN_PX, Math.round(col.width * scale));

        // One upright per boundary, owned by the taller neighbour so it runs the
        // full height of the joint (ties go to the column on the left).
        const h = columnHeight(col);
        const prevCol = doc.columns[ci - 1];
        // A corner splits the piece: each side of it has its own end board.
        const turnsHere = ci > 0 && col.turn === true;
        const turnsNext = nextCol?.turn === true;
        const ownsLeft = !prevCol || turnsHere || h > columnHeight(prevCol);
        const ownsRight = !nextCol || turnsNext || h >= columnHeight(nextCol);
        const upright = `${UPRIGHT_PX}px solid ${pal.frame}`;
        // A board the user switched off on every block of the joint is not drawn.
        const noUpright = `${UPRIGHT_PX}px solid transparent`;
        const leftOff =
          sideOff(col, "left") && (!prevCol || turnsHere || sideOff(prevCol, "right"));
        const rightOff =
          sideOff(col, "right") && (!nextCol || turnsNext || sideOff(nextCol, "left"));

        return (
          <div
            key={col.id}
            className={cn("relative flex flex-col items-center gap-2", turnsHere && "ml-6")}
          >
            <AddAffordance
              title="Agregar módulo encima"
              testId="facade-add-cell"
              onClick={() => addCell(col.id)}
            />

            {/* ── Cell stack: uprights on the sides, decks between cells ── */}
            <div
              className="relative flex flex-col-reverse"
              style={{
                paddingInline: COLUMN_PAD_PX,
                borderLeft: ownsLeft ? (leftOff ? noUpright : upright) : undefined,
                borderRight: ownsRight ? (rightOff ? noUpright : upright) : undefined,
              }}
            >
              {/* Worktop: one bar per column at its height, blocks above stand on it. */}
              {top && topBelow && ci >= topRange[0] && ci <= topRange[1] && (
                <button
                  type="button"
                  aria-label="Tapa. Cambiar medidas"
                  data-testid="facade-span-top"
                  onClick={(e) => {
                    e.stopPropagation();
                    selectSpan("top");
                  }}
                  className={cn(
                    "absolute z-10 before:absolute before:inset-x-0 before:-inset-y-1.5 focus-visible:outline-2 focus-visible:outline-white",
                    activeSpan === "top" && openOutline,
                  )}
                  style={{
                    bottom: levelPx(col.cells) - Math.round(topPx / 2),
                    height: topPx,
                    left: -UPRIGHT_PX,
                    right: -UPRIGHT_PX,
                    background: pal.frame,
                  }}
                />
              )}
              {/* Casing of the door: drawn on its own column, outside the uprights. */}
              {trimOnDoor && ci === doorIndex && (
                <div
                  aria-hidden
                  data-testid="facade-span-trim"
                  className="pointer-events-none absolute"
                  style={{
                    // Over the frame, up to the clear opening; around the leaf when there is no frame.
                    top: doorFrame ? DECK_PX - trimPx : -trimPx,
                    bottom: 0,
                    left: doorFrame ? -trimPx : -(trimPx + UPRIGHT_PX),
                    right: doorFrame ? -trimPx : -(trimPx + UPRIGHT_PX),
                    ...trimBorders,
                  }}
                />
              )}
              {/* Floor deck (first child = bottom in a reversed column) */}
              <div
                style={{
                  height: DECK_PX,
                  background: faceOff(col.cells[0], "bottom") ? "transparent" : pal.frame,
                }}
              />
              {(() => {
                const elements: React.ReactNode[] = [];
                let cumH = 0;
                let mi = 0;
                col.cells.forEach((cell, idx) => {
                  // Module separator
                  if (idx > 0 && cumH + cell.height > MAX_MODULE_HEIGHT_CM) {
                    mi++;
                    cumH = 0;
                    elements.push(
                      <div
                        key={`sep-m${mi}`}
                        className="relative my-0.5 w-full border-t-2 border-dashed border-[#ffb800]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="absolute -top-3 right-0 rounded bg-[#1c1b1a] px-1 text-[9px] font-semibold text-[#ffb800]">
                          M{mi + 1}
                        </span>
                      </div>,
                    );
                  }
                  cumH += cell.height;

                  // Span-door button between this cell and the next (mobile-friendly)
                  // Placed BEFORE the cell so in flex-col-reverse it renders ABOVE it
                  if (idx < col.cells.length - 1) {
                    const nextCell = col.cells[idx + 1];
                    const spanKey = `${col.id}/${cell.id}/${nextCell.id}`;
                    const isSpanned = spanningFronts.includes(spanKey);
                    elements.push(
                      <button
                        key={`span-btn-${idx}`}
                        type="button"
                        title={isSpanned ? "Quitar puerta compartida" : "Crear puerta compartida entre estas dos secciones"}
                        aria-label={isSpanned ? "Quitar puerta compartida" : "Crear puerta compartida"}
                        aria-pressed={isSpanned}
                        data-testid="facade-span-door"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSpanningFront(col.id, cell.id, nextCell.id);
                        }}
                        className={cn(
                          "relative z-10 -my-2 flex h-4 w-full items-center justify-center transition-all",
                          isSpanned
                            ? "opacity-100"
                            : "opacity-0 hover:opacity-100 focus:opacity-100 [@media(hover:none)]:opacity-30",
                        )}
                      >
                        <span
                          className={cn(
                            "flex h-3.5 w-8 items-center justify-center rounded-full border text-[7px] transition-all",
                            isSpanned
                              ? "border-[#ffb800] bg-[#ffb800]/20 text-[#ffb800]"
                              : "border-[#4a4744] bg-[#171615] text-[#6b6763]",
                          )}
                        >
                          <ArrowUpDown className="size-2" />
                        </span>
                      </button>,
                    );
                  }

                  elements.push(
                    <GridCell
                      key={cell.id}
                      cell={cell}
                      selected={selSet.has(cell.id)}
                      onSelect={toggleSelect}
                      hideFront={spanHideSet.has(cell.id) || wideByCell.has(cell.id)}
                      deckAbove={
                        !faceOff(cell, "top") ||
                        (col.cells[idx + 1] ? !faceOff(col.cells[idx + 1], "bottom") : false)
                      }
                      onToggleSubGridCell={toggleSubGridCell}
                      widthPx={widthPx}
                      pxPerCm={scale}
                    />,
                  );
                });
                return elements;
              })()}

              {/* ── Doors across columns: one compartment drawn over its blocks.
                    Each column draws its own part: long decks, the divisions
                    under the door splits, and the leaves. ── */}
              {col.cells.map((cell, idx) => {
                const wide = wideByCell.get(cell.id);
                const off = cellOffsets[idx];
                if (!wide || !off) return null;
                const { row, index } = wide;
                const lastIndex = row.cells.length - 1;
                // Reach over the upright at a joint: there is none inside the row.
                const left = index === 0 ? COLUMN_PAD_PX : ownsLeft ? -UPRIGHT_PX : 0;
                const right = index === lastIndex ? COLUMN_PAD_PX : ownsRight ? -UPRIGHT_PX : 0;
                const piecePx = widthPx + 2 * COLUMN_PAD_PX - left - right;
                const colWidths = row.columns.map((c) => doc.columns[c].width);
                const total = colWidths.reduce((a, b) => a + b, 0);
                const start = colWidths.slice(0, index).reduce((a, b) => a + b, 0);
                const end = start + colWidths[index];
                const leaves = wideLeafWidths(row);
                const toPx = (cm: number) => ((cm - start) / (end - start)) * piecePx;
                // Where two leaves meet, in the same cm as the columns.
                const edges = [0];
                for (const cm of leaves) edges.push(edges[edges.length - 1] + (cm / row.widthCm) * total);
                const LEAF_GAP = 4; // each side of a division
                return (
                  <div
                    key={`wide-${cell.id}`}
                    className="pointer-events-none absolute overflow-hidden"
                    data-testid="facade-wide-front"
                    style={{
                      top: off.topPx,
                      height: off.heightPx + DECK_PX,
                      left,
                      right,
                      background: PANE_BG,
                    }}
                  >
                    <span className="absolute inset-x-0 top-0" style={{ height: DECK_PX, background: pal.frame }} />
                    <span className="absolute inset-x-0 bottom-0" style={{ height: DECK_PX, background: pal.frame }} />
                    {edges.slice(1, -1).map((cm, k) =>
                      cm > start - 1e-6 && cm < end + 1e-6 && (index === 0 || cm > start + 1e-6) ? (
                        <span
                          key={`division-${k}`}
                          className="absolute"
                          data-testid="facade-wide-division"
                          style={{
                            left: toPx(cm) - UPRIGHT_PX / 2,
                            width: UPRIGHT_PX,
                            top: DECK_PX,
                            bottom: DECK_PX,
                            background: pal.frame,
                          }}
                        />
                      ) : null,
                    )}
                    {leaves.map((_, k) => {
                      const a = edges[k];
                      const b = edges[k + 1];
                      if (b <= start || a >= end) return null;
                      const x0 = toPx(Math.max(a, start)) + (a > start && k > 0 ? LEAF_GAP : 0);
                      const x1 = toPx(Math.min(b, end)) - (b < end && k < leaves.length - 1 ? LEAF_GAP : 0);
                      const hingeRight = k > 0 && k === leaves.length - 1;
                      // The knob sits on the free edge, when that edge is over this column.
                      const knobAt = hingeRight ? (a >= start ? x0 + 6 : null) : b <= end ? x1 - 12 : null;
                      return (
                        <span
                          key={k}
                          className="absolute"
                          style={{
                            top: DECK_PX + 6,
                            bottom: DECK_PX + 6,
                            left: x0,
                            width: Math.max(0, x1 - x0),
                            background: pal.front,
                          }}
                        >
                          {knobAt != null && (
                            <span
                              className="absolute top-1/2 size-1.5 -translate-y-1/2 rounded-full"
                              style={{ left: knobAt - x0, background: pal.knob }}
                            />
                          )}
                        </span>
                      );
                    })}
                  </div>
                );
              })}

              {/* ── Join the doors of two neighboring blocks, or cut them apart ── */}
              {nextCol &&
                col.cells.map((cell, idx) => {
                  const off = cellOffsets[idx];
                  const neighbor = off ? wideNeighbor(doc, cell.id) : null;
                  if (!off || !neighbor) return null;
                  const mine = wideByCell.get(cell.id)?.row;
                  const joined = mine !== undefined && mine === wideByCell.get(neighbor.id)?.row;
                  // Contextual: shown beside the block in hand, and along the row of
                  // doors that block belongs to. Nothing in hand, nothing drawn.
                  const inHand =
                    selSet.has(cell.id) ||
                    selSet.has(neighbor.id) ||
                    (joined && mine.cells.some((c) => selSet.has(c.id)));
                  if (!inHand) return null;
                  const label = joined
                    ? "Separar las puertas en esta unión"
                    : "Unir las puertas con el bloque de al lado";
                  return (
                    <button
                      key={`wide-btn-${cell.id}`}
                      type="button"
                      title={label}
                      aria-label={label}
                      aria-pressed={joined}
                      data-testid="facade-wide-door"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleWideJoint(cell.id, neighbor.id);
                      }}
                      className={cn(
                        "absolute z-20 flex size-6 items-center justify-center rounded-full border transition-colors before:absolute before:-inset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
                        joined
                          ? "border-[#ffb800] bg-[#2b2410] text-[#ffb800]"
                          : "border-[#6b6763] bg-[#171615] text-[#e7e4df] hover:border-[#ffb800] hover:text-[#ffb800]",
                      )}
                      style={{
                        top: off.topPx + off.heightPx / 2 - 12,
                        right: -12 - (ownsRight ? UPRIGHT_PX / 2 : 0),
                      }}
                    >
                      <ArrowLeftRight className="size-3" />
                    </button>
                  );
                })}

              {/* ── Spanning-front overlays ── */}
              {spanOverlays.map(({ bottomIdx, topIdx, front }) => {
                const bOff = cellOffsets[bottomIdx];
                const tOff = cellOffsets[topIdx];
                if (!bOff || !tOff) return null;
                const overTop = Math.min(bOff.topPx, tOff.topPx);
                const overH = bOff.heightPx + tOff.heightPx;
                return (
                  <div
                    key={`span-${bottomIdx}-${topIdx}`}
                    className="pointer-events-none absolute"
                    style={{
                      top: overTop,
                      height: overH,
                      left: COLUMN_PAD_PX,
                      right: COLUMN_PAD_PX,
                    }}
                  >
                    {(front === "left" ||
                      front === "right" ||
                      front === "double" ||
                      front === "flip-up") && (
                      <div
                        className={cn(
                          "absolute inset-x-0 inset-y-1.5",
                          front === "double" && "hidden",
                        )}
                        style={{ background: pal.front }}
                      >
                        {front === "left" && (
                          <span
                            className="absolute right-2 top-1/2 size-1.5 -translate-y-1/2 rounded-full"
                            style={{ background: pal.knob }}
                          />
                        )}
                        {front === "right" && (
                          <span
                            className="absolute left-2 top-1/2 size-1.5 -translate-y-1/2 rounded-full"
                            style={{ background: pal.knob }}
                          />
                        )}
                        {front === "flip-up" && (
                          <span
                            className="absolute bottom-2 left-1/2 size-1.5 -translate-x-1/2 rounded-full"
                            style={{ background: pal.knob }}
                          />
                        )}
                      </div>
                    )}
                    {front === "double" && (
                      <div
                        className="absolute inset-x-0 inset-y-1.5 grid grid-cols-2 gap-1"
                      >
                        <div
                          className="relative"
                          style={{ background: pal.front }}
                        >
                          <span
                            className="absolute right-2 top-1/2 size-1.5 -translate-y-1/2 rounded-full"
                            style={{ background: pal.knob }}
                          />
                        </div>
                        <div
                          className="relative"
                          style={{ background: pal.front }}
                        >
                          <span
                            className="absolute left-2 top-1/2 size-1.5 -translate-y-1/2 rounded-full"
                            style={{ background: pal.knob }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* ── Plinth: the kick board under the piece ── */}
            {plinth && (
              <button
                type="button"
                aria-label="Zócalo. Cambiar medidas"
                data-testid="facade-span-plinth"
                onClick={(e) => {
                  e.stopPropagation();
                  selectSpan("plinth");
                }}
                className={cn(
                  "relative -mt-2 block self-stretch before:absolute before:inset-x-0 before:-bottom-2 before:top-0 focus-visible:outline-2 focus-visible:outline-white",
                  activeSpan === "plinth" && openOutline,
                )}
                style={{
                  height: plinthPx,
                  background: `${pal.frame}40`,
                  borderBottom: `2px solid ${pal.frame}`,
                  borderInline: `2px solid ${pal.frame}`,
                }}
              />
            )}

            {/* ── Column footer ── */}
            <div className="flex flex-col items-center gap-1 pt-1" style={{ height: FOOTER_PX }}>
              <span className="flex size-7 items-center justify-center rounded-full bg-[#4a4744] text-xs font-semibold text-[#f2efea]">
                {LETTERS[ci] ?? ci + 1}
              </span>
              <span className="text-[13px] text-[#a8a39d] tabular-nums">
                {col.width.toFixed(0)} cm
              </span>
              {mCount > 1 && (
                <span className="rounded-full bg-[#ffb800] px-1.5 py-0.5 text-[9px] font-bold text-[#17120a]">
                  {mCount}M
                </span>
              )}
            </div>

            {/* ── Right-boundary controls ── */}
            {!isLast && nextCol && (
              <div
                className={cn(
                  "absolute bottom-3 z-10 flex flex-col gap-1",
                  // At a corner the buttons sit in the gap between the two runs.
                  turnsNext ? "-right-3 translate-x-1/2" : "right-0 translate-x-1/2",
                )}
              >
                {/* Corner: the piece turns 90° here in plan view */}
                <button
                  type="button"
                  title={
                    turnsNext
                      ? "Quitar esquina — el mueble sigue recto"
                      : "Esquina — el mueble gira 90° aquí (se ve en 3D)"
                  }
                  aria-pressed={turnsNext}
                  aria-label={turnsNext ? "Quitar esquina" : "Hacer esquina aquí"}
                  data-testid="facade-turn"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleColumnTurn(nextCol.id);
                  }}
                  className={cn(
                    "relative flex size-6 items-center justify-center rounded-full border bg-[#161514] transition-colors before:absolute before:-inset-x-2.5 before:-inset-y-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
                    turnsNext
                      ? "border-[#ffb800] bg-[#ffb800] text-[#17120a]"
                      : "border-[#4a4744] text-[#8f8a85] hover:border-[#ffb800] hover:text-[#ffb800]",
                  )}
                >
                  <CornerDownRight className="size-3" />
                </button>

                {/* Group / single body button — not across a corner */}
                {!turnsNext && (
                <button
                  type="button"
                  title={
                    groupNote ??
                    (isGrouped
                      ? "Separar — cada columna vuelve a tener su piso, techo y fondo"
                      : "Unir en un cuerpo — un piso, un techo y un fondo para las dos columnas; el lateral entre ellas queda como división")
                  }
                  aria-pressed={isGrouped}
                  aria-disabled={!isGrouped && groupNote != null}
                  aria-label={`${isGrouped ? "Separar columnas" : "Unir columnas en un cuerpo"}${groupNote ? `. ${groupNote}` : ""}`}
                  data-testid="facade-group"
                  data-too-big={groupNote != null || undefined}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!isGrouped && groupNote) {
                      setJoinNote(groupNote);
                      return;
                    }
                    toggleOpenJoint(col.id, nextCol.id);
                  }}
                  className={cn(
                    "relative flex size-6 items-center justify-center rounded-full border bg-[#161514] transition-colors before:absolute before:-inset-x-2.5 before:-inset-y-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
                    isGrouped && groupNote
                      ? "border-[#f87171] text-[#f87171]"
                      : isGrouped
                        ? "border-[#ffb800] text-[#ffb800]"
                        : groupNote
                          ? "cursor-not-allowed border-[#302e2c] text-[#5c5855]"
                          : "border-[#4a4744] text-[#8f8a85] hover:border-[#ffb800] hover:text-[#ffb800]",
                  )}
                >
                  {isGrouped ? (
                    <Unlink className="size-3" />
                  ) : (
                    <Link className="size-3" />
                  )}
                </button>
                )}

                {/* A floor joined on its own: no longer offered (the link joins the
                    whole body). Saved projects that have one can still separate it. */}
                {isFloorMerged && !isGrouped && !turnsNext && (
                  <button
                    type="button"
                    title={floorNote ?? (isFloorMerged ? "Separar tablero de piso" : "Unir tablero de piso")}
                    aria-pressed={isFloorMerged}
                    aria-disabled={!isFloorMerged && floorNote != null}
                    aria-label={`${isFloorMerged ? "Separar tablero de piso" : "Unir tablero de piso"}${floorNote ? `. ${floorNote}` : ""}`}
                    data-testid="facade-merge-floor"
                    data-too-big={floorNote != null || undefined}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!isFloorMerged && floorNote) {
                        setJoinNote(floorNote);
                        return;
                      }
                      toggleMergedDeck(col.id, nextCol.id, 0, 0);
                    }}
                    className={cn(
                      "relative flex size-6 items-center justify-center rounded-full border bg-[#161514] text-[9px] font-bold transition-colors before:absolute before:-inset-x-2.5 before:-inset-y-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
                      isFloorMerged && floorNote
                        ? "border-[#f87171] text-[#f87171]"
                        : isFloorMerged
                          ? "border-[#ffb800] text-[#ffb800]"
                          : floorNote
                            ? "cursor-not-allowed border-[#302e2c] text-[#5c5855]"
                            : "border-[#4a4744] text-[#8f8a85] hover:border-[#ffb800] hover:text-[#ffb800]",
                    )}
                  >
                    ═
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
      {/* ── Top board: one bar across the piece, on its tallest column ── */}
      {top && !topBelow && (
        <button
          type="button"
          aria-label="Tapa. Cambiar medidas"
          data-testid="facade-span-top"
          onClick={(e) => {
            e.stopPropagation();
            selectSpan("top");
          }}
          className={cn(
            "absolute before:absolute before:inset-x-0 before:-inset-y-1 focus-visible:outline-2 focus-visible:outline-white",
            activeSpan === "top" && openOutline,
          )}
          style={{
            top: ADD_PX + COLUMN_GAP_PX - topPx,
            height: topPx,
            left: -overhangPx,
            right: -overhangPx,
            background: pal.frame,
          }}
        />
      )}
      {/* ── Casing of a piece without a door: two legs and a head around the front ── */}
      {trim && !trimOnDoor && (
        <div
          aria-hidden
          data-testid="facade-span-trim"
          className="pointer-events-none absolute"
          style={{
            top: ADD_PX + COLUMN_GAP_PX - trimPx,
            bottom: FOOTER_PX + COLUMN_GAP_PX,
            left: -trimPx,
            right: -trimPx,
            ...trimBorders,
          }}
        />
      )}
      </div>
      <AddAffordance
        title="Agregar columna al final"
        testId="facade-add-column-end"
        onClick={() => addColumn(doc.columns.length)}
        className="mb-[88px] ml-4"
      />
      </div>
      </div>
    </div>
  );
}
