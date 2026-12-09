"use client";

import { Columns, LayoutTemplate, Laptop, PanelLeft } from "lucide-react";

import { cn } from "@/lib/utils";
import { useStudioStore, type FurnitureMode } from "@/store/studioStore";

const FURNITURE_MODES: {
  id: FurnitureMode;
  icon: typeof LayoutTemplate;
  label: string;
}[] = [
  { id: "cabinet", icon: LayoutTemplate, label: "Cabinet" },
  { id: "desk",    icon: Laptop,         label: "Desk" },
  { id: "door",    icon: PanelLeft,      label: "Door" },
  { id: "column",  icon: Columns,        label: "Column" },
];

export function FurnitureModeSelector() {
  const mode    = useStudioStore((s) => s.furnitureMode);
  const setMode = useStudioStore((s) => s.setFurnitureMode);

  return (
    <div
      role="group"
      aria-label="Tipo de mueble"
      className="flex h-11 shrink-0 items-center gap-0.5 rounded-full bg-[#242221] p-1"
    >
      {FURNITURE_MODES.map((m) => (
        <button
          key={m.id}
          type="button"
          title={m.label}
          aria-label={m.label}
          aria-pressed={mode === m.id}
          onClick={() => setMode(m.id)}
          data-testid={`studio-mode-${m.id}`}
          className={cn(
            "flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800]",
            mode === m.id
              ? "bg-[#f2efea] font-medium text-[#161514]"
              : "text-[#a8a39d] hover:text-[#f2efea]",
          )}
        >
          <m.icon className="size-4 shrink-0" />
          <span className="hidden sm:inline lg:hidden xl:inline">{m.label}</span>
        </button>
      ))}
    </div>
  );
}
