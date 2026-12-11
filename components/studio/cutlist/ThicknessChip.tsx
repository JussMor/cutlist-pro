"use client";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { MeasureTile } from "@/components/studio/design/MeasureTile";

export interface ThicknessField {
  label: string;
  /** mm in use now (set, or what the piece's rule gives). */
  value: number;
  /** Set apart from the piece's rule. */
  own: boolean;
  onChange: (mm: number) => void;
  /** Back to the piece's rule; missing for the piece's own thickness. */
  onReset?: () => void;
  resetLabel?: string;
  testId: string;
}

const show = (mm: number) => String(Math.round(mm * 10) / 10);

/**
 * The board thickness of a group of parts, beside its sheet: tap to change it.
 * Drawers carry two (box and bottom).
 */
export function ThicknessChip({ group, fields }: { group: string; fields: ThicknessField[] }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Grosor de ${group}`}
          data-testid={`group-thickness-${fields[0].testId}`}
          className="flex h-8 shrink-0 items-center rounded-full bg-[#262423] px-2.5 text-[12px] font-medium tabular-nums text-[#d7d2c8] hover:bg-[#302e2c] focus-visible:outline-2 focus-visible:outline-[#ffb800]"
        >
          {fields.map((f) => show(f.value)).join(" · ")} mm
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={10}
        className="w-[min(19rem,calc(100vw-1.25rem))] space-y-2 rounded-2xl border-[#302e2c] bg-[#1c1b1a] p-3"
      >
        {fields.map((f) => (
          <div key={f.testId} className="space-y-1">
            <MeasureTile
              label={f.label}
              unit="mm"
              size="md"
              step={0.5}
              min={2}
              value={Math.round(f.value * 10) / 10}
              muted={!f.own}
              onChange={f.onChange}
              testId={f.testId}
            />
            {f.onReset && f.own && (
              <button
                type="button"
                data-testid={`${f.testId}-reset`}
                onClick={f.onReset}
                className="h-9 w-full rounded-xl text-[13px] text-[#a8a39d] hover:bg-[#262423]"
              >
                {f.resetLabel ?? "Igual que el cuerpo"}
              </button>
            )}
          </div>
        ))}
      </PopoverContent>
    </Popover>
  );
}
