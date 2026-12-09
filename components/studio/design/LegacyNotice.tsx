"use client";

import { Blocks } from "lucide-react";

import type { LegacyMode } from "@/lib/studio/migrate";
import { useStudioStore } from "@/store/studioStore";

const NAMES: Record<LegacyMode, string> = {
  desk: "Escritorio",
  door: "Puerta",
  column: "Columna",
};

const NOT_CARRIED: Record<LegacyMode, string> = {
  desk: "El faldón, el panel frontal, las patas cuadradas y el retiro de patas no se copian.",
  door: "El estilo, los travesaños y las holguras no se copian.",
  column: "Las repisas, los cajones y los lados parciales no se copian.",
};

/**
 * Shown instead of the builder for a project saved with one of the old modes.
 * Nothing changes until the user taps the button, and nothing is stored until
 * they save.
 */
export function LegacyNotice({ mode }: { mode: LegacyMode }) {
  const convert = useStudioStore((s) => s.convertLegacy);
  return (
    <div className="flex h-full items-center justify-center p-6">
      <div className="max-w-sm rounded-3xl bg-[#1f1d1c] p-6 text-center" data-testid="legacy-notice">
        <h2 className="text-base font-semibold text-[#f2efea]">
          Este proyecto usa el modo {NAMES[mode]} anterior
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#a8a39d]">
          Ahora todo se arma con bloques. Puedes convertirlo y seguir editando con las
          medidas principales. {NOT_CARRIED[mode]}
        </p>
        <p className="mt-2 text-sm leading-relaxed text-[#a8a39d]">
          El proyecto guardado no cambia hasta que presiones Save.
        </p>
        <button
          type="button"
          onClick={convert}
          data-testid="legacy-convert"
          className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#ffb800] px-4 text-sm font-semibold text-[#17120a] transition-colors hover:bg-[#ffc533] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800]"
        >
          <Blocks className="size-4" />
          Convertir a bloques
        </button>
      </div>
    </div>
  );
}
