"use client";

import { ChevronDown, Minus, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";

import { Swatch, SheetPicker } from "@/components/studio/materials/SheetPicker";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { StockSheet } from "@/lib/domain/types";
import type { Banding, PlanPart } from "@/lib/studio/cutplan";
import type { PanelRoleStudio } from "@/lib/studio/despiece";
import type { ManualPanel, MaterialGroup } from "@/lib/studio/document";
import {
  MATERIAL_GROUPS,
  melamineColor,
  shortSheetName,
  type SheetRef,
} from "@/lib/studio/materials";
import { cn } from "@/lib/utils";

export const fmt = (v: number) => String(Number(v.toFixed(1)));

const EDGE_LABEL: Record<keyof Banding, string> = {
  top: "Canto arriba",
  bottom: "Canto abajo",
  left: "Canto izquierdo",
  right: "Canto derecho",
};

/** The four edges of a part: tap one to band it. */
/** The banded edges of a part, drawn as a square with lit sides. */
function BandingPreview({ banding, size }: { banding: Banding; size: "sm" | "lg" }) {
  const t = size === "sm" ? "5px" : "8px";
  const side = (name: keyof Banding, cls: string) => (
    <span className={cn("absolute rounded-full", cls, banding[name] ? "bg-[#ffb800]" : "bg-[#3a3735]")} style={name === "top" || name === "bottom" ? { height: t } : { width: t }} />
  );
  return (
    <span className={cn("relative block shrink-0", size === "sm" ? "size-7" : "size-10")} aria-hidden>
      {side("top", "inset-x-1 top-0")}
      {side("bottom", "inset-x-1 bottom-0")}
      {side("left", "inset-y-1 left-0")}
      {side("right", "inset-y-1 right-0")}
      <span className={cn("absolute rounded-[3px] bg-[#2a2827]", size === "sm" ? "inset-[8px]" : "inset-[12px]")} />
    </span>
  );
}

/**
 * Which edges of a part get edge band. The square in the row shows them; a tap
 * opens big edges to switch, so each one is easy to hit on a phone.
 */
export function BandingToggle({
  banding,
  onChange,
  testId,
}: {
  banding: Banding;
  onChange?: (b: Banding) => void;
  testId: string;
}) {
  const on = (Object.keys(EDGE_LABEL) as (keyof Banding)[]).filter((k) => banding[k]);
  const summary = on.length === 0 ? "Sin canto" : on.length === 4 ? "Canto en los cuatro lados" : on.map((k) => EDGE_LABEL[k].toLowerCase()).join(", ");
  if (!onChange) {
    return (
      <span className="flex size-11 shrink-0 items-center justify-center" data-testid={testId} title={summary}>
        <BandingPreview banding={banding} size="sm" />
      </span>
    );
  }
  const edge = (name: keyof Banding, cls: string, bar: string) => (
    <button
      type="button"
      aria-label={EDGE_LABEL[name]}
      aria-pressed={banding[name]}
      data-testid={`${testId}-${name}`}
      onClick={() => onChange({ ...banding, [name]: !banding[name] })}
      className={cn("absolute flex items-center justify-center rounded-lg hover:bg-[#262423] focus-visible:outline-2 focus-visible:outline-[#ffb800]", cls)}
    >
      <span className={cn("rounded-full transition-colors", bar, banding[name] ? "bg-[#ffb800]" : "bg-[#4a4744]")} />
    </button>
  );
  const all = (value: boolean) => onChange({ top: value, bottom: value, left: value, right: value });
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Cantos: ${summary}. Cambiar`}
          title={summary}
          data-testid={testId}
          className="flex size-11 shrink-0 items-center justify-center rounded-xl hover:bg-[#262423] focus-visible:outline-2 focus-visible:outline-[#ffb800]"
        >
          <BandingPreview banding={banding} size="sm" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" collisionPadding={10} className="w-auto rounded-2xl border-[#302e2c] bg-[#1c1b1a] p-3">
        <p className="pb-2 text-[12px] text-[#a8a39d]">Cantos · toca un lado</p>
        <div className="relative mx-auto size-40" data-testid={`${testId}-edges`}>
          {edge("top", "inset-x-10 top-0 h-10", "h-2 w-full")}
          {edge("bottom", "inset-x-10 bottom-0 h-10", "h-2 w-full")}
          {edge("left", "inset-y-10 left-0 w-10", "h-full w-2")}
          {edge("right", "inset-y-10 right-0 w-10", "h-full w-2")}
          <span className="absolute inset-10 rounded-md bg-[#2a2827]" />
        </div>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          <button type="button" data-testid={`${testId}-none`} onClick={() => all(false)} className="h-10 rounded-xl bg-[#262423] text-[13px] text-[#d7d2c8] hover:bg-[#302e2c]">
            Sin canto
          </button>
          <button type="button" data-testid={`${testId}-all`} onClick={() => all(true)} className="h-10 rounded-xl bg-[#262423] text-[13px] text-[#d7d2c8] hover:bg-[#302e2c]">
            Todos
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function Badge({ text, muted }: { text: string; muted?: boolean }) {
  return (
    <span
      className={cn(
        "flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full px-1.5 text-[10px] font-bold",
        muted ? "bg-[#3a3735] text-[#a8a39d]" : "bg-[#f2efea] text-[#161514]",
      )}
    >
      {text}
    </span>
  );
}

export interface PartsListProps {
  parts: PlanPart[];
  catalog: StockSheet[];
  /** Board thickness of the piece in cm: a part of another thickness says so. */
  boardCm: number;
  mainId: number | null;
  groupSheet: (group: MaterialGroup) => { id: number | null; own: boolean };
  onGroupSheet: (group: MaterialGroup, sheet: SheetRef | null) => void;
  onPartSheet: (key: string, role: PanelRoleStudio | null, sheet: SheetRef | null) => void;
  onBanding: (key: string, banding: Banding) => void;
  onAddManual: () => void;
  onUpdateManual: (id: string, patch: Partial<Omit<ManualPanel, "id">>) => void;
  onDeleteManual: (id: string) => void;
  extras: { id: string; title: string; quantity: number; loaded: boolean }[];
  onExtraQuantity: (id: string, quantity: number) => void;
  onRemoveExtra: (id: string) => void;
  /** Parts cut from a sheet of another thickness: part id → the sheet's mm. */
  flagged?: Map<string, number>;
  /** The thickness control of a group, shown beside its sheet. */
  thicknessOf?: (group: MaterialGroup) => React.ReactNode;
}

function SheetChip({
  catalog,
  id,
  own,
  compact,
}: {
  catalog: StockSheet[];
  id: number | null;
  own: boolean;
  compact?: boolean;
}) {
  const sheet = catalog.find((s) => s.odooId === id);
  const color = sheet ? melamineColor(sheet.name) : null;
  // A part on its own color shows a full square; one that follows shows a small dot.
  if (compact) {
    return (
      <span className="flex size-9 items-center justify-center">
        <Swatch color={color} dashed={!color} className={own ? "size-7 rounded-lg" : "size-3.5 rounded-full"} />
      </span>
    );
  }
  return (
    <span
      className={cn(
        "flex max-w-44 items-center gap-1.5 rounded-full py-1 pr-2.5 pl-1 text-[12px]",
        own ? "bg-[#262423] text-[#f2efea]" : "text-[#8f8a85]",
      )}
    >
      <Swatch color={color} dashed={!color} className="size-5 rounded-full" />
      <span className="truncate">{sheet ? shortSheetName(sheet.name) : "Sin tablero"}</span>
    </span>
  );
}

function NumberField({
  label,
  value,
  onChange,
  min = 0.1,
  step = 0.1,
  testId,
  className,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  step?: number;
  testId: string;
  className?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label className={cn("block min-w-0 rounded-xl bg-[#121110] px-2 pt-1 pb-0.5", className)}>
      <span className="block text-[10px] text-[#8f8a85]">{label}</span>
      <input
        type="number"
        inputMode="decimal"
        min={min}
        step={step}
        value={draft ?? value}
        data-testid={testId}
        onChange={(e) => {
          setDraft(e.target.value);
          const v = parseFloat(e.target.value);
          if (!Number.isNaN(v) && v >= min) onChange(v);
        }}
        onBlur={() => setDraft(null)}
        className="w-full bg-transparent text-[16px] font-medium tabular-nums text-[#ffb800] outline-none"
      />
    </label>
  );
}

export function PartsList(props: PartsListProps) {
  const { parts, catalog, boardCm, groupSheet, extras } = props;
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const own = parts.filter((p) => !p.source);
  const { flagged } = props;
  const count = (list: PlanPart[]) => list.reduce((sum, p) => sum + p.qty, 0);

  const row = (part: PlanPart, readOnly: boolean) => (
    <li
      key={part.id}
      data-testid="part-row"
      data-part-key={part.key}
      data-wrong-thickness={flagged?.has(part.id) || undefined}
      className={cn(
        "flex items-center gap-2.5 px-3 py-2.5 sm:gap-3",
        flagged?.has(part.id) && "bg-[#241a08] shadow-[inset_3px_0_0_#ffb800]",
      )}
    >
      <Badge text={part.badge} muted={!!part.source} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12px] text-[#a8a39d]">
          {part.label}
          {flagged?.has(part.id) ? (
            <span className="font-medium text-[#ffb800]" data-testid="part-wrong-thickness">
              {" "}· {fmt(part.thickness * 10)} mm · plancha {fmt(flagged.get(part.id) as number)}
            </span>
          ) : (
            Math.abs(part.thickness - boardCm) > 0.01 && (
              <span className="text-[#8f8a85]"> · {fmt(part.thickness * 10)} mm</span>
            )
          )}
        </span>
        <span className="block text-[17px] leading-tight font-medium tabular-nums text-[#f2efea]">
          {fmt(part.L)} × {fmt(part.W)}
        </span>
      </span>
      <span className="w-8 shrink-0 text-right text-[15px] font-semibold tabular-nums text-[#ffb800]">
        ×{part.qty}
      </span>
      <BandingToggle
        banding={part.banding}
        onChange={readOnly ? undefined : (b) => props.onBanding(part.key, b)}
        testId="part-banding"
      />
      {readOnly ? (
        <SheetChip catalog={catalog} id={part.sheetId} own compact />
      ) : (
        <SheetPicker
          sheets={catalog}
          value={part.sheetId}
          inherits={part.sheetId === part.inheritedSheetId}
          inheritLabel="Igual que su grupo"
          onPick={(sheet) => props.onPartSheet(part.key, part.role, sheet)}
          testId="part-sheet"
          label={`Melamina de ${part.badge} ${part.label}`}
          className="rounded-lg"
        >
          <SheetChip catalog={catalog} id={part.sheetId} own={part.sheetId !== part.inheritedSheetId} compact />
        </SheetPicker>
      )}
    </li>
  );

  const manualRow = (part: PlanPart) => {
    const mp = part.manual!;
    return (
      <li key={part.id} data-testid="manual-row" className="space-y-2 px-3 py-2.5">
        <div className="flex items-center gap-2.5">
          <Badge text="M" muted />
          <input
            value={mp.label}
            aria-label="Nombre de la pieza"
            data-testid="manual-label"
            onChange={(e) => props.onUpdateManual(mp.id, { label: e.target.value })}
            className="min-w-0 flex-1 rounded-lg bg-transparent px-1 py-1 text-[16px] text-[#f2efea] outline-none focus:bg-[#121110]"
          />
          <BandingToggle
            banding={mp.banding}
            onChange={(b) => props.onUpdateManual(mp.id, { banding: b })}
            testId="manual-banding"
          />
          <SheetPicker
            sheets={catalog}
            value={part.sheetId}
            inherits={part.sheetId === part.inheritedSheetId}
            inheritLabel="Igual que el mueble"
            onPick={(sheet) => props.onPartSheet(part.key, null, sheet)}
            testId="manual-sheet"
            label={`Melamina de ${mp.label || "la pieza"}`}
            className="rounded-lg"
          >
            <SheetChip catalog={catalog} id={part.sheetId} own={part.sheetId !== part.inheritedSheetId} compact />
          </SheetPicker>
          <button
            type="button"
            aria-label={`Quitar ${mp.label || "la pieza"}`}
            data-testid="manual-delete"
            onClick={() => props.onDeleteManual(mp.id)}
            className="flex size-8 items-center justify-center rounded-full text-[#8f8a85] hover:bg-[#262423] hover:text-[#f87171]"
          >
            <Trash2 className="size-4" />
          </button>
        </div>
        <div className="grid grid-cols-4 gap-1.5 pl-9">
          <NumberField label="Largo" value={mp.L} testId="manual-l" onChange={(v) => props.onUpdateManual(mp.id, { L: v })} />
          <NumberField label="Ancho" value={mp.W} testId="manual-w" onChange={(v) => props.onUpdateManual(mp.id, { W: v })} />
          <NumberField label="Espesor" value={mp.thickness} testId="manual-t" onChange={(v) => props.onUpdateManual(mp.id, { thickness: v })} />
          <NumberField label="Cantidad" value={mp.qty} min={1} step={1} testId="manual-qty" onChange={(v) => props.onUpdateManual(mp.id, { qty: Math.max(1, Math.round(v)) })} />
        </div>
      </li>
    );
  };

  const section = (
    id: string,
    title: string,
    list: PlanPart[],
    right: React.ReactNode,
    body: React.ReactNode,
    startClosed = false,
  ) => {
    const isClosed = closed[id] ?? startClosed;
    return (
      <section key={id} data-testid={`parts-section-${id}`}>
        {/* On a phone the chips go under the name rather than cutting it. */}
        <div className="flex flex-wrap items-center gap-1 pb-1.5">
          <button
            type="button"
            aria-expanded={!isClosed}
            data-testid={`parts-toggle-${id}`}
            onClick={() => setClosed((c) => ({ ...c, [id]: !isClosed }))}
            className="flex min-h-10 min-w-[10rem] flex-1 items-center gap-1.5 rounded-lg py-1 text-left"
          >
            <ChevronDown className={cn("size-4 shrink-0 text-[#8f8a85] transition-transform", isClosed && "-rotate-90")} />
            <span className="truncate text-[14px] font-medium text-[#f2efea]">{title}</span>
            <span className="shrink-0 text-[12px] text-[#8f8a85]">
              {count(list)} {count(list) === 1 ? "pieza" : "piezas"}
            </span>
          </button>
          {right}
        </div>
        {!isClosed && (
          <ul className="divide-y divide-[#262423] overflow-hidden rounded-2xl bg-[#161514]">{body}</ul>
        )}
      </section>
    );
  };

  const manual = own.filter((p) => p.group === "manual");

  return (
    <div className="space-y-4" data-testid="parts-list">
      {MATERIAL_GROUPS.map(({ id, label }) => {
        const list = own.filter((p) => p.group === id);
        if (list.length === 0) return null;
        const sheet = groupSheet(id);
        return section(
          id,
          label,
          list,
          <span className="flex shrink-0 items-center gap-1.5">
          {props.thicknessOf?.(id)}
          <SheetPicker
            sheets={catalog}
            value={sheet.id}
            inherits={!sheet.own}
            inheritLabel="Igual que el mueble"
            onPick={(s) => props.onGroupSheet(id, s)}
            testId={`group-sheet-${id}`}
            label={`Melamina de ${label.toLowerCase()}`}
            className="rounded-full"
          >
            <SheetChip catalog={catalog} id={sheet.id} own={sheet.own} />
          </SheetPicker>
          </span>,
          list.map((p) => row(p, false)),
        );
      })}

      {section(
        "manual",
        "Piezas extra",
        manual,
        <button
          type="button"
          data-testid="manual-add"
          onClick={props.onAddManual}
          className="flex items-center gap-1 rounded-full bg-[#262423] py-1.5 pr-3 pl-2 text-[12px] text-[#f2efea] hover:bg-[#302e2c]"
        >
          <Plus className="size-3.5" />
          Pieza
        </button>,
        manual.length > 0 ? (
          manual.map(manualRow)
        ) : (
          <li className="px-3 py-3 text-[13px] text-[#8f8a85]">
            Una pieza que el diseño no trae: un refuerzo, una repisa suelta.
          </li>
        ),
        manual.length === 0,
      )}

      {extras.map((extra, index) => {
        const tag = index < 26 ? String.fromCharCode(65 + index) : `D${index + 1}`;
        const list = parts.filter((p) => p.source?.docId === extra.id);
        return section(
          `extra-${extra.id}`,
          `${tag} · ${extra.title}`,
          list,
          <span className="flex shrink-0 items-center gap-0.5 rounded-full bg-[#262423] p-0.5">
            <button
              type="button"
              aria-label={`Una unidad menos de ${extra.title}`}
              data-testid="extra-less"
              disabled={extra.quantity <= 1}
              onClick={() => props.onExtraQuantity(extra.id, extra.quantity - 1)}
              className="flex size-7 items-center justify-center rounded-full text-[#d7d2c8] hover:bg-[#302e2c] disabled:opacity-30"
            >
              <Minus className="size-3.5" />
            </button>
            <span className="min-w-6 text-center text-[14px] font-semibold tabular-nums text-[#ffb800]" data-testid="extra-quantity">
              {extra.quantity}
            </span>
            <button
              type="button"
              aria-label={`Una unidad más de ${extra.title}`}
              data-testid="extra-more"
              onClick={() => props.onExtraQuantity(extra.id, extra.quantity + 1)}
              className="flex size-7 items-center justify-center rounded-full text-[#d7d2c8] hover:bg-[#302e2c]"
            >
              <Plus className="size-3.5" />
            </button>
            <button
              type="button"
              aria-label={`Quitar ${extra.title} de este corte`}
              data-testid="extra-remove"
              onClick={() => props.onRemoveExtra(extra.id)}
              className="flex size-7 items-center justify-center rounded-full text-[#8f8a85] hover:bg-[#302e2c] hover:text-[#f87171]"
            >
              <X className="size-3.5" />
            </button>
          </span>,
          extra.loaded ? (
            list.map((p) => row(p, true))
          ) : (
            <li className="px-3 py-3 text-[13px] text-[#8f8a85]">Cargando sus piezas…</li>
          ),
          true,
        );
      })}
    </div>
  );
}
