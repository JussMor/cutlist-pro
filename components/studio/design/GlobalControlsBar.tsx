"use client";

import { useStudioStore } from "@/store/studioStore";

import { MeasureTile } from "./MeasureTile";

/** Dimensions shared by the whole piece. Shown when no cell is selected. */
export function GlobalControlsBar() {
  const g = useStudioStore((s) => s.doc.globals);
  const set = useStudioStore((s) => s.setGlobals);
  return (
    <div className="grid grid-cols-2 gap-2">
      <MeasureTile
        label="Depth"
        unit="cm"
        value={g.depth}
        onChange={(v) => set({ depth: v })}
        testId="global-depth"
      />
      <MeasureTile
        label="Thickness"
        unit="mm"
        value={g.thickness}
        onChange={(v) => set({ thickness: v })}
        testId="global-thickness"
      />
    </div>
  );
}
