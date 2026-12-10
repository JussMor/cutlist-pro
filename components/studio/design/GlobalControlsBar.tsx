"use client";

import { hasTurns, totalWidthCm } from "@/lib/studio/document";
import { cn } from "@/lib/utils";
import { useStudioStore } from "@/store/studioStore";

import { MaterialBar } from "@/components/studio/materials/MaterialBar";

import { MeasureTile } from "./MeasureTile";

/**
 * Dimensions shared by the whole piece. Shown when nothing is selected.
 * The top, plinth and frame are added and sized on the drawing itself.
 */
export function GlobalControlsBar() {
  const doc = useStudioStore((s) => s.doc);
  const set = useStudioStore((s) => s.setGlobals);
  const g = doc.globals;
  const setTotalWidth = useStudioStore((s) => s.setTotalWidth);
  // The outer width of the whole piece: typing a number fits every column to
  // it. A piece with a corner has no single width, so the tile is not shown.
  const showTotal = doc.columns.length > 0 && !hasTurns(doc);
  const size = showTotal ? "md" : "lg";

  return (
    <div className="space-y-2">
      <div className={cn("grid gap-2", showTotal ? "grid-cols-3" : "grid-cols-2")}>
        {showTotal && (
          <MeasureTile
            label="Total"
            unit="cm"
            size={size}
            step={0.1}
            min={5}
            value={totalWidthCm(doc)}
            onChange={setTotalWidth}
            testId="global-total-width"
          />
        )}
        <MeasureTile
          label="Depth"
          unit="cm"
          size={size}
          value={g.depth}
          onChange={(v) => set({ depth: v })}
          testId="global-depth"
        />
        <MeasureTile
          label="Thickness"
          unit="mm"
          size={size}
          value={g.thickness}
          onChange={(v) => set({ thickness: v })}
          testId="global-thickness"
        />
      </div>
      <MaterialBar />
    </div>
  );
}
