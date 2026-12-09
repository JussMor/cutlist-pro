"use client";

import { Plus } from "lucide-react";

import { cn } from "@/lib/utils";

/** The round "+" affordance used to add columns and modules in the facade. */
export function AddAffordance({
  onClick,
  className,
  title,
  testId = "facade-add",
}: {
  onClick: () => void;
  className?: string;
  title?: string;
  testId?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      data-testid={testId}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={cn(
        // 32px disc with an invisible 44px hit area for touch.
        "relative flex size-8 shrink-0 items-center justify-center rounded-full bg-[#ffb800] text-[#161514] shadow-md shadow-black/30 transition before:absolute before:-inset-1.5 hover:bg-[#ffc933] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white active:scale-95",
        className,
      )}
    >
      <Plus className="size-[18px]" strokeWidth={2.25} />
    </button>
  );
}
