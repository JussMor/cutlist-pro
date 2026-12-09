"use client";

import {
  SPAN_DEFAULTS,
  hasTurns,
  spanOf,
  totalWidthCm,
  type SpanKind,
} from "@/lib/studio/document";
import { cn } from "@/lib/utils";
import { useStudioStore } from "@/store/studioStore";

import { MeasureTile } from "./MeasureTile";

const SPANS: { kind: SpanKind; label: string; hint: string }[] = [
  { kind: "top", label: "Tapa", hint: "Un tablero corrido encima de todo el mueble (escritorio, mesón)" },
  { kind: "plinth", label: "Zócalo", hint: "Levanta el mueble y agrega un zócalo al frente" },
  { kind: "trim", label: "Marco", hint: "Marco alrededor del frente (tapa marco de puerta)" },
];

/**
 * Dimensions shared by the whole piece. Shown when no cell is selected.
 * The chips add boards that run across the piece; each one shows its own
 * numbers only while it is on.
 */
export function GlobalControlsBar() {
  const doc = useStudioStore((s) => s.doc);
  const set = useStudioStore((s) => s.setGlobals);
  const toggleSpan = useStudioStore((s) => s.toggleSpan);
  const updateSpan = useStudioStore((s) => s.updateSpan);
  const g = doc.globals;
  const top = spanOf(doc, "top");
  const plinth = spanOf(doc, "plinth");
  const trim = spanOf(doc, "trim");
  const setTotalWidth = useStudioStore((s) => s.setTotalWidth);
  // The outer width of the whole piece: typing a number fits every column to
  // it. A piece with a corner has no single width, so the tile is not shown.
  const showTotal = doc.columns.length > 0 && !hasTurns(doc);
  const size = showTotal ? "md" : "lg";

  return (
    <div className="space-y-2">
      <div className={cn("grid gap-2", showTotal ? "grid-cols-3" : "grid-cols-2")}>
        {showTotal && (
          <MeasureTile
            label="Total"
            unit="cm"
            size={size}
            step={0.1}
            min={5}
            value={totalWidthCm(doc)}
            onChange={setTotalWidth}
            testId="global-total-width"
          />
        )}
        <MeasureTile
          label="Depth"
          unit="cm"
          size={size}
          value={g.depth}
          onChange={(v) => set({ depth: v })}
          testId="global-depth"
        />
        <MeasureTile
          label="Thickness"
          unit="mm"
          size={size}
          value={g.thickness}
          onChange={(v) => set({ thickness: v })}
          testId="global-thickness"
        />
      </div>

      {doc.columns.length > 0 && (
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Tableros corridos">
          {SPANS.map(({ kind, label, hint }) => {
            const on = spanOf(doc, kind) != null;
            return (
              <button
                key={kind}
                type="button"
                aria-pressed={on}
                title={hint}
                data-testid={`span-${kind}`}
                onClick={() => toggleSpan(kind)}
                className={cn(
                  "flex h-11 items-center justify-center rounded-2xl text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800]",
                  on
                    ? "bg-[#ffb800]/15 text-[#ffb800]"
                    : "bg-[#161514] text-[#a8a39d] hover:text-[#e7e4df]",
                )}
              >
                {on ? label : `+ ${label}`}
              </button>
            );
          })}
        </div>
      )}

      {top && (
        <div className="grid grid-cols-2 gap-2">
          <MeasureTile
            label="Tapa"
            unit="mm"
            size="md"
            value={top.thickness ?? g.thickness}
            onChange={(v) => updateSpan(top.id, { thickness: v })}
            testId="span-top-thickness"
          />
          <MeasureTile
            label="Vuelo"
            unit="mm"
            size="md"
            min={0}
            value={top.overhang ?? 0}
            onChange={(v) => updateSpan(top.id, { overhang: v })}
            testId="span-top-overhang"
          />
        </div>
      )}

      {plinth && (
        <MeasureTile
          label="Zócalo"
          unit="cm"
          size="md"
          value={plinth.height ?? SPAN_DEFAULTS.plinthHeight}
          onChange={(v) => updateSpan(plinth.id, { height: v })}
          testId="span-plinth-height"
        />
      )}

      {trim && (
        <div className="grid grid-cols-3 gap-2">
          <MeasureTile
            label="Marco"
            unit="cm"
            size="md"
            value={trim.height ?? SPAN_DEFAULTS.trimWidth}
            onChange={(v) => updateSpan(trim.id, { height: v })}
            testId="span-trim-width"
          />
          <MeasureTile
            label="Grosor"
            unit="mm"
            size="md"
            min={3}
            value={trim.thickness ?? SPAN_DEFAULTS.trimThickness}
            onChange={(v) => updateSpan(trim.id, { thickness: v })}
            testId="span-trim-thickness"
          />
          <button
            type="button"
            aria-pressed={trim.sides === 2}
            title="Marco en una cara o en las dos caras del muro"
            data-testid="span-trim-sides"
            onClick={() => updateSpan(trim.id, { sides: trim.sides === 2 ? 1 : 2 })}
            className="flex flex-col items-start justify-center rounded-2xl bg-[#161514] px-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800]"
          >
            <span className="text-[13px] text-[#a8a39d]">Caras</span>
            <span className="text-[28px] leading-[1.15] font-medium text-[#ffb800] tabular-nums sm:text-[32px]">
              {trim.sides === 2 ? 2 : 1}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
