"use client";

import { Box, ChevronLeft } from "lucide-react";
import { useState } from "react";

import { columnRuns } from "@/lib/studio/document";
import { useStudioStore } from "@/store/studioStore";

import { Viewer3D } from "../viewer/Viewer3D";
import { FacadeGrid } from "./FacadeGrid";
import { GlobalControlsBar } from "./GlobalControlsBar";
import { PlanStrip, RunInspector } from "./PlanStrip";
import { SelectionInspector } from "./SelectionInspector";
import { SpanInspector } from "./SpanInspector";
import { SupportWarning } from "./SupportWarning";

export function DesignPane() {
  const hasSelection   = useStudioStore((s) => s.selection.length > 0);
  const activeSpan = useStudioStore((s) =>
    s.activeSpan && (s.doc.spans ?? []).some((x) => x.kind === s.activeSpan) ? s.activeSpan : null,
  );
  const activeRun = useStudioStore((s) =>
    s.activeRun != null && s.activeRun < columnRuns(s.doc).length ? s.activeRun : null,
  );
  const [mobileView, setMobileView] = useState<"2d" | "3d">("2d");
  // One set of controls at a time: the block, the open board, the open side
  // of the plan, or the piece.
  const controls = hasSelection ? (
    <SelectionInspector />
  ) : activeSpan ? (
    <SpanInspector kind={activeSpan} />
  ) : activeRun != null ? (
    <RunInspector index={activeRun} />
  ) : (
    <GlobalControlsBar />
  );

  return (
    <div className="h-full">
      {/* ── Mobile: one panel at a time (< lg) ── */}
      <div className="flex h-full flex-col lg:hidden">
        {mobileView === "2d" ? (
          <>
            {/* The drawing keeps part of the screen while a block is open: the
                controls scroll, the piece stays in view. */}
            <div className="min-h-[36%] flex-1 overflow-auto">
              <FacadeGrid />
            </div>
            {!hasSelection && <PlanStrip />}
            <div className="m-2 flex min-h-0 shrink flex-col gap-2 rounded-3xl bg-[#1f1d1c] p-2">
              <div className="min-h-0 space-y-2 overflow-y-auto">
                <SupportWarning />
                {controls}
              </div>
              {/* Toggle to 3D: always in reach, below whatever scrolls */}
              <button
                type="button"
                onClick={() => setMobileView("3d")}
                data-testid="design-show-3d"
                className="flex h-12 w-full shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#2a2827] text-sm font-medium text-[#f2efea] transition-colors hover:bg-[#353230] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800]"
              >
                <Box className="size-4" />
                Ver en 3D
              </button>
            </div>
          </>
        ) : (
          <div className="relative m-2 h-[calc(100%-1rem)] overflow-hidden rounded-2xl bg-[#161514]">
            {/* Toggle back to 2D */}
            <button
              type="button"
              onClick={() => setMobileView("2d")}
              data-testid="design-show-2d"
              className="absolute top-3 left-3 z-10 flex h-11 items-center gap-1.5 rounded-full bg-[#242221]/95 pr-4 pl-3 text-sm font-medium text-[#f2efea] shadow-lg shadow-black/20 backdrop-blur focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800]"
            >
              <ChevronLeft className="size-4" />
              Editar
            </button>
            <Viewer3D />
          </div>
        )}
      </div>

      {/* ── Desktop: side by side (≥ lg) ── */}
      <div className="hidden h-full lg:grid lg:grid-cols-2">
        <div className="relative flex min-h-0 flex-col">
          <div className="min-h-[36%] flex-1 overflow-auto">
            <FacadeGrid />
          </div>
          {!hasSelection && <PlanStrip />}
          <div className="m-2 min-h-0 shrink space-y-2 overflow-y-auto rounded-3xl bg-[#1f1d1c] p-2">
            <SupportWarning />
            {controls}
          </div>
        </div>
        <div className="relative m-2 ml-0 min-h-[340px] overflow-hidden rounded-2xl bg-[#161514]">
          <Viewer3D />
        </div>
      </div>
    </div>
  );
}
