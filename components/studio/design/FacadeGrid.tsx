"use client";

import { ArrowUpDown, CornerDownRight, DoorClosed, Link, RectangleVertical, Table2, Unlink } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { cellFront, MAX_MODULE_HEIGHT_CM } from "@/lib/studio/document";
import type { CellFace, StudioCell, StudioColumn } from "@/lib/studio/document";
import { cn } from "@/lib/utils";
import type { StarterKind } from "@/lib/studio/starters";
import { useStudioStore } from "@/store/studioStore";

import { AddAffordance } from "./AddAffordance";
import { cellPx, DECK_PX, FACADE_PALETTES, GridCell } from "./GridCell";

const LETTERS = "ABCDEFGHIJ";

const UPRIGHT_PX = 4; // side panels
const COLUMN_PAD_PX = 6; // gap between an upright and the fronts
const MIN_SCALE = 0.9; // px per cm
const MAX_SCALE = 3.4;

const columnHeight = (col: StudioColumn) =>
  col.cells.reduce((sum, cell) => sum + cell.height, 0);

/**
 * Drawing scale (px per cm) that fits the whole piece in the pane, so a small
 * nightstand and a 3 m closet both fill the canvas instead of sitting in a corner.
 */
function useFitScale(columns: StudioColumn[]) {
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

  const totalW = columns.reduce((sum, col) => sum + col.width, 0);
  const maxH = Math.max(0, ...columns.map(columnHeight));
  let scale = 1.6;
  if (pane.w > 0 && totalW > 0 && maxH > 0) {
    // Room left after padding, the side "+" buttons, uprights and the footer.
    const availW = pane.w - 150 - columns.length * (UPRIGHT_PX + 2 * COLUMN_PAD_PX);
    const availH = pane.h - 190;
    const fit = Math.min(availW / totalW, availH / maxH);
    scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.round(fit * 20) / 20));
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
  { kind: "desk", label: "Escritorio", Icon: Table2 },
  { kind: "door", label: "Puerta", Icon: DoorClosed },
  { kind: "column", label: "Columna", Icon: RectangleVertical },
];

export function FacadeGrid() {
  const doc = useStudioStore((s) => s.doc);
  const selection = useStudioStore((s) => s.selection);
  const colorMode = useStudioStore((s) => s.colorMode);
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

  const { rootRef, scale } = useFitScale(doc.columns);
  const pal = FACADE_PALETTES[colorMode];
  const selSet = new Set(selection);
  const spanningFronts = doc.globals.spanningFronts ?? [];
  const mergedDecks = doc.globals.mergedDecks ?? [];
  const openJoints = doc.globals.openJoints ?? [];
  const hasTopSpan = (doc.spans ?? []).some((s) => s.kind === "top");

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
      className="flex min-h-full select-none items-center justify-center p-6"
      onClick={clearSelection}
    >
      <div className="flex items-end">
      <AddAffordance
        title="Agregar columna al inicio"
        testId="facade-add-column-start"
        onClick={() => addColumn(0)}
        className="mr-4 mb-[88px]"
      />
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

        // Pixel offsets for spanning-front overlay
        const cellOffsets = computeCellTopOffsets(col.cells, scale);
        const widthPx = Math.max(64, Math.round(col.width * scale));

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
                      colorMode={colorMode}
                      selected={selSet.has(cell.id)}
                      onSelect={toggleSelect}
                      hideFront={spanHideSet.has(cell.id)}
                      deckAbove={
                        !faceOff(cell, "top") ||
                        (col.cells[idx + 1] ? !faceOff(col.cells[idx + 1], "bottom") : hasTopSpan)
                      }
                      onToggleSubGridCell={toggleSubGridCell}
                      widthPx={widthPx}
                      pxPerCm={scale}
                    />,
                  );
                });
                return elements;
              })()}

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

            {/* ── Column footer ── */}
            <div className="flex h-[72px] flex-col items-center gap-1 pt-1">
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
                    isGrouped
                      ? "Desagrupar — restaurar piso, techo y fondo individuales"
                      : "Agrupar — une piso, techo y fondo en una sola pieza (el separador lateral se mantiene)"
                  }
                  aria-pressed={isGrouped}
                  aria-label={isGrouped ? "Desagrupar columnas" : "Agrupar columnas"}
                  data-testid="facade-group"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleOpenJoint(col.id, nextCol.id);
                  }}
                  className={cn(
                    "relative flex size-6 items-center justify-center rounded-full border bg-[#161514] transition-colors before:absolute before:-inset-x-2.5 before:-inset-y-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
                    isGrouped
                      ? "border-[#ffb800] text-[#ffb800]"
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

                {/* Manual floor-deck merge — only shown when NOT grouped */}
                {!isGrouped && !turnsNext && (
                  <button
                    type="button"
                    title={isFloorMerged ? "Separar tablero de piso" : "Unir tablero de piso"}
                    aria-pressed={isFloorMerged}
                    aria-label={isFloorMerged ? "Separar tablero de piso" : "Unir tablero de piso"}
                    data-testid="facade-merge-floor"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleMergedDeck(col.id, nextCol.id, 0, 0);
                    }}
                    className={cn(
                      "relative flex size-6 items-center justify-center rounded-full border bg-[#161514] text-[9px] font-bold transition-colors before:absolute before:-inset-x-2.5 before:-inset-y-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
                      isFloorMerged
                        ? "border-[#ffb800] text-[#ffb800]"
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
      <AddAffordance
        title="Agregar columna al final"
        testId="facade-add-column-end"
        onClick={() => addColumn(doc.columns.length)}
        className="mb-[88px] ml-4"
      />
      </div>
    </div>
  );
}
