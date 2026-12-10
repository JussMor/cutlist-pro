"use client";

import { PanelLeftDashed, PanelRightDashed, PanelTopDashed, Square } from "lucide-react";

import type { FramePart, FramePartId } from "@/lib/studio/doorParts";
import { cn } from "@/lib/utils";
import { useStudioStore } from "@/store/studioStore";

const PART: Record<FramePartId, { label: string; Icon: typeof Square }> = {
  left: { label: "Izquierda", Icon: PanelLeftDashed },
  head: { label: "Arriba", Icon: PanelTopDashed },
  right: { label: "Derecha", Icon: PanelRightDashed },
  stop: { label: "Batiente", Icon: Square },
};

/**
 * One chip per part of a door frame. A tap hides that part, another brings it
 * back. The frame itself stays on, with its sizes.
 */
export function FrameParts({ parts, testId }: { parts: FramePart[]; testId: string }) {
  const removed = useStudioStore((s) => s.doc.globals.removedBoards);
  const setBoardsRemoved = useStudioStore((s) => s.setBoardsRemoved);
  if (parts.length === 0) return null;
  const gone = new Set(removed ?? []);
  return (
    <div
      className={cn("grid gap-1.5", parts.length === 4 ? "grid-cols-2" : parts.length === 3 ? "grid-cols-3" : "grid-cols-2")}
      role="group"
      aria-label="Partes del marco"
      data-testid={testId}
    >
      {parts.map(({ id, keys }) => {
        const on = keys.some((k) => !gone.has(k));
        const { label, Icon } = PART[id];
        return (
          <button
            key={id}
            type="button"
            aria-pressed={on}
            title={on ? `${label}: ocultar` : `${label}: mostrar`}
            data-testid={`${testId}-${id}`}
            onClick={() => setBoardsRemoved(keys, on)}
            className={cn(
              "flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-2xl px-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800]",
              on
                ? "bg-[#ffb800]/15 text-[#ffb800]"
                : "border border-dashed border-[#4a4744] text-[#8f8a85] hover:text-[#e7e4df]",
            )}
          >
            <Icon className="size-4 shrink-0" />
            <span className="truncate">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
