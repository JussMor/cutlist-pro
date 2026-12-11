"use client";

import { Check, TriangleAlert } from "lucide-react";
import { useMemo } from "react";

import { findUnsupportedBoards, hangsOnWall, isWallMounted } from "@/lib/studio/checks";
import { boardLabel } from "@/lib/studio/geometry";
import { useStudioStore } from "@/store/studioStore";

const MAX_LISTED = 8;

/**
 * Appears only when a carcass board rests on nothing. Tap to see which ones;
 * the same boards are drawn in red in the 3D view. A deterministic geometry
 * check (lib/studio/checks.ts), not a structural calculation.
 */
export function SupportWarning() {
  const doc = useStudioStore((s) => s.doc);
  const setGlobals = useStudioStore((s) => s.setGlobals);
  const boards = useMemo(() => findUnsupportedBoards(doc), [doc]);
  const onWall = useMemo(() => hangsOnWall(doc), [doc]);
  // Would the wall hold what floats? Only then is "it hangs on the wall" offered.
  const wallHelps = useMemo(
    () =>
      boards.length > 0 &&
      !isWallMounted(doc) &&
      findUnsupportedBoards({ ...doc, globals: { ...doc.globals, wallMounted: true } }).length < boards.length,
    [doc, boards],
  );
  if (boards.length === 0) {
    // Hung on the wall: say so, with the way back.
    if (!onWall) return null;
    return (
      <button
        type="button"
        data-testid="support-wall-mounted"
        aria-pressed
        title="El mueble va colgado en la pared. Toca para quitar"
        onClick={() => setGlobals({ wallMounted: false })}
        className="flex h-11 w-full items-center gap-2 rounded-2xl bg-[#ffb800]/15 px-3.5 text-sm font-medium text-[#ffb800] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800]"
      >
        <Check className="size-4 shrink-0" />
        Colgado en la pared
      </button>
    );
  }

  // "Lateral x2" instead of the same label twice.
  const counts = new Map<string, number>();
  for (const b of boards) counts.set(boardLabel(b), (counts.get(boardLabel(b)) ?? 0) + 1);
  const rows = [...counts.entries()];

  return (
    <details
      className="group rounded-2xl bg-[#3a2a12] text-[#ffd27a]"
      data-testid="support-warning"
    >
      <summary
        data-testid="support-warning-toggle"
        className="flex h-11 cursor-pointer list-none items-center gap-2 rounded-2xl px-3.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800] [&::-webkit-details-marker]:hidden"
      >
        <TriangleAlert className="size-4 shrink-0" />
        {boards.length === 1 ? "1 pieza sin apoyo" : `${boards.length} piezas sin apoyo`}
        <span className="ml-auto text-xs font-normal text-[#d9b877] group-open:hidden">Ver</span>
      </summary>
      <div className="px-3.5 pb-3 text-[13px] leading-relaxed text-[#e9cf9c]">
        <p>
          {isWallMounted(doc)
            ? "No llegan al piso ni a la pared, ni tocan una pieza que llegue. En 3D se ven en rojo."
            : "No tocan ninguna pieza que llegue al piso. En 3D se ven en rojo."}
        </p>
        <ul className="mt-1.5 list-disc pl-5">
          {rows.slice(0, MAX_LISTED).map(([label, n]) => (
            <li key={label}>
              {label}
              {n > 1 ? ` ×${n}` : ""}
            </li>
          ))}
          {rows.length > MAX_LISTED && <li>y {rows.length - MAX_LISTED} más</li>}
        </ul>
        {wallHelps && (
          <button
            type="button"
            data-testid="support-hang-on-wall"
            onClick={() => setGlobals({ wallMounted: true })}
            className="mt-2.5 flex h-11 w-full items-center justify-center rounded-2xl bg-[#ffb800] px-3.5 text-sm font-semibold text-[#1b1a19] transition-colors hover:bg-[#ffc533] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Va colgado en la pared
          </button>
        )}
      </div>
    </details>
  );
}
