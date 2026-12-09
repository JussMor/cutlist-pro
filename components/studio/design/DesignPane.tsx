"use client";

import { Box, ChevronLeft } from "lucide-react";
import { useState } from "react";

import { useStudioStore } from "@/store/studioStore";

import { Viewer3D } from "../viewer/Viewer3D";
import { ColumnPane } from "./ColumnPane";
import { DeskPane } from "./DeskPane";
import { DoorPane } from "./DoorPane";
import { FacadeGrid } from "./FacadeGrid";
import { GlobalControlsBar } from "./GlobalControlsBar";
import { SelectionInspector } from "./SelectionInspector";

export function DesignPane() {
  const hasSelection   = useStudioStore((s) => s.selection.length > 0);
  const furnitureMode  = useStudioStore((s) => s.furnitureMode);
  const [mobileView, setMobileView] = useState<"2d" | "3d">("2d");

  if (furnitureMode === "desk")   return <DeskPane />;
  if (furnitureMode === "door")   return <DoorPane />;
  if (furnitureMode === "column") return <ColumnPane />;

  return (
    <div className="h-full">
      {/* ── Mobile: one panel at a time (< lg) ── */}
      <div className="flex h-full flex-col lg:hidden">
        {mobileView === "2d" ? (
          <>
            <div className="min-h-0 flex-1 overflow-auto">
              <FacadeGrid />
            </div>
            <div className="m-2 space-y-2 rounded-3xl bg-[#1f1d1c] p-2">
              {hasSelection ? <SelectionInspector /> : <GlobalControlsBar />}
              {/* Toggle to 3D */}
              <button
                type="button"
                onClick={() => setMobileView("3d")}
                data-testid="design-show-3d"
                className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#2a2827] text-sm font-medium text-[#f2efea] transition-colors hover:bg-[#353230] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800]"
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
          <div className="min-h-0 flex-1 overflow-auto">
            <FacadeGrid />
          </div>
          <div className="m-2 rounded-3xl bg-[#1f1d1c] p-2">
            {hasSelection ? <SelectionInspector /> : <GlobalControlsBar />}
          </div>
        </div>
        <div className="relative m-2 ml-0 min-h-[340px] overflow-hidden rounded-2xl bg-[#161514]">
          <Viewer3D />
        </div>
      </div>
    </div>
  );
}
