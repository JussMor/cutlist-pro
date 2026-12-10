"use client";

import { Check, ChevronDown, ChevronUp, Trash2 } from "lucide-react";

import { SPAN_DEFAULTS, spanColumnRange, spanLevelCm, spanLevels, spanOf, type SpanKind } from "@/lib/studio/document";
import { cn } from "@/lib/utils";
import { casingParts } from "@/lib/studio/doorParts";
import { useStudioStore } from "@/store/studioStore";

import { FrameParts } from "./FrameParts";
import { MeasureTile } from "./MeasureTile";

export const SPAN_LABELS: Record<SpanKind, { label: string; hint: string }> = {
  top: { label: "Tapa", hint: "Un tablero corrido encima de todo el mueble (escritorio, mesón)" },
  plinth: { label: "Zócalo", hint: "Levanta el mueble y agrega un zócalo al frente" },
  trim: { label: "Tapa marco", hint: "Marco exterior: la moldura sobre la pared, alrededor de la puerta" },
};

/**
 * Sizes of one whole-piece board (top, plinth or frame). Shown while that
 * board is open: after tapping it, or its chip, on the drawing.
 */
export function SpanInspector({ kind }: { kind: SpanKind }) {
  const doc = useStudioStore((s) => s.doc);
  const toggleSpan = useStudioStore((s) => s.toggleSpan);
  const updateSpan = useStudioStore((s) => s.updateSpan);
  const selectSpan = useStudioStore((s) => s.selectSpan);
  const stepSpanLevel = useStudioStore((s) => s.stepSpanLevel);
  const toggleSpanColumn = useStudioStore((s) => s.toggleSpanColumn);
  const span = spanOf(doc, kind);
  if (!span) return null;
  // Heights the top can sit at: the top of every block. One height = nothing to choose.
  const levels = kind === "top" ? spanLevels(doc, span) : [];
  const level = kind === "top" ? spanLevelCm(doc, span) : 0;
  const [from, to] = spanColumnRange(doc, span);
  const stepButton =
    "flex size-11 items-center justify-center rounded-full bg-[#242221] text-[#e7e4df] transition-colors hover:bg-[#2f2d2b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800] disabled:opacity-35 disabled:hover:bg-[#242221]";
  const g = doc.globals;
  const { label } = SPAN_LABELS[kind];

  return (
    <div className="space-y-2" data-testid="span-inspector">
      {kind === "top" && (
        <div className="grid grid-cols-2 gap-2">
          <MeasureTile
            label="Tapa"
            unit="mm"
            size="lg"
            value={span.thickness ?? g.thickness}
            onChange={(v) => updateSpan(span.id, { thickness: v })}
            testId="span-top-thickness"
          />
          <MeasureTile
            label="Vuelo"
            unit="mm"
            size="lg"
            min={0}
            value={span.overhang ?? 0}
            onChange={(v) => updateSpan(span.id, { overhang: v })}
            testId="span-top-overhang"
          />
          {doc.columns.length > 1 && (
            <div
              className="col-span-2 flex items-center gap-1.5 rounded-2xl bg-[#161514] px-3.5 py-2.5"
              role="group"
              aria-label="Columnas que cubre la tapa"
              title="Toca una columna para que la tapa la cubra o termine en ella"
            >
              <span className="mr-1 text-[13px] text-[#a8a39d]">Cubre</span>
              {doc.columns.map((column, i) => {
                const on = i >= from && i <= to;
                return (
                  <button
                    key={column.id}
                    type="button"
                    aria-pressed={on}
                    aria-label={`Columna ${String.fromCharCode(65 + (i % 26))}`}
                    data-testid={`span-top-column-${i}`}
                    onClick={() => toggleSpanColumn(span.id, i)}
                    className={cn(
                      "flex size-11 items-center justify-center rounded-full text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800]",
                      on ? "bg-[#ffb800]/15 text-[#ffb800]" : "border border-dashed border-[#4a4744] text-[#8f8a85] hover:text-[#e7e4df]",
                    )}
                  >
                    {String.fromCharCode(65 + (i % 26))}
                  </button>
                );
              })}
            </div>
          )}
          {levels.length > 1 && (
            <div
              className="col-span-2 flex items-center justify-between gap-2 rounded-2xl bg-[#161514] px-3.5 py-2.5"
              role="group"
              aria-label="Altura de la tapa"
              title="La tapa se apoya en un bloque. Lo que agregas encima queda sobre la tapa."
            >
              <div className="min-w-0">
                <div className="text-[13px] text-[#a8a39d]">Altura (cm)</div>
                <output
                  data-testid="span-top-level"
                  aria-live="polite"
                  className="text-[28px] leading-[1.15] font-medium text-[#ffb800] tabular-nums sm:text-[32px]"
                >
                  {level}
                </output>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  aria-label="Bajar la tapa un bloque"
                  data-testid="span-top-level-down"
                  disabled={level <= levels[0].at + 0.05}
                  onClick={() => stepSpanLevel(span.id, -1)}
                  className={stepButton}
                >
                  <ChevronDown className="size-5" />
                </button>
                <button
                  type="button"
                  aria-label="Subir la tapa un bloque"
                  data-testid="span-top-level-up"
                  disabled={level >= levels[levels.length - 1].at - 0.05}
                  onClick={() => stepSpanLevel(span.id, 1)}
                  className={stepButton}
                >
                  <ChevronUp className="size-5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {kind === "plinth" && (
        <MeasureTile
          label="Zócalo"
          unit="cm"
          size="lg"
          value={span.height ?? SPAN_DEFAULTS.plinthHeight}
          onChange={(v) => updateSpan(span.id, { height: v })}
          testId="span-plinth-height"
        />
      )}

      {kind === "trim" && (
        <div className="grid grid-cols-3 gap-2">
          <MeasureTile
            label="Marco"
            unit="cm"
            size="md"
            value={span.height ?? SPAN_DEFAULTS.trimWidth}
            onChange={(v) => updateSpan(span.id, { height: v })}
            testId="span-trim-width"
          />
          <MeasureTile
            label="Grosor"
            unit="mm"
            size="md"
            min={3}
            value={span.thickness ?? SPAN_DEFAULTS.trimThickness}
            onChange={(v) => updateSpan(span.id, { thickness: v })}
            testId="span-trim-thickness"
          />
          <button
            type="button"
            aria-pressed={span.sides === 2}
            title="Marco en una cara o en las dos caras del muro"
            data-testid="span-trim-sides"
            onClick={() => updateSpan(span.id, { sides: span.sides === 2 ? 1 : 2 })}
            className="flex flex-col items-start justify-center rounded-2xl bg-[#161514] px-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800]"
          >
            <span className="text-[13px] text-[#a8a39d]">Caras</span>
            <span className="text-[28px] leading-[1.15] font-medium text-[#ffb800] tabular-nums sm:text-[32px]">
              {span.sides === 2 ? 2 : 1}
            </span>
          </button>
        </div>
      )}

      {/* Hide one leg or the head: a door against a side wall, a door under a beam. */}
      {kind === "trim" && <FrameParts parts={casingParts(doc, span.id)} testId="casing-part" />}

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          data-testid="span-remove"
          onClick={() => {
            toggleSpan(kind);
            selectSpan(null);
          }}
          className="flex h-11 items-center justify-center gap-2 rounded-2xl bg-[#161514] text-sm font-medium text-[#e8a9a2] transition-colors hover:bg-[#3a1512] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800]"
        >
          <Trash2 className="size-4" />
          Quitar {label.toLowerCase()}
        </button>
        <button
          type="button"
          data-testid="span-done"
          onClick={() => selectSpan(null)}
          className="flex h-11 items-center justify-center gap-2 rounded-2xl bg-[#242221] text-sm font-medium text-[#e7e4df] transition-colors hover:bg-[#2f2d2b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800]"
        >
          <Check className="size-4" />
          Listo
        </button>
      </div>
    </div>
  );
}
