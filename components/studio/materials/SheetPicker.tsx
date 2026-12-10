"use client";

import { Check } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { StockSheet } from "@/lib/domain/types";
import { melamineColor, shortSheetName, type SheetRef } from "@/lib/studio/materials";
import { cn } from "@/lib/utils";

/** A square of the color a sheet is drawn with. */
export function Swatch({
  color,
  className,
  dashed,
}: {
  color: string | null;
  className?: string;
  /** Nothing chosen yet. */
  dashed?: boolean;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block shrink-0 rounded-md",
        dashed ? "border border-dashed border-white/35" : "border border-white/15",
        className ?? "size-5",
      )}
      style={{ background: color ?? "transparent" }}
    />
  );
}

function stockText(qty: number): string {
  if (qty <= 0) return "sin stock";
  const n = Number(qty.toFixed(1));
  return `${n} en stock`;
}

/**
 * Pick a melamine from the catalog. The trigger is whatever the caller draws;
 * the list shows every sheet with its color, price and stock.
 */
export function SheetPicker({
  sheets,
  value,
  onPick,
  inheritLabel,
  inherits,
  children,
  testId,
  label,
  className,
  disabled,
}: {
  sheets: StockSheet[];
  /** The sheet in use (its own or inherited). */
  value: number | null;
  /** null = follow the group or the piece again. */
  onPick: (sheet: SheetRef | null) => void;
  /** Shown as the first row when the part can follow something. */
  inheritLabel?: string;
  /** True while it follows: the first row carries the check. */
  inherits?: boolean;
  children: ReactNode;
  testId: string;
  /** Read by screen readers on the trigger. */
  label: string;
  className?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const pick = (sheet: SheetRef | null) => {
    onPick(sheet);
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={label}
          title={label}
          data-testid={testId}
          disabled={disabled}
          className={cn(
            "outline-none focus-visible:ring-2 focus-visible:ring-[#ffb800]/70 disabled:opacity-50",
            className,
          )}
        >
          {children}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={10}
        className="w-[min(21rem,calc(100vw-1.25rem))] rounded-2xl border-[#302e2c] bg-[#1c1b1a] p-1.5"
      >
        <div
          className="max-h-[min(22rem,60vh)] overflow-y-auto"
          role="listbox"
          aria-label={label}
          data-testid="sheet-picker-list"
        >
          {inheritLabel && (
            <button
              type="button"
              role="option"
              aria-selected={!!inherits}
              data-testid="sheet-option-inherit"
              onClick={() => pick(null)}
              className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-[14px] text-[#d7d2c8] hover:bg-[#262423]"
            >
              <Swatch color={null} dashed className="size-7 rounded-lg" />
              <span className="min-w-0 flex-1 truncate">{inheritLabel}</span>
              {inherits && <Check className="size-4 text-[#ffb800]" />}
            </button>
          )}
          {sheets.length === 0 && (
            <p className="px-3 py-4 text-[13px] text-[#8f8a85]">El catálogo de tableros está vacío.</p>
          )}
          {sheets.map((sheet) => {
            const selected = !inherits && sheet.odooId === value;
            return (
              <button
                key={sheet.odooId}
                type="button"
                role="option"
                aria-selected={selected}
                data-testid="sheet-option"
                data-sheet-id={sheet.odooId}
                onClick={() => pick({ odooId: sheet.odooId, name: sheet.name })}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left hover:bg-[#262423]",
                  selected && "bg-[#262423]",
                )}
              >
                <Swatch color={melamineColor(sheet.name)} className="size-7 rounded-lg" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] text-[#f2efea]">
                    {shortSheetName(sheet.name)}
                  </span>
                  <span className="block truncate text-[12px] text-[#8f8a85]">
                    ${(sheet.pricePerSheet ?? 0).toFixed(2)} ·{" "}
                    <span className={cn(sheet.qty <= 0 && "text-[#c98a5a]")}>{stockText(sheet.qty)}</span>
                  </span>
                </span>
                {selected && <Check className="size-4 shrink-0 text-[#ffb800]" />}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
