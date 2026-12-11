"use client";

import {
  Box,
  Boxes,
  DoorClosed,
  DoorOpen,
  DraftingCompass,
  Palette,
} from "lucide-react";

import { cn } from "@/lib/utils";
import {
  useStudioStore,
  type ColorMode,
  type RenderMode,
} from "@/store/studioStore";

const MODES: { id: RenderMode; icon: typeof Box; label: string }[] = [
  { id: "closed", icon: DoorClosed, label: "Cerrado" },
  { id: "open", icon: DoorOpen, label: "Abierto" },
  { id: "expanded", icon: Boxes, label: "Desarmado" },
];

const COLOR_MODES: { id: ColorMode; icon: typeof Box; label: string }[] = [
  { id: "uncolored", icon: DraftingCompass, label: "Material" },
  { id: "colored", icon: Palette, label: "Colores" },
];

function Segment<T extends string>({
  label,
  items,
  value,
  onChange,
  testId,
}: {
  label: string;
  items: { id: T; icon: typeof Box; label: string }[];
  value: T;
  onChange: (id: T) => void;
  testId: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex items-center gap-0.5 rounded-full bg-[#242221]/95 p-1 shadow-lg shadow-black/20 backdrop-blur"
    >
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          title={item.label}
          aria-label={item.label}
          aria-pressed={value === item.id}
          onClick={() => onChange(item.id)}
          data-testid={`${testId}-${item.id}`}
          className={cn(
            "flex size-9 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800]",
            value === item.id
              ? "bg-[#f2efea] text-[#161514]"
              : "text-[#a8a39d] hover:text-[#f2efea]",
          )}
        >
          <item.icon className="size-[18px]" />
        </button>
      ))}
    </div>
  );
}

/** Render mode (closed / open / expanded) and color mode toggles for the 3D view. */
export function ViewToolbar({
  className,
  showRender = true,
}: {
  className?: string;
  /** Closed / open / expanded only apply to cabinets. */
  showRender?: boolean;
}) {
  const renderMode = useStudioStore((s) => s.renderMode);
  const setRenderMode = useStudioStore((s) => s.setRenderMode);
  const colorMode = useStudioStore((s) => s.colorMode);
  const setColorMode = useStudioStore((s) => s.setColorMode);

  return (
    <div className={cn("flex items-center gap-2", className)}>
      {showRender && (
        <Segment
          label="Vista del mueble"
          items={MODES}
          value={renderMode}
          onChange={setRenderMode}
          testId="view-render"
        />
      )}
      <Segment
        label="Color de las piezas"
        items={COLOR_MODES}
        value={colorMode}
        onChange={setColorMode}
        testId="view-color"
      />
    </div>
  );
}
