"use client";

import {
  AlignCenterVertical,
  AlignEndVertical,
  AlignStartVertical,
  ArrowUpDown,
  Columns2,
  Layers,
  PanelBottomDashed,
  PanelLeft,
  PanelLeftDashed,
  PanelRight,
  PanelRightDashed,
  PanelTop,
  PanelTopDashed,
  RectangleVertical,
  Square,
  Rows2,
  Trash2,
  Undo2,
  Unlink,
  Link,
} from "lucide-react";

import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  columnsHaveGap,
  cellFaces,
  canSplitDoors,
  cellFront,
  cellInterior,
  type CellAlign,
  type CellFace,
  type CellFront,
  type CellInterior,
  WIDE_FRONT_MAX_DOORS,
  wideFrontRows,
  wideLeafWidths,
  isKneeBlock,
} from "@/lib/studio/document";
import { blockLeafWidths, blockSlotWidth, boardLabel, boardsOfCell } from "@/lib/studio/geometry";
import { gapsOversizeCm, joinIncludesGaps, joinSize, joinSizeNote } from "@/lib/studio/joins";
import { cn } from "@/lib/utils";
import { useStudioStore } from "@/store/studioStore";

import { MeasureTile } from "./MeasureTile";
import { StepTile } from "./StepTile";

const INTERIORS: { value: CellInterior; label: string }[] = [
  { value: "empty", label: "Vacío" },
  { value: "shelf", label: "Repisas" },
  { value: "drawer", label: "Cajones" },
  { value: "hanging", label: "Colgador" },
];
/**
 * No longer offered. "Divider" built the same boards as Dividir · A lo ancho,
 * and "Appliance" built none, exactly as "Empty". A block saved with one of
 * them still shows it, so old projects stay readable and can be changed.
 */
const RETIRED_INTERIORS: { value: CellInterior; label: string }[] = [
  { value: "divider", label: "División" },
  { value: "appliance", label: "Electrodoméstico" },
];

const FRONTS: { value: CellFront; label: string; Icon: typeof Square }[] = [
  { value: "none", label: "Ninguna", Icon: Square },
  { value: "double", label: "Doble", Icon: Columns2 },
  { value: "left", label: "Izquierda", Icon: PanelLeft },
  { value: "right", label: "Derecha", Icon: PanelRight },
  { value: "flip-up", label: "Abatible", Icon: PanelTop },
  { value: "panel", label: "Panel fijo (no abre)", Icon: RectangleVertical },
];

const FACES: { value: CellFace; label: string; Icon: typeof Square }[] = [
  { value: "left", label: "Costado izquierdo", Icon: PanelLeftDashed },
  { value: "right", label: "Costado derecho", Icon: PanelRightDashed },
  { value: "top", label: "Techo", Icon: PanelTopDashed },
  { value: "bottom", label: "Piso", Icon: PanelBottomDashed },
  { value: "back", label: "Fondo", Icon: Layers },
];

const ALIGNS: { value: CellAlign; label: string; Icon: typeof Square }[] = [
  { value: "left", label: "Izquierda", Icon: AlignStartVertical },
  { value: "center", label: "Centro", Icon: AlignCenterVertical },
  { value: "right", label: "Derecha", Icon: AlignEndVertical },
];

/** Small chain button in a tile: shared measure (off) or the block's own (on). */
function OwnToggle({
  own,
  onToggle,
  shared,
  testId,
}: {
  own: boolean;
  onToggle: () => void;
  /** What the measure follows while it is not the block's own. */
  shared: string;
  testId: string;
}) {
  const title = own
    ? `Medida propia de este bloque. Toca para volver a usar ${shared}.`
    : `Usa ${shared}. Toca para darle una medida propia a este bloque.`;
  return (
    <button
      type="button"
      aria-pressed={own}
      aria-label={title}
      title={title}
      data-testid={testId}
      onClick={onToggle}
      className={cn(
        "-my-2 -mr-2.5 flex size-10 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-[#ffb800]",
        own ? "text-[#ffb800]" : "text-[#8f8a85] hover:text-[#e7e4df]",
      )}
    >
      {own ? <Unlink className="size-4" /> : <Link className="size-4" />}
    </button>
  );
}

function uniq<T>(arr: T[]): T[] {
  return Array.from(new Set(arr));
}

/**
 * What the stack looks like after the action: the block gone with its space
 * kept (empty), the block back (fill), or the space closed (close).
 */
function RemoveGlyph({ kind }: { kind: "empty" | "fill" | "close" }) {
  const stroke = kind === "close" ? "#ffb4ab" : "#ffb800";
  return (
    <svg viewBox="0 0 24 28" className="h-7 w-6 shrink-0" fill="none" aria-hidden>
      {kind === "close" ? (
        <>
          <rect x="3" y="6" width="18" height="8" stroke={stroke} strokeWidth="1.5" />
          <rect x="3" y="14" width="18" height="8" stroke={stroke} strokeWidth="1.5" />
        </>
      ) : (
        <>
          <rect x="3" y="2" width="18" height="8" stroke={stroke} strokeWidth="1.5" />
          <rect
            x="3"
            y="10"
            width="18"
            height="8"
            stroke={stroke}
            strokeWidth="1.5"
            strokeDasharray={kind === "empty" ? "3 2" : undefined}
            fill={kind === "fill" ? stroke : "none"}
            fillOpacity={0.25}
          />
          <rect x="3" y="18" width="18" height="8" stroke={stroke} strokeWidth="1.5" />
        </>
      )}
    </svg>
  );
}

export function SelectionInspector() {
  const doc = useStudioStore((s) => s.doc);
  const selection = useStudioStore((s) => s.selection);
  const patch = useStudioStore((s) => s.patchSelection);
  const setWidth = useStudioStore((s) => s.setSelectionWidth);
  const remove = useStudioStore((s) => s.deleteSelection);
  const addDrawerBand = useStudioStore((s) => s.addDrawerBand);
  const toggleSpanningFront = useStudioStore((s) => s.toggleSpanningFront);
  const setWideFront = useStudioStore((s) => s.setWideFront);
  const removeWideFront = useStudioStore((s) => s.removeWideFront);
  const setBlockDoors = useStudioStore((s) => s.setBlockDoors);
  const toggleOpenJoint = useStudioStore((s) => s.toggleOpenJoint);
  const setJointGaps = useStudioStore((s) => s.setJointGaps);
  const toggleNoCarcass = useStudioStore((s) => s.toggleNoCarcass);
  const toggleCellActive = useStudioStore((s) => s.toggleCellActive);
  const setSubGrid = useStudioStore((s) => s.setSubGrid);
  const setGlobals = useStudioStore((s) => s.setGlobals);
  const toggleRemovedBoard = useStudioStore((s) => s.toggleRemovedBoard);
  const setFace = useStudioStore((s) => s.setSelectionFace);
  const historyTick = useStudioStore((s) => s.historyTick);

  if (selection.length === 0) return null;

  const cells = doc.columns
    .flatMap((c) => c.cells)
    .filter((c) => selection.includes(c.id));
  const cols = doc.columns.filter((c) =>
    c.cells.some((cell) => selection.includes(cell.id)),
  );

  const interiors = uniq(cells.map((c) => cellInterior(c)));
  const fronts = uniq(cells.map((c) => cellFront(c)));
  const heights = uniq(cells.map((c) => c.height));
  const widths = uniq(cols.map((c) => c.width));

  const interiorValue = interiors.length === 1 ? interiors[0] : undefined;
  const frontValue = fronts.length === 1 ? fronts[0] : undefined;
  const heightValue = heights.length === 1 ? heights[0] : undefined;
  const widthValue = widths.length === 1 ? widths[0] : undefined;
  const drawerCounts = uniq(cells.map((c) => c.drawerCount ?? 2));
  const shelfCounts = uniq(cells.map((c) => c.shelfCount ?? 1));
  const dividerCounts = uniq(cells.map((c) => c.dividerCount ?? 1));
  const drawerCountValue = drawerCounts.length === 1 ? drawerCounts[0] : undefined;
  const shelfCountValue = shelfCounts.length === 1 ? shelfCounts[0] : undefined;
  const dividerCountValue = dividerCounts.length === 1 ? dividerCounts[0] : undefined;

  // ── Own size — a block can leave the column width and the piece depth ─────
  const single = cells.length === 1 ? cells[0] : null;
  const canOwn = cells.every((c) => c.active !== false) && cols.every((c) => !c.noCarcass);
  const ownWidth = cells.length > 0 && cells.every((c) => c.width != null);
  const ownDepth = cells.length > 0 && cells.every((c) => c.depth != null);
  const ownWidths = uniq(cells.map((c) => c.width));
  const ownDepths = uniq(cells.map((c) => c.depth));
  const slotWidth = single && canOwn ? blockSlotWidth(doc, single.id) : null;
  const widthShown = ownWidth ? (ownWidths.length === 1 ? ownWidths[0] : undefined) : widthValue;
  const depthShown = ownDepth ? (ownDepths.length === 1 ? ownDepths[0] : undefined) : doc.globals.depth;
  const aligns = uniq(cells.map((c) => c.align ?? "left"));
  const showAlign =
    ownWidth && (slotWidth == null || (single?.width ?? 0) < slotWidth - 0.05);

  // ── Caja — which carcass boards the selected blocks have ──────────────────
  const facesOfSelection = doc.columns.flatMap((col) =>
    col.cells.filter((c) => selection.includes(c.id)).map((c) => cellFaces(col, c)),
  );
  const faceOn = (f: CellFace) => facesOfSelection.length > 0 && facesOfSelection.every((x) => x[f]);
  const frontThicknesses = uniq(cells.map((c) => c.frontSpec?.thickness));

  // ── Pieces of the selected block, each removable by itself ────────────────
  const removed = new Set(doc.globals.removedBoards ?? []);
  const boards = single
    ? boardsOfCell(doc, single.id).filter((b) => b.box.role !== "hanging-bar")
    : [];
  const removedHere = boards.filter((b) => removed.has(b.key)).length;

  // ── Spanning front detection ──────────────────────────────────────────────
  // Eligible when exactly 2 vertically adjacent cells from the same column selected
  const spanEligible = (() => {
    if (cols.length !== 1 || cells.length !== 2) return null;
    const col = cols[0];
    const i0 = col.cells.findIndex((c) => c.id === cells[0].id);
    const i1 = col.cells.findIndex((c) => c.id === cells[1].id);
    if (i0 < 0 || i1 < 0 || Math.abs(i0 - i1) !== 1) return null;
    const bottomIdx = Math.min(i0, i1);
    const topIdx = Math.max(i0, i1);
    return {
      colId: col.id,
      bottomCellId: col.cells[bottomIdx].id,
      topCellId: col.cells[topIdx].id,
    };
  })();
  const spanKey = spanEligible
    ? `${spanEligible.colId}/${spanEligible.bottomCellId}/${spanEligible.topCellId}`
    : null;
  const isSpanning = spanKey ? (doc.globals.spanningFronts ?? []).includes(spanKey) : false;

  // ── Open joint detection ─────────────────────────────────────────────────
  // Eligible when cells from exactly 2 adjacent columns are selected
  const jointEligible = (() => {
    if (cols.length !== 2) return null;
    const ci0 = doc.columns.findIndex((c) => c.id === cols[0].id);
    const ci1 = doc.columns.findIndex((c) => c.id === cols[1].id);
    if (Math.abs(ci0 - ci1) !== 1) return null;
    const leftColId = ci0 < ci1 ? cols[0].id : cols[1].id;
    const rightColId = ci0 < ci1 ? cols[1].id : cols[0].id;
    return { leftColId, rightColId };
  })();
  const jointKey = jointEligible
    ? `${jointEligible.leftColId}:${jointEligible.rightColId}`
    : null;
  const isGrouped = jointKey ? (doc.globals.openJoints ?? []).includes(jointKey) : false;
  const groupNote = jointEligible
    ? joinSizeNote(joinSize(doc, "group", jointEligible.leftColId, jointEligible.rightColId))
    : null;
  // Joined columns with a gap: one body over the gap, or each part on its own.
  const gapChoice =
    jointEligible && isGrouped && columnsHaveGap(doc, jointEligible.leftColId, jointEligible.rightColId)
      ? {
          on: joinIncludesGaps(doc, jointEligible.leftColId, jointEligible.rightColId),
          oversizeCm: gapsOversizeCm(doc, jointEligible.leftColId, jointEligible.rightColId),
        }
      : null;

  // ── No-carcass toggle — applies when exactly one column is selected ───────
  const noCarcassEligible = cols.length === 1 ? cols[0] : null;
  const isNoCarcass = !!(noCarcassEligible?.noCarcass);

  // ── Subgrid active — inside/door controls apply to the whole cell, not sub-cells ──
  const hasActiveSubgrid =
    cells.length === 1 &&
    cells[0].active !== false &&
    ((cells[0].subgrid?.cols ?? 1) > 1 || (cells[0].subgrid?.rows ?? 1) > 1);

  // Doors across columns: shown when every block in hand is under the same set.
  const wideRow =
    wideFrontRows(doc).find((row) => cells.length > 0 && cells.every((c) => row.cells.some((r) => r.id === c.id))) ??
    null;
  // One block with doors of its own: its widths are measured on the piece as built.
  const ownLeaves = wideRow?.cells.length === 1 ? blockLeafWidths(doc, wideRow.cells[0].id) : null;
  const wideLeaves = ownLeaves ?? (wideRow ? wideLeafWidths(wideRow) : []);
  const wideWidth = ownLeaves ? Math.round(ownLeaves.reduce((a, b) => a + b, 0) * 10) / 10 : wideRow?.widthCm ?? 0;
  // Any block that takes a door can have several, split where the user says.
  const canSplit = !wideRow && single != null && canSplitDoors(doc, single.id);

  return (
    <div className="space-y-2">
      {wideRow && (
        <div className="space-y-2 rounded-2xl bg-[#1b1918] p-2" data-testid="wide-front">
          <p className="px-1 text-[13px] text-[#a8a39d]">
            Puertas a lo ancho · {wideWidth.toLocaleString("es")} cm
          </p>
          <div className="grid grid-cols-2 gap-2">
            <StepTile
              label="Puertas"
              value={wideLeaves.length}
              min={1}
              max={WIDE_FRONT_MAX_DOORS}
              onChange={(v) =>
                wideRow.cells.length === 1
                  ? setBlockDoors(wideRow.cells[0].id, v)
                  : setWideFront(wideRow.front.id, { doors: v })
              }
              testId="wide-doors"
            />
            {wideLeaves.length > 1 && (
              <MeasureTile
                label="Primera puerta"
                unit="cm"
                size="md"
                step={0.1}
                min={5}
                value={Math.round(wideLeaves[0] * 10) / 10}
                muted={wideRow.front.first == null}
                testId="wide-first"
                key={`wf-${wideRow.front.id}-${wideLeaves.length}-${wideRow.front.first ?? "eq"}`}
                onChange={(v) => setWideFront(wideRow.front.id, { first: v })}
              />
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="wide-equal"
              disabled={wideRow.front.first == null}
              onClick={() => setWideFront(wideRow.front.id, { first: null })}
              className="h-11 rounded-2xl bg-[#242221] text-sm font-medium text-[#e7e4df] transition-colors hover:bg-[#2f2d2b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800] disabled:opacity-40 disabled:hover:bg-[#242221]"
            >
              Puertas iguales
            </button>
            <button
              type="button"
              data-testid="wide-remove"
              onClick={() => removeWideFront(wideRow.front.id)}
              className="h-11 rounded-2xl bg-[#242221] text-sm font-medium text-[#e7e4df] transition-colors hover:bg-[#2f2d2b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800]"
            >
              {wideRow.cells.length === 1 ? "Una puerta" : "Una puerta por bloque"}
            </button>
          </div>
        </div>
      )}
      {canSplit && single && (
        <div className="rounded-2xl bg-[#1b1918] p-2" data-testid="block-doors">
          <StepTile
            label="Puertas a lo ancho"
            value={1}
            min={1}
            max={WIDE_FRONT_MAX_DOORS}
            onChange={(v) => setBlockDoors(single.id, v)}
            testId="block-doors-count"
          />
        </div>
      )}

      {/* ── Measures of the block: tap a number and type ── */}
      <div className="grid grid-cols-3 gap-2">
        <MeasureTile
          label="Ancho"
          unit="cm"
          size="md"
          min={5}
          value={widthShown}
          muted={!ownWidth}
          testId="block-width"
          key={`w-${selection.join(",")}-${historyTick}`}
          onChange={(v) => (ownWidth ? patch({ width: v }) : setWidth(v))}
          action={
            canOwn ? (
              <OwnToggle
                own={ownWidth}
                shared="el ancho de la columna"
                testId="block-width-own"
                onToggle={() =>
                  patch(
                    ownWidth
                      ? { width: undefined, align: undefined }
                      : { width: slotWidth ?? widthValue ?? cols[0]?.width },
                  )
                }
              />
            ) : undefined
          }
        />
        <MeasureTile
          label="Alto"
          unit="cm"
          size="md"
          min={5}
          value={heightValue}
          testId="block-height"
          key={`h-${selection.join(",")}-${historyTick}`}
          onChange={(v) => patch({ height: v })}
        />
        <MeasureTile
          label="Fondo"
          unit="cm"
          size="md"
          min={5}
          value={depthShown}
          muted={!ownDepth}
          testId="block-depth"
          key={`d-${selection.join(",")}-${historyTick}`}
          onChange={(v) => (ownDepth ? patch({ depth: v }) : setGlobals({ depth: v }))}
          action={
            canOwn ? (
              <OwnToggle
                own={ownDepth}
                shared="el fondo de todo el mueble"
                testId="block-depth-own"
                onToggle={() =>
                  patch({ depth: ownDepth ? undefined : doc.globals.depth })
                }
              />
            ) : undefined
          }
        />
      </div>

      {/* Where a block narrower than its place sits. Only shown when it applies. */}
      {showAlign && (
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Posición del bloque">
          {ALIGNS.map(({ value, label, Icon }) => {
            const on = aligns.length === 1 && aligns[0] === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={on}
                data-testid={`block-align-${value}`}
                onClick={() => patch({ align: value })}
                className={cn(
                  "flex h-11 items-center justify-center gap-1.5 rounded-2xl text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800]",
                  on
                    ? "bg-[#ffb800]/15 text-[#ffb800]"
                    : "bg-[#161514] text-[#a8a39d] hover:text-[#e7e4df]",
                )}
              >
                <Icon className="size-4" />
                {label}
              </button>
            );
          })}
        </div>
      )}

    <div className="rounded-2xl bg-[#161514] p-4">
      <div className="mb-3 text-xs font-semibold text-[#e7e4df]">
        {selection.length} selected
      </div>
      <div className="grid grid-cols-[64px_1fr] items-center gap-x-3 gap-y-2 text-xs">
        {/* Interior type */}
        <label className="text-[#8f8a85]">Interior</label>
        <Select
          // A split block is made of its parts: they stay open, or each one holds drawers.
          value={hasActiveSubgrid ? (interiors[0] === "drawer" ? "drawer" : "empty") : interiorValue}
          onValueChange={(v) => {
            // Under a desk top the knee space stays: drawers go right under the top.
            if (v === "drawer" && cells.length === 1 && isKneeBlock(doc, cells[0].id)) {
              addDrawerBand(cells[0].id);
              return;
            }
            patch({
              interior: v as CellInterior,
              ...(v === "drawer" ? { drawerCount: hasActiveSubgrid ? 1 : 2 } : {}),
              ...(v === "shelf" ? { shelfCount: 1 } : {}),
            });
          }}
        >
          <SelectTrigger className="h-10 border-[#ffb800]" data-testid="block-interior">
            <SelectValue placeholder="mixed" />
          </SelectTrigger>
          <SelectContent>
            {(hasActiveSubgrid
              ? INTERIORS.filter((t) => t.value === "empty" || t.value === "drawer")
              : [...INTERIORS, ...RETIRED_INTERIORS.filter((t) => interiors.includes(t.value))]
            ).map((t) => (
              <SelectItem key={t.value} value={t.value}>
                {t.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Door type */}
        <label className="text-[#8f8a85]">Puerta</label>
        <div
          className={cn("flex gap-1", wideRow && "opacity-40 pointer-events-none")}
          title={wideRow ? "Este bloque lleva puertas a lo ancho" : undefined}
        >
          {FRONTS.map(({ value, label, Icon }) => (
            <button
              key={value}
              type="button"
              title={label}
              aria-label={label}
              aria-pressed={frontValue === value}
              data-testid={`block-front-${value}`}
              onClick={() => patch({ front: value })}
              className={cn(
                "flex flex-1 items-center justify-center rounded-md border min-h-10 py-1.5 transition-colors",
                frontValue === value
                  ? "border-[#ffb800] bg-[#ffb800]/15 text-[#ffb800]"
                  : "border-[#302e2c] text-[#8f8a85] hover:border-[#4a4744] hover:text-[#e7e4df]",
              )}
            >
              <Icon className="size-4" />
            </button>
          ))}
        </div>

        {/* Front thickness — only when the block has a front */}
        {frontValue !== undefined && frontValue !== "none" && (
          <>
            <label className="text-[#8f8a85]">Frente (mm)</label>
            <Input
              type="number"
              inputMode="decimal"
              step={1}
              min={3}
              data-testid="block-front-thickness"
              defaultValue={frontThicknesses.length === 1 ? (frontThicknesses[0] ?? "") : ""}
              placeholder={String(doc.globals.thickness)}
              key={`ft-${selection.join(",")}-${historyTick}`}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                const inset = cells.every((c) => c.frontSpec?.inset) ? { inset: true } : null;
                patch({
                  frontSpec: Number.isNaN(v) || v < 3 ? (inset ?? undefined) : { ...inset, thickness: v },
                });
              }}
            />
          </>
        )}

        {/* Caja — tap a board of the box to take it off or put it back */}
        {canOwn && (
          <>
            <label className="text-[#8f8a85]">Caja</label>
            <div className="flex gap-1" role="group" aria-label="Tableros de la caja">
              {FACES.map(({ value, label, Icon }) => {
                const on = faceOn(value);
                return (
                  <button
                    key={value}
                    type="button"
                    title={on ? `${label}: quitar` : `${label}: poner`}
                    aria-label={label}
                    aria-pressed={on}
                    data-testid={`block-face-${value}`}
                    onClick={() => setFace(value, !on)}
                    className={cn(
                      "flex flex-1 items-center justify-center rounded-md border min-h-10 py-1.5 transition-colors",
                      on
                        ? "border-[#ffb800] bg-[#ffb800]/15 text-[#ffb800]"
                        : "border-dashed border-[#4a4744] text-[#5c5855] hover:text-[#e7e4df]",
                    )}
                  >
                    <Icon className="size-4" />
                  </button>
                );
              })}
            </div>
          </>
        )}

        {/* Drawer count */}
        {interiorValue === "drawer" && (
          <>
            <label className="text-[#8f8a85]">Cajones</label>
            <Input
              type="number"
              step={1}
              min={1}
              defaultValue={drawerCountValue ?? ""}
              placeholder="mixed"
              key={`d-${selection.join(",")}-${historyTick}`}
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                if (!Number.isNaN(v)) patch({ drawerCount: Math.max(1, v) });
              }}
            />
          </>
        )}

        {/* Shelf count */}
        {interiorValue === "shelf" && (
          <>
            <label className="text-[#8f8a85]">Repisas</label>
            <Input
              type="number"
              step={1}
              min={0}
              defaultValue={shelfCountValue ?? ""}
              placeholder="mixed"
              key={`s-${selection.join(",")}-${historyTick}`}
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                if (!Number.isNaN(v)) patch({ shelfCount: Math.max(0, v) });
              }}
            />
          </>
        )}

        {/* Divider count */}
        {interiorValue === "divider" && (
          <>
            <label className="text-[#8f8a85]">Divisiones</label>
            <Input
              type="number"
              step={1}
              min={1}
              defaultValue={dividerCountValue ?? ""}
              placeholder="mixed"
              key={`div-${selection.join(",")}-${historyTick}`}
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                if (!Number.isNaN(v)) patch({ dividerCount: Math.max(1, v) });
              }}
            />
          </>
        )}

        {/* Shared front — only when 2 vertically adjacent cells in same column selected */}
        {spanEligible && (
          <>
            <label className="text-[#8f8a85]">Puerta compartida</label>
            <button
              type="button"
              title={isSpanning ? "Remove shared door" : "Make a single door spanning both cells"}
              onClick={() =>
                toggleSpanningFront(
                  spanEligible.colId,
                  spanEligible.bottomCellId,
                  spanEligible.topCellId,
                )
              }
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-md border min-h-10 py-1.5 text-xs transition-colors",
                isSpanning
                  ? "border-[#ffb800] bg-[#ffb800]/15 text-[#ffb800]"
                  : "border-[#302e2c] text-[#8f8a85] hover:border-[#4a4744] hover:text-[#e7e4df]",
              )}
            >
              <ArrowUpDown className="size-3.5" />
              {isSpanning ? "Compartida" : "Compartir"}
            </button>
          </>
        )}

        {/* Group / open joint — only when cells from 2 adjacent columns selected */}
        {jointEligible && (
          <>
            <label className="text-[#8f8a85]">Columnas</label>
            <button
              type="button"
              title={
                groupNote ??
                (isGrouped
                  ? "Separar — cada columna vuelve a tener su piso, techo y fondo"
                  : "Unir en un cuerpo — un piso, un techo y un fondo para las dos columnas")
              }
              disabled={!isGrouped && groupNote != null}
              data-testid="inspector-group"
              onClick={() =>
                toggleOpenJoint(jointEligible.leftColId, jointEligible.rightColId)
              }
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-md border min-h-10 py-1.5 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                isGrouped && groupNote
                  ? "border-[#f87171] bg-[#f87171]/10 text-[#f87171]"
                  : isGrouped
                    ? "border-[#ffb800] bg-[#ffb800]/15 text-[#ffb800]"
                    : "border-[#302e2c] text-[#8f8a85] hover:border-[#4a4744] hover:text-[#e7e4df]",
              )}
            >
              {isGrouped ? <Unlink className="size-3.5" /> : <Link className="size-3.5" />}
              {isGrouped ? "Separar" : "Un cuerpo"}
            </button>
            {groupNote && (
              <p className="col-span-2 text-[12px] leading-snug text-[#f2a987]" data-testid="inspector-group-note">
                {groupNote}
              </p>
            )}
            {gapChoice && (
              <>
                <label className="text-[#8f8a85]">Huecos</label>
                <button
                  type="button"
                  aria-pressed={gapChoice.on}
                  data-testid="inspector-joint-gaps"
                  disabled={!gapChoice.on && gapChoice.oversizeCm != null}
                  title={
                    !gapChoice.on && gapChoice.oversizeCm != null
                      ? `Con los huecos el fondo mediría ${gapChoice.oversizeCm} cm: no cabe en la plancha.`
                      : gapChoice.on
                        ? "Un solo cuerpo: un fondo cubre también los huecos. Toca para unir cada parte por separado."
                        : "Cada parte se une por separado y los huecos quedan abiertos. Toca para unir también los huecos."
                  }
                  onClick={() => setJointGaps(jointEligible.leftColId, jointEligible.rightColId, !gapChoice.on)}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-md border min-h-10 py-1.5 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                    gapChoice.on
                      ? "border-[#ffb800] bg-[#ffb800]/15 text-[#ffb800]"
                      : "border-[#302e2c] text-[#8f8a85] hover:border-[#4a4744] hover:text-[#e7e4df]",
                  )}
                >
                  {gapChoice.on ? "Incluidos" : "Por partes"}
                </button>
              </>
            )}
          </>
        )}

        {/* The "sin carcasa" option is gone. A column saved without its box
            keeps working and can get the box back; that is all. */}
        {noCarcassEligible && isNoCarcass && (
          <>
            <label className="text-[#8f8a85]">Carcasa</label>
            <button
              type="button"
              title="Agregar piso, techo, costados y fondo a esta columna"
              data-testid="block-restore-carcass"
              onClick={() => toggleNoCarcass(noCarcassEligible.id)}
              className="flex items-center justify-center gap-1.5 rounded-md border border-[#ffb800] bg-[#ffb800]/15 min-h-10 py-1.5 text-xs text-[#ffb800] transition-colors"
            >
              <Layers className="size-3.5" />
              Volver a poner carcasa
            </button>
          </>
        )}

      </div>

      {/* ── Split the block into parts. A tap on a part in the drawing empties it. ── */}
      {cells.length === 1 && cells[0].active !== false && (
        <div className="mt-3 border-t border-[#2b2928] pt-3">
          <div className="mb-2 text-[13px] text-[#a8a39d]">Dividir</div>
          <div className="grid grid-cols-2 gap-2">
            <StepTile
              label="A lo ancho"
              icon={<Columns2 className="size-3.5 shrink-0" />}
              value={cells[0].subgrid?.cols ?? 1}
              onChange={(c) => setSubGrid(cells[0].id, c, cells[0].subgrid?.rows ?? 1)}
              testId="block-split-cols"
            />
            <StepTile
              label="A lo alto"
              icon={<Rows2 className="size-3.5 shrink-0" />}
              value={cells[0].subgrid?.rows ?? 1}
              onChange={(r) => setSubGrid(cells[0].id, cells[0].subgrid?.cols ?? 1, r)}
              testId="block-split-rows"
            />
          </div>
          {hasActiveSubgrid && (
            <p className="mt-2 text-xs leading-5 text-[#a8a39d]" data-testid="block-split-hint">
              Toca una parte en el dibujo para dejarla hueca o volver a llenarla.
            </p>
          )}
        </div>
      )}

      {/* ── Pieces — remove one board without touching the rest ── */}
      {single && boards.length > 0 && (
        <details className="mt-3 border-t border-[#2b2928] pt-3" data-testid="block-boards">
          <summary className="flex min-h-9 cursor-pointer items-center justify-between text-xs text-[#a8a39d] select-none">
            <span>Piezas ({boards.length})</span>
            {removedHere > 0 && (
              <span className="text-[#ffb800]">
                {removedHere} {removedHere === 1 ? "quitada" : "quitadas"}
              </span>
            )}
          </summary>
          <ul className="mt-1 space-y-0.5">
            {boards.map(({ box, key, shared }) => {
              const gone = removed.has(key);
              return (
                <li key={key}>
                  <button
                    type="button"
                    aria-pressed={gone}
                    data-testid="block-board"
                    title={gone ? "Volver a poner esta pieza" : "Quitar solo esta pieza"}
                    onClick={() => toggleRemovedBoard(key)}
                    className="flex min-h-10 w-full items-center justify-between gap-2 rounded-md px-2 text-left text-xs transition-colors hover:bg-[#242221] focus-visible:outline-2 focus-visible:outline-[#ffb800]"
                  >
                    <span className={cn(gone ? "text-[#8f8a85] line-through" : "text-[#e7e4df]")}>
                      {boardLabel(box)}
                      {shared && <span className="ml-1.5 text-[#8f8a85] no-underline">· compartida</span>}
                    </span>
                    {gone ? (
                      <Undo2 className="size-3.5 shrink-0 text-[#ffb800]" />
                    ) : (
                      <Trash2 className="size-3.5 shrink-0 text-[#8f8a85]" />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </details>
      )}

      {/* ── Remove the block. Each button draws what is left afterwards. ── */}
      <div className={cn("mt-3 grid gap-2", single ? "grid-cols-2" : "grid-cols-1")}>
        {single && (
          <button
            type="button"
            data-testid="block-void"
            aria-pressed={single.active === false}
            onClick={() => toggleCellActive(single.id)}
            className="flex min-h-14 items-center gap-3 rounded-2xl bg-[#242221] px-3.5 py-2 text-left transition-colors hover:bg-[#2f2d2b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800]"
          >
            <RemoveGlyph kind={single.active === false ? "fill" : "empty"} />
            <span className="min-w-0">
              <span className="block text-sm font-medium text-[#e7e4df]">
                {single.active === false ? "Rellenar" : "Hueco"}
              </span>
              <span className="block text-xs leading-4 text-[#a8a39d]">
                {single.active === false ? "Vuelve el bloque" : "El espacio queda"}
              </span>
            </span>
          </button>
        )}
        <button
          type="button"
          data-testid="block-delete"
          onClick={remove}
          className="flex min-h-14 items-center gap-3 rounded-2xl bg-[#3a1512] px-3.5 py-2 text-left transition-colors hover:bg-[#4a1a16] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800]"
        >
          <RemoveGlyph kind="close" />
          <span className="min-w-0">
            <span className="block text-sm font-medium text-[#ffd9d4]">Eliminar</span>
            <span className="block text-xs leading-4 text-[#e8a9a2]">El espacio se cierra</span>
          </span>
        </button>
      </div>
    </div>
    </div>
  );
}
