"use client";

import { useId, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * One big-number control. The whole tile is the input: tap, type, done.
 * `action` is an optional small button in the label row (for example the
 * link toggle of a block's own width).
 */
export function MeasureTile({
  label,
  unit,
  value,
  step = 1,
  min = 1,
  onChange,
  testId,
  size = "lg",
  muted,
  action,
}: {
  label: string;
  unit: string;
  /** undefined = mixed selection. */
  value: number | undefined;
  step?: number;
  min?: number;
  onChange: (v: number) => void;
  testId: string;
  size?: "lg" | "md";
  /** Dim the number: the value is inherited, not set on this block. */
  muted?: boolean;
  action?: ReactNode;
}) {
  const id = useId();
  // While typing, the field keeps the raw text so it can be cleared and retyped.
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div
      className={cn(
        "min-w-0 rounded-2xl bg-[#161514] pt-3 pb-2 transition-colors focus-within:bg-[#121110] focus-within:ring-2 focus-within:ring-[#ffb800]/70",
        size === "lg" ? "px-4" : "px-3.5",
      )}
    >
      <div className="flex items-center justify-between gap-1">
        <label htmlFor={id} className="block truncate text-[13px] text-[#a8a39d]">
          {label}{" "}
          {/* Next to an action there is no room for the unit on a phone. */}
          <span className={cn("text-[#8f8a85]", action != null && "hidden sm:inline")}>
            ({unit})
          </span>
        </label>
        {action}
      </div>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        step={step}
        min={min}
        value={draft ?? (value ?? "")}
        placeholder="–"
        data-testid={testId}
        onChange={(e) => {
          setDraft(e.target.value);
          const v = parseFloat(e.target.value);
          if (!Number.isNaN(v) && v >= min) onChange(v);
        }}
        onBlur={() => setDraft(null)}
        className={cn(
          "mt-0.5 w-full bg-transparent leading-[1.15] font-medium tracking-tight tabular-nums outline-none placeholder:text-[#5c5855]",
          size === "lg" ? "text-[40px] sm:text-[44px]" : "text-[28px] sm:text-[32px]",
          muted ? "text-[#d7d2c8]" : "text-[#ffb800]",
        )}
      />
    </div>
  );
}
