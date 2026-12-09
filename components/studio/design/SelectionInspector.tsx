"use client";

import {
  AlignCenterVertical,
  AlignEndVertical,
  AlignStartVertical,
  ArrowUpDown,
  Columns2,
  Grid2X2,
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
  SquareDashed,
  Trash2,
  Undo2,
  Unlink,
  Link,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  cellFaces,
  cellFront,
  cellInterior,
  type CellAlign,
  type CellFace,
  type CellFront,
  type CellInterior,
} from "@/lib/studio/document";
import { blockSlotWidth, boardLabel, boardsOfCell } from "@/lib/studio/geometry";
import { cn } from "@/lib/utils";
import { useStudioStore } from "@/store/studioStore";

import { MeasureTile } from "./MeasureTile";

const INTERIORS: { value: CellInterior; label: string }[] = [
  { value: "empty", label: "Empty" },
  { value: "shelf", label: "Shelves" },
  { value: "drawer", label: "Drawers" },
  { value: "hanging", label: "Hanging" },
  { value: "divider", label: "Divider" },
  { value: "appliance", label: "Appliance" },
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

export function SelectionInspector() {
  const doc = useStudioStore((s) => s.doc);
  const selection = useStudioStore((s) => s.selection);
  const patch = useStudioStore((s) => s.patchSelection);
  const setWidth = useStudioStore((s) => s.setSelectionWidth);
  const remove = useStudioStore((s) => s.deleteSelection);
  const toggleSpanningFront = useStudioStore((s) => s.toggleSpanningFront);
  const toggleOpenJoint = useStudioStore((s) => s.toggleOpenJoint);
  const toggleNoCarcass = useStudioStore((s) => s.toggleNoCarcass);
  const toggleCellActive = useStudioStore((s) => s.toggleCellActive);
  const setSubGrid = useStudioStore((s) => s.setSubGrid);
  const setGlobals = useStudioStore((s) => s.setGlobals);
  const toggleRemovedBoard = useStudioStore((s) => s.toggleRemovedBoard);
  const setFace = useStudioStore((s) => s.setSelectionFace);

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

  // ── No-carcass toggle — applies when exactly one column is selected ───────
  const noCarcassEligible = cols.length === 1 ? cols[0] : null;
  const isNoCarcass = !!(noCarcassEligible?.noCarcass);

  // ── Subgrid active — inside/door controls apply to the whole cell, not sub-cells ──
  const hasActiveSubgrid =
    cells.length === 1 &&
    cells[0].active !== false &&
    ((cells[0].subgrid?.cols ?? 1) > 1 || (cells[0].subgrid?.rows ?? 1) > 1);

  return (
    <div className="space-y-2">
      {/* ── Measures of the block: tap a number and type ── */}
      <div className="grid grid-cols-3 gap-2">
        <MeasureTile
          label="Width"
          unit="cm"
          size="md"
          min={5}
          value={widthShown}
          muted={!ownWidth}
          testId="block-width"
          key={`w-${selection.join(",")}`}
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
          label="Height"
          unit="cm"
          size="md"
          min={5}
          value={heightValue}
          testId="block-height"
          key={`h-${selection.join(",")}`}
          onChange={(v) => patch({ height: v })}
        />
        <MeasureTile
          label="Depth"
          unit="cm"
          size="md"
          min={5}
          value={depthShown}
          muted={!ownDepth}
          testId="block-depth"
          key={`d-${selection.join(",")}`}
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

    <div className="max-h-[32vh] overflow-y-auto rounded-2xl bg-[#161514] p-4">
      <div className="mb-3 text-xs font-semibold text-[#e7e4df]">
        {selection.length} selected
      </div>
      <div className="grid grid-cols-[64px_1fr] items-center gap-x-3 gap-y-2 text-xs">
        {/* Interior type */}
        <label className={cn("text-[#8f8a85]", hasActiveSubgrid && "opacity-40")}>Inside</label>
        <Select
          value={interiorValue}
          onValueChange={(v) =>
            patch({
              interior: v as CellInterior,
              ...(v === "drawer" ? { drawerCount: 2 } : {}),
              ...(v === "shelf" ? { shelfCount: 1 } : {}),
              ...(v === "divider" ? { dividerCount: 1 } : {}),
            })
          }
          disabled={hasActiveSubgrid}
        >
          <SelectTrigger className={cn("border-[#ffb800]", hasActiveSubgrid && "opacity-40 cursor-not-allowed")}>
            <SelectValue placeholder="mixed" />
          </SelectTrigger>
          <SelectContent>
            {INTERIORS.map((t) => (
              <SelectItem key={t.value} value={t.value}>
                {t.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Door type */}
        <label className={cn("text-[#8f8a85]", hasActiveSubgrid && "opacity-40")}>Door</label>
        <div className={cn("flex gap-1", hasActiveSubgrid && "opacity-40 pointer-events-none")}>
          {FRONTS.map(({ value, label, Icon }) => (
            <button
              key={value}
              type="button"
              title={label}
              aria-label={label}
              aria-pressed={frontValue === value}
              onClick={() => patch({ front: value })}
              className={cn(
                "flex flex-1 items-center justify-center rounded-md border py-1.5 transition-colors",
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
            <label className="text-[#8f8a85]">Front mm</label>
            <Input
              type="number"
              inputMode="decimal"
              step={1}
              min={3}
              data-testid="block-front-thickness"
              defaultValue={frontThicknesses.length === 1 ? (frontThicknesses[0] ?? "") : ""}
              placeholder={String(doc.globals.thickness)}
              key={`ft-${selection.join(",")}`}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                patch({ frontSpec: Number.isNaN(v) || v < 3 ? undefined : { thickness: v } });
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
                      "flex flex-1 items-center justify-center rounded-md border py-1.5 transition-colors",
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
            <label className="text-[#8f8a85]">Drawers</label>
            <Input
              type="number"
              step={1}
              min={1}
              defaultValue={drawerCountValue ?? ""}
              placeholder="mixed"
              key={`d-${selection.join(",")}`}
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
            <label className="text-[#8f8a85]">Shelves</label>
            <Input
              type="number"
              step={1}
              min={0}
              defaultValue={shelfCountValue ?? ""}
              placeholder="mixed"
              key={`s-${selection.join(",")}`}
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
            <label className="text-[#8f8a85]">Dividers</label>
            <Input
              type="number"
              step={1}
              min={1}
              defaultValue={dividerCountValue ?? ""}
              placeholder="mixed"
              key={`div-${selection.join(",")}`}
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
            <label className="text-[#8f8a85]">Shared door</label>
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
                "flex items-center justify-center gap-1.5 rounded-md border py-1.5 text-xs transition-colors",
                isSpanning
                  ? "border-[#ffb800] bg-[#ffb800]/15 text-[#ffb800]"
                  : "border-[#302e2c] text-[#8f8a85] hover:border-[#4a4744] hover:text-[#e7e4df]",
              )}
            >
              <ArrowUpDown className="size-3.5" />
              {isSpanning ? "Shared" : "Share"}
            </button>
          </>
        )}

        {/* Group / open joint — only when cells from 2 adjacent columns selected */}
        {jointEligible && (
          <>
            <label className="text-[#8f8a85]">Columns</label>
            <button
              type="button"
              title={
                isGrouped
                  ? "Desagrupar — restaurar piso, techo y fondo individuales"
                  : "Agrupar — une piso, techo y fondo (el separador lateral se mantiene)"
              }
              onClick={() =>
                toggleOpenJoint(jointEligible.leftColId, jointEligible.rightColId)
              }
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-md border py-1.5 text-xs transition-colors",
                isGrouped
                  ? "border-[#ffb800] bg-[#ffb800]/15 text-[#ffb800]"
                  : "border-[#302e2c] text-[#8f8a85] hover:border-[#4a4744] hover:text-[#e7e4df]",
              )}
            >
              {isGrouped ? <Unlink className="size-3.5" /> : <Link className="size-3.5" />}
              {isGrouped ? "Ungroup" : "Group"}
            </button>
          </>
        )}

        {/* No-carcass — only drawers, no surrounding box — available for a single selected column */}
        {noCarcassEligible && (
          <>
            <label className="text-[#8f8a85]">Carcass</label>
            <button
              type="button"
              title={
                isNoCarcass
                  ? "Restaurar carcasa — agregar piso, techo, costados y fondo"
                  : "Sin carcasa — solo cajones sin caja contenedora"
              }
              onClick={() => toggleNoCarcass(noCarcassEligible.id)}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-md border py-1.5 text-xs transition-colors",
                isNoCarcass
                  ? "border-[#ffb800] bg-[#ffb800]/15 text-[#ffb800]"
                  : "border-[#302e2c] text-[#8f8a85] hover:border-[#4a4744] hover:text-[#e7e4df]",
              )}
            >
              <Layers className="size-3.5" />
              {isNoCarcass ? "Sin carcasa" : "Con carcasa"}
            </button>
          </>
        )}

      </div>

      {/* ── Shape section — subgrid, single active cell only ── */}
      {cells.length === 1 && cells[0].active !== false && (
        <div className="mt-3 border-t border-[#2b2928] pt-3">
          <div className="mb-2 text-[10px] uppercase tracking-wide text-[#8f8a85]">Shape</div>
          <div className="flex items-center gap-2">
            {/* Subgrid dimensions */}
            {(
              <div className="flex items-center gap-1 text-xs text-[#8f8a85]">
                <Grid2X2 className="size-3.5 shrink-0" />
                <Input
                  type="number"
                  min={1}
                  max={9}
                  title="Columnas subgrid"
                  placeholder="C"
                  defaultValue={cells[0].subgrid?.cols ?? 1}
                  key={`sg-cols-${cells[0].id}`}
                  className="h-7 w-12 px-1 text-center text-xs"
                  onChange={(e) => {
                    const c = Math.max(1, Math.min(9, parseInt(e.target.value, 10) || 1));
                    const r = cells[0].subgrid?.rows ?? 1;
                    setSubGrid(cells[0].id, c, r);
                  }}
                />
                <span>×</span>
                <Input
                  type="number"
                  min={1}
                  max={9}
                  title="Filas subgrid"
                  placeholder="F"
                  defaultValue={cells[0].subgrid?.rows ?? 1}
                  key={`sg-rows-${cells[0].id}`}
                  className="h-7 w-12 px-1 text-center text-xs"
                  onChange={(e) => {
                    const c = cells[0].subgrid?.cols ?? 1;
                    const r = Math.max(1, Math.min(9, parseInt(e.target.value, 10) || 1));
                    setSubGrid(cells[0].id, c, r);
                  }}
                />
              </div>
            )}
          </div>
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

      {/* ── Remove the block: leave its place empty, or close the gap ── */}
      <div className={cn("mt-3 grid gap-2", single ? "grid-cols-2" : "grid-cols-1")}>
        {single && (
          <Button
            variant="outline"
            data-testid="block-void"
            aria-pressed={single.active === false}
            title={
              single.active === false
                ? "Volver a llenar este espacio"
                : "Quitar el bloque y dejar su espacio vacío. Lo demás no se mueve."
            }
            onClick={() => toggleCellActive(single.id)}
          >
            <SquareDashed className="size-3.5" />
            {single.active === false ? "Rellenar hueco" : "Dejar hueco"}
          </Button>
        )}
        <Button
          variant="destructive"
          data-testid="block-delete"
          title="Eliminar el bloque y cerrar el espacio"
          onClick={remove}
        >
          <Trash2 className="size-3.5" />
          Eliminar
        </Button>
      </div>
    </div>
    </div>
  );
}
