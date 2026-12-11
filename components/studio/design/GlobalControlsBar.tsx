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
  const setCutSetup = useStudioStore((s) => s.setCutSetup);
  const copies = Math.max(1, Math.floor(doc.cutSetup?.copies ?? 1));
  // The outer width of the whole piece: typing a number fits every column to
  // it. A piece with a corner has no single width, so the tile is not shown.
  const showTotal = doc.columns.length > 0 && !hasTurns(doc);
  const size = showTotal ? "md" : "lg";

  return (
    <div className="space-y-2">
      {/* Two by two on a phone, one row where there is room: numbers never get cut. */}
      <div className={cn("grid grid-cols-2 gap-2", showTotal ? "sm:grid-cols-4" : "sm:grid-cols-3")}>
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
          label="Fondo"
          unit="cm"
          size={size}
          value={g.depth}
          onChange={(v) => set({ depth: v })}
          testId="global-depth"
        />
        <MeasureTile
          label="Grosor"
          unit="mm"
          size={size}
          value={g.thickness}
          onChange={(v) => set({ thickness: v })}
          testId="global-thickness"
        />
        {/* Identical pieces of this design: all of them are drawn in 3D and cut. */}
        <MeasureTile
          label="Iguales"
          unit="×"
          size="md"
          step={1}
          min={1}
          value={copies}
          muted={copies === 1}
          onChange={(v) => setCutSetup({ copies: Math.max(1, Math.min(50, Math.round(v))) })}
          testId="global-copies"
        />
      </div>
      <MaterialBar />
    </div>
  );
}
