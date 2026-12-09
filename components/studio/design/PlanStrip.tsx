"use client";

import { Check } from "lucide-react";

import {
  columnRuns,
  planShape,
  runDepthCm,
  runWidthCm,
  type PlanShape,
} from "@/lib/studio/document";
import { planFootprints } from "@/lib/studio/geometry";
import { cn } from "@/lib/utils";
import { useStudioStore } from "@/store/studioStore";

import { FACADE_PALETTES } from "./GridCell";
import { MeasureTile } from "./MeasureTile";

const SHAPES: { shape: PlanShape; label: string; hint: string; glyph: string }[] = [
  { shape: "straight", label: "Recta", hint: "El mueble va en línea recta", glyph: "M2 5h16v6H2z" },
  {
    shape: "l",
    label: "L",
    hint: "El mueble dobla una esquina: un lado principal y un retorno",
    glyph: "M2 2h16v12h-5V7H2z",
  },
  {
    shape: "u",
    label: "U",
    hint: "El mueble dobla dos esquinas: un lado al centro y uno a cada extremo",
    glyph: "M2 2h16v12h-5V7H7v7H2z",
  },
];

const VIEW_W = 240;
const VIEW_H = 116;
const PAD = 12;
const CAPTION = 12; // room for the "Planta" caption above the drawing
const fmt = (v: number) => (Math.round(v * 10) / 10).toLocaleString("es", { maximumFractionDigits: 1 });

/**
 * The piece seen from above. The front view sets width and height; this strip
 * is where depth and the shape in plan (straight, L, U) are seen and set.
 * A tap on a side opens its length and depth.
 */
export function PlanStrip() {
  const doc = useStudioStore((s) => s.doc);
  const colorMode = useStudioStore((s) => s.colorMode);
  const activeRun = useStudioStore((s) => s.activeRun);
  const selectRun = useStudioStore((s) => s.selectRun);
  const setPlanShape = useStudioStore((s) => s.setPlanShape);

  if (doc.columns.length === 0) return null;
  const pal = FACADE_PALETTES[colorMode];
  const shape = planShape(doc);
  const runs = columnRuns(doc);
  const prints = planFootprints(doc);

  // Back of the main side at the top. A U has its main side in the middle, so
  // its drawing is turned a quarter to put that side at the top as well.
  const turned = shape === "u";
  const view = (x: number, z: number): [number, number] => (turned ? [-z, -x] : [x, -z]);
  const boxes = prints.map((f) => {
    const [ax, ay] = view(f.x0, f.z0);
    const [bx, by] = view(f.x1, f.z1);
    return {
      run: f.run,
      x0: Math.min(ax, bx),
      x1: Math.max(ax, bx),
      y0: Math.min(ay, by),
      y1: Math.max(ay, by),
      front: f.front.map((pt) => view(pt[0], pt[1])),
    };
  });
  const minX = Math.min(...boxes.map((b) => b.x0));
  const minY = Math.min(...boxes.map((b) => b.y0));
  const spanX = Math.max(0.01, Math.max(...boxes.map((b) => b.x1)) - minX);
  const spanY = Math.max(0.01, Math.max(...boxes.map((b) => b.y1)) - minY);
  const k = Math.min((VIEW_W - 2 * PAD) / spanX, (VIEW_H - 2 * PAD - CAPTION) / spanY);
  const ox = (VIEW_W - spanX * k) / 2;
  const oy = CAPTION + (VIEW_H - CAPTION - spanY * k) / 2;
  const px = (x: number) => ox + (x - minX) * k;
  const py = (y: number) => oy + (y - minY) * k;

  return (
    <div
      className="mx-2 flex items-stretch gap-2 rounded-3xl bg-[#1f1d1c] p-2"
      data-testid="plan-strip"
    >
      <div className="flex w-[88px] shrink-0 flex-col gap-1" role="group" aria-label="Forma vista desde arriba">
        {SHAPES.map(({ shape: option, label, hint, glyph }) => {
          const on = shape === option;
          return (
            <button
              key={option}
              type="button"
              title={hint}
              aria-pressed={on}
              data-testid={`plan-shape-${option}`}
              onClick={() => setPlanShape(option)}
              className={cn(
                "relative flex h-9 items-center gap-2 rounded-2xl px-3 text-sm font-medium transition-colors before:absolute before:inset-x-0 before:-inset-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800]",
                on
                  ? "bg-[#ffb800]/15 text-[#ffb800]"
                  : "bg-[#161514] text-[#a8a39d] hover:text-[#e7e4df]",
              )}
            >
              <svg viewBox="0 0 20 16" className="h-4 w-5 shrink-0" aria-hidden>
                <path d={glyph} fill="currentColor" fillOpacity={on ? 0.9 : 0.55} />
              </svg>
              {label}
            </button>
          );
        })}
      </div>

      <div className="relative min-w-0 flex-1 rounded-2xl bg-[#161514]">
        <span className="pointer-events-none absolute top-1.5 left-2.5 text-[11px] text-[#8f8a85]">
          Planta
        </span>
        <svg
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          className="h-[116px] w-full"
          role="group"
          aria-label="El mueble visto desde arriba"
        >
          {boxes.map((b) => {
            const run = runs[b.run];
            const open = activeRun === b.run;
            const w = runWidthCm(doc, run);
            const d = runDepthCm(doc, b.run, run);
            const [f0, f1] = b.front;
            const select = () => selectRun(open ? null : b.run);
            // The label goes along the long edge, and only where it fits.
            const label = `${fmt(w)} × ${fmt(d)}`;
            const need = label.length * 6.2 + 6;
            const wide = (b.x1 - b.x0) * k;
            const tall = (b.y1 - b.y0) * k;
            const upright = wide < need && tall >= need;
            const cx = px((b.x0 + b.x1) / 2);
            const cy = py((b.y0 + b.y1) / 2);
            return (
              <g
                key={b.run}
                role="button"
                tabIndex={0}
                aria-pressed={open}
                aria-label={`Lado ${b.run + 1}: ${fmt(w)} de largo por ${fmt(d)} de fondo. Cambiar medidas`}
                data-testid="plan-run"
                data-run={b.run}
                onClick={select}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" && e.key !== " ") return;
                  e.preventDefault();
                  select();
                }}
                className="cursor-pointer outline-none focus-visible:[&>rect:nth-child(2)]:stroke-white"
              >
                {/* Larger touch area than the outline itself. */}
                <rect
                  x={px(b.x0) - 8}
                  y={py(b.y0) - 8}
                  width={(b.x1 - b.x0) * k + 16}
                  height={(b.y1 - b.y0) * k + 16}
                  fill="transparent"
                />
                <rect
                  x={px(b.x0)}
                  y={py(b.y0)}
                  width={(b.x1 - b.x0) * k}
                  height={(b.y1 - b.y0) * k}
                  fill={pal.frame}
                  fillOpacity={open ? 0.32 : 0.14}
                  stroke={open ? "#ffffff" : pal.frame}
                  strokeOpacity={open ? 1 : 0.55}
                  strokeWidth={open ? 1.5 : 1}
                />
                {/* The edge the fronts are on. */}
                <line
                  x1={px(f0[0])}
                  y1={py(f0[1])}
                  x2={px(f1[0])}
                  y2={py(f1[1])}
                  stroke={pal.frame}
                  strokeWidth={3}
                  strokeLinecap="round"
                />
                {(wide >= need || upright) && (
                <text
                  x={cx}
                  y={cy}
                  transform={upright ? `rotate(-90 ${cx} ${cy})` : undefined}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={12}
                  fill="#f2efea"
                  stroke="#161514"
                  strokeWidth={3}
                  paintOrder="stroke"
                  className="pointer-events-none tabular-nums select-none"
                >
                  {label}
                </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

/** Length and depth of one side of the piece. Shown while that side is open. */
export function RunInspector({ index }: { index: number }) {
  const doc = useStudioStore((s) => s.doc);
  const selectRun = useStudioStore((s) => s.selectRun);
  const setRunDepth = useStudioStore((s) => s.setRunDepth);
  const setRunWidth = useStudioStore((s) => s.setRunWidth);
  const runs = columnRuns(doc);
  const run = runs[index];
  if (!run) return null;

  return (
    <div className="space-y-2" data-testid="run-inspector">
      {runs.length > 1 && (
        <p className="px-1 text-[13px] text-[#a8a39d]">
          Lado {index + 1} de {runs.length}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <MeasureTile
          label="Largo"
          unit="cm"
          size="lg"
          step={0.1}
          min={5}
          value={runWidthCm(doc, run)}
          onChange={(v) => setRunWidth(index, v)}
          testId="run-width"
        />
        <MeasureTile
          label="Fondo"
          unit="cm"
          size="lg"
          step={0.1}
          min={5}
          value={runDepthCm(doc, index, run)}
          onChange={(v) => setRunDepth(index, v)}
          testId="run-depth"
        />
      </div>
      <button
        type="button"
        data-testid="run-done"
        onClick={() => selectRun(null)}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[#242221] text-sm font-medium text-[#e7e4df] transition-colors hover:bg-[#2f2d2b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800]"
      >
        <Check className="size-4" />
        Listo
      </button>
    </div>
  );
}
