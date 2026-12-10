"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

const KEY_STEP = 0.02; // share moved by one arrow key press

/**
 * A share of a pane (0..1) the user sets by dragging a handle. It is kept in
 * this browser, so the layout opens the way the user left it.
 */
export function useSplit(storageKey: string, initial: number, min: number, max: number) {
  const clamp = useCallback((v: number) => Math.min(max, Math.max(min, v)), [min, max]);
  const [share, setShareState] = useState(initial);

  // Read after mount: the server render always uses the default.
  useEffect(() => {
    try {
      const saved = Number(window.localStorage.getItem(storageKey));
      if (saved > 0) setShareState(clamp(saved));
    } catch {
      // Storage blocked: keep the default.
    }
  }, [storageKey, clamp]);

  const setShare = useCallback(
    (v: number) => {
      const next = clamp(v);
      setShareState(next);
      try {
        window.localStorage.setItem(storageKey, String(Math.round(next * 1000) / 1000));
      } catch {
        // Storage blocked: the size still applies until reload.
      }
    },
    [storageKey, clamp],
  );

  return { share, setShare, reset: () => setShare(initial), min, max };
}

/**
 * Drag bar between two panes. "row" sits between a top and a bottom pane and
 * moves up and down; "col" sits between a left and a right pane. The share is
 * measured from the start (top or left) of `containerRef`.
 */
export function ResizeHandle({
  orientation,
  containerRef,
  split,
  label,
  testId,
  className,
}: {
  orientation: "row" | "col";
  containerRef: React.RefObject<HTMLElement | null>;
  split: ReturnType<typeof useSplit>;
  label: string;
  testId: string;
  className?: string;
}) {
  const [dragging, setDragging] = useState(false);
  const pointerId = useRef<number | null>(null);
  const isRow = orientation === "row";

  const shareAt = (e: React.PointerEvent) => {
    const box = containerRef.current?.getBoundingClientRect();
    if (!box) return null;
    return isRow ? (e.clientY - box.top) / box.height : (e.clientX - box.left) / box.width;
  };

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-orientation={isRow ? "horizontal" : "vertical"}
      aria-valuemin={Math.round(split.min * 100)}
      aria-valuemax={Math.round(split.max * 100)}
      aria-valuenow={Math.round(split.share * 100)}
      title={`${label}. Arrastra para cambiar el tamaño; doble clic para volver al tamaño inicial`}
      data-testid={testId}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        pointerId.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        setDragging(true);
      }}
      onPointerMove={(e) => {
        if (pointerId.current !== e.pointerId) return;
        const at = shareAt(e);
        if (at != null) split.setShare(at);
      }}
      onPointerUp={(e) => {
        if (pointerId.current !== e.pointerId) return;
        pointerId.current = null;
        setDragging(false);
      }}
      onPointerCancel={() => {
        pointerId.current = null;
        setDragging(false);
      }}
      onDoubleClick={split.reset}
      onKeyDown={(e) => {
        const back = isRow ? "ArrowUp" : "ArrowLeft";
        const forward = isRow ? "ArrowDown" : "ArrowRight";
        if (e.key === back) split.setShare(split.share - KEY_STEP);
        else if (e.key === forward) split.setShare(split.share + KEY_STEP);
        else if (e.key === "Home") split.setShare(split.min);
        else if (e.key === "End") split.setShare(split.max);
        else return;
        e.preventDefault();
      }}
      className={cn(
        "group relative z-20 flex shrink-0 touch-none items-center justify-center outline-none select-none",
        isRow ? "h-3 w-full cursor-row-resize" : "h-full w-3 cursor-col-resize",
        className,
      )}
    >
      {/* The grip: gray at rest, brand on hover, focus and drag. */}
      <span
        aria-hidden
        className={cn(
          "rounded-full transition-colors",
          isRow ? "h-1 w-12" : "h-12 w-1",
          dragging
            ? "bg-[#ffb800]"
            : "bg-[#4a4744] group-hover:bg-[#ffb800]/70 group-focus-visible:bg-[#ffb800]",
        )}
      />
      {/* Covers the page while dragging so the 3D canvas and the drawing
          never take the pointer or select text. */}
      {dragging && (
        <span aria-hidden className={cn("fixed inset-0", isRow ? "cursor-row-resize" : "cursor-col-resize")} />
      )}
    </div>
  );
}
