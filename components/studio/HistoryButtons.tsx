"use client";

import { Redo2, Undo2 } from "lucide-react";
import { useEffect } from "react";

import { cn } from "@/lib/utils";
import { useStudioStore } from "@/store/studioStore";

/** Fields where Ctrl+Z belongs to the text being typed, not to the design. */
function isWritingText(el: Element | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable || el instanceof HTMLTextAreaElement) return true;
  return el instanceof HTMLInputElement && !["number", "checkbox", "radio", "range", "button"].includes(el.type);
}

/** Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z (or Ctrl+Y) for the whole editor. Mount once. */
export function useHistoryKeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      const redo = (key === "z" && e.shiftKey) || (key === "y" && !e.shiftKey);
      const undo = key === "z" && !e.shiftKey;
      if (!undo && !redo) return;
      const active = document.activeElement;
      if (isWritingText(active)) return;
      e.preventDefault();
      // A number being typed is committed first, so the step undone is that one.
      if (active instanceof HTMLInputElement) active.blur();
      const { undo: goBack, redo: goForward } = useStudioStore.getState();
      if (redo) goForward();
      else goBack();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

/** Two arrows: one step back, one step forward. */
export function HistoryButtons({ className }: { className?: string }) {
  const canUndo = useStudioStore((s) => s.past.length > 0);
  const canRedo = useStudioStore((s) => s.future.length > 0);
  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);
  const button =
    "flex size-9 items-center justify-center rounded-full text-[#e7e4df] transition-colors hover:bg-[#353230] focus-visible:outline-2 focus-visible:outline-[#ffb800] disabled:text-[#5c5855] disabled:hover:bg-transparent";
  return (
    <div
      role="group"
      aria-label="Deshacer y rehacer"
      className={cn("flex h-11 shrink-0 items-center gap-0.5 rounded-full bg-[#242221] px-1", className)}
    >
      <button
        type="button"
        data-testid="history-undo"
        aria-label="Deshacer"
        title="Deshacer (Ctrl+Z)"
        disabled={!canUndo}
        onClick={undo}
        className={button}
      >
        <Undo2 className="size-4" />
      </button>
      <button
        type="button"
        data-testid="history-redo"
        aria-label="Rehacer"
        title="Rehacer (Ctrl+Shift+Z)"
        disabled={!canRedo}
        onClick={redo}
        className={button}
      >
        <Redo2 className="size-4" />
      </button>
    </div>
  );
}
