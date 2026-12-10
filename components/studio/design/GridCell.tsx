"use client";

import { useMemo } from "react";

import {
  cellFront,
  cellInterior,
  isIndependentCell,
  type StudioCell,
} from "@/lib/studio/document";
import { cn } from "@/lib/utils";
import { designColors, inkOn, visibleOnDark } from "@/lib/studio/materials";
import { useStudioStore, type ColorMode } from "@/store/studioStore";

export interface FacadePalette {
  /** Uprights and decks. */
  frame: string;
  /** Solid door and drawer fronts. */
  front: string;
  /** Handle dots on a front. */
  knob: string;
  /** Thin interior lines (shelves, rails, open-compartment outline). */
  line: string;
}

export const FACADE_PALETTES: Record<ColorMode, FacadePalette> = {
  colored: { frame: "#ffb800", front: "#ffb800", knob: "#161514", line: "#ffb800" },
  uncolored: { frame: "#d7d2c8", front: "#d7d2c8", knob: "#2a2723", line: "#8f8a85" },
};

/**
 * The colors of the front drawing. In the material look, a project with chosen
 * melamine is drawn in it: carcass in the body color, fronts in theirs.
 */
export function useFacadePalette(): FacadePalette {
  const colorMode = useStudioStore((s) => s.colorMode);
  const materials = useStudioStore((s) => s.doc.materials);
  return useMemo(() => {
    const base = FACADE_PALETTES[colorMode];
    const colors = colorMode === "uncolored" ? designColors(materials) : null;
    if (!colors) return base;
    const front = visibleOnDark(colors.group("fronts"));
    return { frame: visibleOnDark(colors.group("body")), front, knob: inkOn(front), line: base.line };
  }, [colorMode, materials]);
}

export const DECK_PX = 3;

/** Height of a cell on screen for the current drawing scale. */
export function cellPx(heightCm: number, pxPerCm: number): number {
  return Math.max(22, Math.round(heightCm * pxPerCm));
}

function Knob({ color, className }: { color: string; className?: string }) {
  return (
    <span
      className={cn("absolute size-1.5 rounded-full", className)}
      style={{ background: color }}
    />
  );
}

export function GridCell({
  cell,
  selected,
  onSelect,
  hideFront,
  deckAbove = true,
  onToggleSubGridCell,
  widthPx,
  pxPerCm,
}: {
  cell: StudioCell;
  selected: boolean;
  onSelect: (id: string, additive: boolean) => void;
  hideFront?: boolean;
  /** False when the board above this block is switched off. */
  deckAbove?: boolean;
  onToggleSubGridCell?: (cellId: string, row: number, col: number) => void;
  widthPx: number;
  pxPerCm: number;
}) {
  const pal = useFacadePalette();
  const isVoid = cell.active === false;
  const drawerCount = Math.max(1, cell.drawerCount ?? 1);
  const shelfCount = Math.max(1, cell.shelfCount ?? 1);
  const dividerCount = Math.max(1, cell.dividerCount ?? 1);
  const interior = cellInterior(cell);
  const front = cellFront(cell);
  const showFront = !isVoid && !cell.subgrid && !hideFront && front !== "none";
  const showInterior = !isVoid && !cell.subgrid;
  // A block with its own size: outline its real footprint inside the column.
  // A block that lost a board of its box is not outlined as a closed box.
  const openBox = (["left", "right", "top", "bottom"] as const).some(
    (f) => cell.faces?.[f] === false,
  );
  const own = isIndependentCell(cell);
  const ownFrac =
    own && cell.width != null && widthPx > 0
      ? Math.min(1, Math.max(0.1, (cell.width * pxPerCm) / widthPx))
      : 1;
  const ownLeft =
    cell.align === "right" ? 1 - ownFrac : cell.align === "center" ? (1 - ownFrac) / 2 : 0;
  const ownLabel = [
    cell.width != null ? `${cell.width} an` : null,
    cell.depth != null ? `${cell.depth} fo` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  // Interior palette: dark lines over the door when there is one.
  const ip: FacadePalette = showFront
    ? { ...pal, line: pal.knob, front: "transparent" }
    : pal;

  // A split block holds one button per part, and a button cannot sit inside
  // a button: the block itself is then a div that behaves like one.
  const split = !isVoid && cell.subgrid != null;
  const Block = split ? "div" : "button";

  return (
    <Block
      {...(split
        ? {
            role: "button",
            tabIndex: 0,
            onKeyDown: (e: React.KeyboardEvent) => {
              if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
              e.preventDefault();
              onSelect(cell.id, e.shiftKey || e.metaKey || e.ctrlKey);
            },
          }
        : { type: "button" as const })}
      data-testid="facade-cell"
      aria-pressed={selected}
      aria-label={`${isVoid ? "Hueco" : "Sección"} de ${cell.height} cm`}
      onClick={(e: React.MouseEvent) => {
        e.stopPropagation();
        onSelect(cell.id, e.shiftKey || e.metaKey || e.ctrlKey);
      }}
      style={{
        height: cellPx(cell.height, pxPerCm),
        width: widthPx,
        // The top edge of every cell is the deck above it.
        borderTop: isVoid
          ? `${DECK_PX}px dashed #4a4744`
          : `${DECK_PX}px solid ${deckAbove ? pal.frame : "transparent"}`,
      }}
      className={cn(
        "relative block shrink-0 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
        selected
          ? "z-10 bg-white/10 outline-2 outline-offset-2 outline-white"
          : "hover:bg-white/[0.05]",
      )}
    >
      {/* ── Own-size block: footprint outline and its measures ── */}
      {own && (
        <>
          <span
            aria-hidden
            data-testid="facade-cell-own"
            className="pointer-events-none absolute inset-y-0 z-[1] border-2 border-dashed"
            style={{
              left: `${ownLeft * 100}%`,
              width: `${ownFrac * 100}%`,
              borderColor: pal.frame,
            }}
          />
          <span className="pointer-events-none absolute top-1 left-1 z-[2] rounded bg-black/70 px-1 py-px text-[9px] leading-tight font-medium text-white">
            {ownLabel}
          </span>
        </>
      )}

      {/* ── Void indicator ── */}
      {isVoid && (
        <svg
          className="absolute inset-0 h-full w-full opacity-25"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <pattern id="void-hatch" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="6" stroke="#8f8a85" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#void-hatch)" />
        </svg>
      )}

      {/* ── Subgrid overlay ── */}
      {!isVoid && cell.subgrid && (
        <div
          className="absolute inset-0 grid"
          style={{
            gridTemplateColumns: `repeat(${cell.subgrid.cols}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${cell.subgrid.rows}, minmax(0, 1fr))`,
          }}
        >
          {cell.subgrid.cells.map((sc) => {
            const scInactive = sc.active === false;
            return (
              <button
                key={sc.id}
                type="button"
                data-testid="facade-subcell"
                title={scInactive ? "Llenar esta parte" : "Dejar hueca esta parte"}
                aria-label={scInactive ? "Llenar esta parte" : "Dejar hueca esta parte"}
                aria-pressed={!scInactive}
                onClick={(e) => {
                  e.stopPropagation();
                  // Keep the parent cell selected so the inspector (subgrid /
                  // void / delete controls) stays available, then toggle the
                  // subcell active state.
                  onSelect(cell.id, e.shiftKey || e.metaKey || e.ctrlKey);
                  onToggleSubGridCell?.(cell.id, sc.row, sc.col);
                }}
                className={cn(
                  "relative border transition-colors hover:border-[#ffb800]/60",
                  scInactive
                    ? "border-[#3a3735] bg-[#151413]"
                    : "border-[#ffb800]/35 bg-transparent hover:bg-[#ffb800]/5",
                )}
              >
                {/* Each filled part holds its own drawers. */}
                {!scInactive && interior === "drawer" && (
                  <span className="pointer-events-none absolute inset-x-0.5 inset-y-1 flex flex-col-reverse gap-0.5">
                    {Array.from({ length: drawerCount }).map((_, i) => (
                      <span key={i} className="relative min-h-0 flex-1" style={{ background: pal.front }}>
                        <span className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 gap-1.5">
                          <span className="size-1 rounded-full" style={{ background: pal.knob }} />
                          <span className="size-1 rounded-full" style={{ background: pal.knob }} />
                        </span>
                      </span>
                    ))}
                  </span>
                )}
                {/* A door on a split block: one leaf per part across. */}
                {!scInactive && interior !== "drawer" && !hideFront && front !== "none" && (
                  <span
                    className="pointer-events-none absolute inset-x-0.5 inset-y-1"
                    style={{ background: pal.front, opacity: 0.9 }}
                  >
                    {front === "double" && (
                      <Knob
                        color={pal.knob}
                        className={cn("top-1/2 -translate-y-1/2", sc.col % 2 === 0 ? "right-1.5" : "left-1.5")}
                      />
                    )}
                  </span>
                )}
                {scInactive && (
                  <svg className="absolute inset-0 h-full w-full opacity-25" xmlns="http://www.w3.org/2000/svg">
                    <defs>
                      <pattern id={`sg-hatch-${sc.id}`} patternUnits="userSpaceOnUse" width="4" height="4" patternTransform="rotate(45)">
                        <line x1="0" y1="0" x2="0" y2="4" stroke="#8f8a85" strokeWidth="0.8" />
                      </pattern>
                    </defs>
                    <rect width="100%" height="100%" fill={`url(#sg-hatch-${sc.id})`} />
                  </svg>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* ── Front door: solid, covering the compartment ── */}
      {showFront && front === "double" && (
        <span className="absolute inset-x-0 inset-y-1.5 grid grid-cols-2 gap-1">
          <span className="relative" style={{ background: pal.front }}>
            <Knob color={pal.knob} className="right-2 top-1/2 -translate-y-1/2" />
          </span>
          <span className="relative" style={{ background: pal.front }}>
            <Knob color={pal.knob} className="left-2 top-1/2 -translate-y-1/2" />
          </span>
        </span>
      )}
      {showFront && front !== "double" && (
        <span className="absolute inset-x-0 inset-y-1.5" style={{ background: pal.front }}>
          {front === "left" && (
            <Knob color={pal.knob} className="right-2 top-1/2 -translate-y-1/2" />
          )}
          {front === "right" && (
            <Knob color={pal.knob} className="left-2 top-1/2 -translate-y-1/2" />
          )}
          {front === "flip-up" && (
            <Knob color={pal.knob} className="bottom-2 left-1/2 -translate-x-1/2" />
          )}
        </span>
      )}
      {/* ── Interior. Behind a door it is drawn on top as a faint dark hint,
          so the front stays solid but you still see what is inside. ── */}
      {showInterior && (
        <div style={{ opacity: showFront ? 0.3 : 1 }}>
          {interior === "drawer" && (
            <div className="absolute inset-x-0 inset-y-1.5 flex flex-col-reverse gap-1">
              {Array.from({ length: drawerCount }).map((_, i) => (
                <div
                  key={i}
                  className="relative min-h-0 flex-1"
                  style={{ background: ip.front }}
                >
                  <span className="absolute left-1/2 top-[38%] flex -translate-x-1/2 gap-2">
                    <span className="size-1.5 rounded-full" style={{ background: ip.knob }} />
                    <span className="size-1.5 rounded-full" style={{ background: ip.knob }} />
                  </span>
                </div>
              ))}
            </div>
          )}

          {interior !== "drawer" && !openBox && (
            // Open compartment: a thin outline, like a box seen from the front.
            <div
              className="absolute inset-x-0 inset-y-1.5 border-[1.5px]"
              style={{ borderColor: ip.line, opacity: 0.9 }}
            />
          )}

          {interior === "shelf" && (
            <div className="absolute inset-x-0 inset-y-1.5 flex flex-col justify-evenly">
              {Array.from({ length: shelfCount }).map((_, i) => (
                <span key={i} className="h-0.5" style={{ background: ip.line }} />
              ))}
            </div>
          )}

          {interior === "hanging" && (
            <div className="absolute inset-x-2 inset-y-3 flex flex-col">
              <div className="h-1 rounded-full" style={{ background: ip.line }} />
              <div className="flex flex-1 items-start justify-evenly px-1 pt-1">
                {Array.from({ length: Math.max(3, Math.floor(cell.height / 10)) }).map((_, i) => (
                  <div
                    key={i}
                    className="w-0.5 rounded-b"
                    style={{ background: ip.line, height: "42%", opacity: 0.65 }}
                  />
                ))}
              </div>
            </div>
          )}

          {interior === "divider" && (
            <div className="absolute inset-x-0 inset-y-1.5 flex items-stretch justify-evenly">
              {Array.from({ length: dividerCount }).map((_, i) => (
                <div key={i} className="w-0.5 self-stretch" style={{ background: ip.line }} />
              ))}
            </div>
          )}

          {interior === "appliance" && (
            <div
              className="absolute inset-3 rounded border-2 border-dashed"
              style={{ borderColor: ip.line, opacity: 0.6 }}
            />
          )}
        </div>
      )}

    </Block>
  );
}
