"use client";

import { Minus, Plus } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * One big-number counter: the number, and a − and a + to change it by one.
 * For counts the user builds up tap by tap (parts of a split block).
 */
export function StepTile({
  label,
  icon,
  value,
  min = 1,
  max = 9,
  onChange,
  testId,
}: {
  label: string;
  icon?: ReactNode;
  value: number;
  min?: number;
  max?: number;
  onChange: (v: number) => void;
  testId: string;
}) {
  const step = (delta: number) => onChange(Math.min(max, Math.max(min, value + delta)));
  const button =
    "flex size-11 items-center justify-center rounded-full bg-[#242221] text-[#e7e4df] transition-colors hover:bg-[#2f2d2b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800] disabled:opacity-35 disabled:hover:bg-[#242221]";
  return (
    <div className="min-w-0 rounded-2xl bg-[#161514] px-3.5 pt-3 pb-2.5" role="group" aria-label={label}>
      <div className="flex items-center gap-1.5 text-[13px] text-[#a8a39d]">
        {icon}
        <span className="truncate">{label}</span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-2">
        <output
          data-testid={testId}
          aria-live="polite"
          className={cn(
            "text-[28px] leading-[1.15] font-medium tabular-nums sm:text-[32px]",
            value > min ? "text-[#ffb800]" : "text-[#d7d2c8]",
          )}
        >
          {value}
        </output>
        <div className="flex gap-1.5">
          <button
            type="button"
            aria-label={`${label}: una menos`}
            data-testid={`${testId}-minus`}
            disabled={value <= min}
            onClick={() => step(-1)}
            className={button}
          >
            <Minus className="size-4" />
          </button>
          <button
            type="button"
            aria-label={`${label}: una más`}
            data-testid={`${testId}-plus`}
            disabled={value >= max}
            onClick={() => step(1)}
            className={button}
          >
            <Plus className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
