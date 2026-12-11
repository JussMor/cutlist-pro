"use client";

import { ListOrdered } from "lucide-react";
import { useState } from "react";

import { Swatch } from "@/components/studio/materials/SheetPicker";
import type { CutResult } from "@/lib/domain/types";
import { placedLabel, sheetsByMaterial } from "@/lib/studio/cutplan";
import type { SavedOptimization } from "@/lib/studio/document";
import { inkOn, melamineColor, shortSheetName } from "@/lib/studio/materials";
import { cn } from "@/lib/utils";

import { fmt } from "./PartsList";

function Stat({ label, value, unit, strong, testId }: { label: string; value: string; unit?: string; strong?: boolean; testId: string }) {
  return (
    <div className="min-w-0 rounded-2xl bg-[#161514] px-3.5 pt-2.5 pb-2">
      <div className="truncate text-[12px] text-[#a8a39d]">{label}</div>
      <div
        data-testid={testId}
        className={cn(
          "truncate text-[26px] leading-tight font-medium tracking-tight tabular-nums",
          strong ? "text-[#ffb800]" : "text-[#f2efea]",
        )}
      >
        {value}
        {unit && <span className="ml-0.5 text-[14px] text-[#8f8a85]">{unit}</span>}
      </div>
    </div>
  );
}

function usedPercent(sheet: CutResult["sheets"][number]): number {
  const area = sheet.sheet.L * sheet.sheet.W;
  if (area <= 0) return 0;
  return Math.min(100, (sheet.placed.reduce((sum, p) => sum + p.w * p.h, 0) / area) * 100);
}

const money = (v: number) => `$${v.toFixed(2)}`;

function savedText(savedAt: number): string {
  return new Date(savedAt).toLocaleString("es", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** The saved optimization: totals, sheets per color, every sheet drawn, and the price. */
export function CutResultView({
  saved,
  stale,
  unsaved,
  flagged,
}: {
  /** Optimizer panel ids of parts cut from a sheet of another thickness. */
  flagged?: Set<string>;
  saved: SavedOptimization;
  /** The project changed after this result. */
  stale: boolean;
  /** The result could not be stored with the project. */
  unsaved?: string | null;
}) {
  const [steps, setSteps] = useState(false);
  const { result, labels } = saved;
  const cost = result.totalCost;
  const materials = sheetsByMaterial(result);
  const numberOf = new Map<number, number>();

  return (
    <div className={cn("space-y-3", stale && "opacity-70")} data-testid="cut-result" data-stale={stale}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Planchas" value={String(result.sheets.length)} strong testId="stat-sheets" />
        <Stat label="Desperdicio" value={result.stats.wastePercent.toFixed(1)} unit="%" testId="stat-waste" />
        <Stat label="Cortes" value={String(result.stats.totalCuts)} testId="stat-cuts" />
        <Stat label="Total" value={cost ? money(cost.total) : "–"} strong testId="stat-total" />
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {materials.map(({ sheet, count }) => (
          <span
            key={sheet.odooId}
            data-testid="result-material"
            data-sheet-id={sheet.odooId}
            className="flex items-center gap-1.5 rounded-full bg-[#161514] py-1 pr-2.5 pl-1 text-[12px] text-[#f2efea]"
          >
            <Swatch color={melamineColor(sheet.name)} className="size-5 rounded-full" />
            <span className="max-w-40 truncate">{shortSheetName(sheet.name)}</span>
            <span className="font-semibold tabular-nums text-[#ffb800]">×{count}</span>
          </span>
        ))}
        <button
          type="button"
          aria-pressed={steps}
          data-testid="result-steps"
          onClick={() => setSteps((v) => !v)}
          className={cn(
            "ml-auto flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[12px]",
            steps ? "bg-[#ffb800] text-[#17120a]" : "bg-[#161514] text-[#d7d2c8] hover:bg-[#262423]",
          )}
        >
          <ListOrdered className="size-3.5" />
          Pasos de corte
        </button>
      </div>

      <p className="text-[12px] text-[#8f8a85]" data-testid="result-saved">
        {unsaved ? (
          <span className="text-[#e0a200]">{unsaved}</span>
        ) : (
          <>Guardada con el proyecto · {savedText(saved.savedAt)}</>
        )}
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        {result.sheets.map((placedSheet, index) => {
          const { sheet } = placedSheet;
          const n = (numberOf.get(sheet.odooId) ?? 0) + 1;
          numberOf.set(sheet.odooId, n);
          const total = materials.find((m) => m.sheet.odooId === sheet.odooId)?.count ?? 1;
          const color = melamineColor(sheet.name);
          const ink = inkOn(color);
          return (
            <figure
              key={`${sheet.odooId}-${index}`}
              data-testid="result-sheet"
              data-sheet-id={sheet.odooId}
              className="min-w-0 rounded-2xl bg-[#161514] p-3"
            >
              <figcaption className="mb-2 flex items-center gap-2">
                <Swatch color={color} className="size-6 rounded-lg" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-[#f2efea]">
                    {shortSheetName(sheet.name)}
                  </span>
                  <span className="block text-[11px] text-[#8f8a85]">
                    {total > 1 ? `${n} de ${total} · ` : ""}
                    {fmt(sheet.L)} × {fmt(sheet.W)} cm · {usedPercent(placedSheet).toFixed(0)}% usado
                  </span>
                </span>
              </figcaption>
              <svg
                viewBox={`-1 -1 ${sheet.W + 2} ${sheet.L + 2}`}
                role="img"
                aria-label={`Plancha ${index + 1}: ${sheet.name}`}
                className="block w-full"
                preserveAspectRatio="xMidYMid meet"
              >
                <rect x="0" y="0" width={sheet.W} height={sheet.L} rx="1" fill="#0f0e0d" stroke="#3a3735" strokeWidth="0.8" />
                {placedSheet.placed.map((p, i) => {
                  const roomy = p.w >= 26 && p.h >= 13;
                  const tight = !roomy && p.w >= 13 && p.h >= 26;
                  return (
                    <g key={`${p.panelId}-${i}`}>
                      <rect x={p.x} y={p.y} width={p.w} height={p.h} fill={color} stroke="#0f0e0d" strokeWidth="0.7" />
                      {flagged?.has(p.panelId.slice(0, p.panelId.lastIndexOf("-"))) && (
                        <rect
                          x={p.x + 0.9} y={p.y + 0.9} width={Math.max(0, p.w - 1.8)} height={Math.max(0, p.h - 1.8)}
                          fill="none" stroke="#ffb800" strokeWidth="1.6" strokeDasharray="3 1.5"
                          data-testid="result-wrong-thickness"
                        >
                          <title>Grosor distinto al de la plancha</title>
                        </rect>
                      )}
                      {(roomy || tight) && (
                        <g transform={tight ? `translate(${p.x + p.w} ${p.y}) rotate(90)` : `translate(${p.x} ${p.y})`}>
                          <text x="2.2" y="6.5" fontSize="5" fontWeight="600" fill={ink}>
                            {placedLabel(labels, p.panelId).split(" ")[0]}
                          </text>
                          <text x="2.2" y="11.8" fontSize="4.2" fill={ink} opacity="0.75">
                            {fmt(p.h)} × {fmt(p.w)}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}
                {steps &&
                  (placedSheet.cutSteps ?? []).map((step) => {
                    const mx = (step.x1 + step.x2) / 2;
                    const my = (step.y1 + step.y2) / 2;
                    return (
                      <g key={`cut-${step.order}-${step.panelId}`}>
                        <line x1={step.x1} y1={step.y1} x2={step.x2} y2={step.y2} stroke="#ff5a4d" strokeWidth="0.7" strokeDasharray="2 1.2" />
                        <circle cx={mx} cy={my} r="2.6" fill="#161514" stroke="#ff5a4d" strokeWidth="0.5" />
                        <text x={mx} y={my + 1.1} fontSize="3.2" textAnchor="middle" fill="#f2efea">
                          {step.order}
                        </text>
                      </g>
                    );
                  })}
              </svg>
              {steps && (
                <ol className="mt-2 max-h-40 space-y-0.5 overflow-auto pr-1 text-[11px] text-[#a8a39d]">
                  {(placedSheet.cutSteps ?? []).map((step) => (
                    <li key={`step-${step.order}-${step.panelId}`}>
                      <span className="text-[#f2efea]">{step.order}.</span>{" "}
                      {step.orientation === "vertical" ? "Vertical" : "Horizontal"}, {fmt(step.length)} cm ·{" "}
                      {placedLabel(labels, step.panelId)}
                    </li>
                  ))}
                </ol>
              )}
            </figure>
          );
        })}
      </div>

      {cost && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-2xl bg-[#161514] px-3.5 py-3 text-[13px] sm:grid-cols-4" data-testid="result-cost">
          {(
            [
              ["Material", cost.material],
              ["Cortes", cost.cutting],
              [`Canto · ${result.stats.totalBandingLength.toFixed(1)} m`, cost.banding],
              ["Margen", cost.margin],
            ] as [string, number][]
          ).map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="truncate text-[#8f8a85]">{label}</dt>
              <dd className="font-medium tabular-nums text-[#f2efea]">{money(value)}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
