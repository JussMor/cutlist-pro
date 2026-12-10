"use client";

import { Check, Trash2 } from "lucide-react";

import { SPAN_DEFAULTS, spanOf, type SpanKind } from "@/lib/studio/document";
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
  const span = spanOf(doc, kind);
  if (!span) return null;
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
