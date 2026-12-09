"use client";

import { useId } from "react";

import { useStudioStore } from "@/store/studioStore";

function Field({
  label,
  unit,
  value,
  step,
  min,
  onChange,
  testId,
}: {
  label: string;
  unit: string;
  value: number;
  step: number;
  min: number;
  onChange: (v: number) => void;
  testId: string;
}) {
  const id = useId();
  return (
    <div className="rounded-2xl bg-[#161514] px-4 pt-3 pb-2 transition-colors focus-within:bg-[#121110] focus-within:ring-2 focus-within:ring-[#ffb800]/70">
      <label htmlFor={id} className="block text-[13px] text-[#a8a39d]">
        {label} <span className="text-[#8f8a85]">({unit})</span>
      </label>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        step={step}
        min={min}
        value={value}
        data-testid={testId}
        onChange={(e) => {
          const v = parseFloat(e.target.value);
          if (!Number.isNaN(v)) onChange(v);
        }}
        className="mt-0.5 w-full bg-transparent text-[40px] leading-[1.15] font-medium tracking-tight text-[#ffb800] tabular-nums outline-none sm:text-[44px]"
      />
    </div>
  );
}

/** Dimensions shared by the whole piece. Shown when no cell is selected. */
export function GlobalControlsBar() {
  const g = useStudioStore((s) => s.doc.globals);
  const set = useStudioStore((s) => s.setGlobals);
  return (
    <div className="grid grid-cols-2 gap-2">
      <Field
        label="Depth"
        unit="cm"
        value={g.depth}
        step={1}
        min={1}
        onChange={(v) => set({ depth: v })}
        testId="global-depth"
      />
      <Field
        label="Thickness"
        unit="mm"
        value={g.thickness}
        step={1}
        min={1}
        onChange={(v) => set({ thickness: v })}
        testId="global-thickness"
      />
    </div>
  );
}
