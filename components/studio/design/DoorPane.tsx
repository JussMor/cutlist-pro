"use client";

import { Box, ChevronLeft } from "lucide-react";
import { useMemo, useState } from "react";

import { type DoorConfig, type DoorStyle, doorToBoxes } from "@/lib/studio/furnitureGeometry";
import { cn } from "@/lib/utils";
import { useStudioStore } from "@/store/studioStore";

import { Viewer3D } from "../viewer/Viewer3D";

// ─── Config ──────────────────────────────────────────────────────────────────

const STYLE_LABELS: Record<DoorStyle, string> = {
  slab: "Tablero", shaker: "Shaker", "shaker-glass": "Cristal",
};

// ─── Derived geometry helpers ─────────────────────────────────────────────────

function opening(cfg: DoorConfig) {
  return {
    w: cfg.width  + 2 * (cfg.sidesGap  / 10),  // cm
    h: cfg.height + (cfg.topGap + cfg.bottomGap) / 10,  // cm
  };
}

function tapaMarcoQty(cfg: DoorConfig) {
  if (!cfg.tapaMarco) return { legs: 0, heads: 0, pieces: [] as { label: string; w: number; h: number }[] };
  const op   = opening(cfg);
  const tmW  = cfg.tapaMarcoWidth;
  const legH = +(op.h.toFixed(1));
  const headW = +(( op.w + 2 * tmW ).toFixed(1));
  const legQty  = 2 * cfg.tapaMarcoSides;
  const headQty = 1 * cfg.tapaMarcoSides;
  const pieces = [
    { label: `Montante (×${legQty})`,  w: tmW,   h: legH   },
    { label: `Cabecero (×${headQty})`, w: headW, h: tmW    },
  ];
  return { legs: legQty, heads: headQty, pieces };
}

// ─── Diagram ─────────────────────────────────────────────────────────────────

function DoorDiagram({ cfg }: { cfg: DoorConfig }) {
  const VW = 240, VH = 360;
  const pad = 24;

  const op     = opening(cfg);
  const tmWcm  = cfg.tapaMarco ? cfg.tapaMarcoWidth : 0;
  const totalW = op.w + 2 * tmWcm;
  const totalH = op.h + tmWcm;  // head at top
  const scale  = Math.min((VW - pad * 2) / totalW, (VH - pad * 2 - 24) / totalH);

  const opW   = op.w  * scale;
  const opH   = op.h  * scale;
  const tmPx  = tmWcm * scale;
  const sGap  = (cfg.sidesGap  / 10) * scale;
  const tGap  = (cfg.topGap    / 10) * scale;

  const leafW = cfg.width  * scale;
  const leafH = cfg.height * scale;

  // Origins — center the total (opening + tapa marcos)
  const totalWpx  = opW + 2 * tmPx;
  const opX       = (VW - totalWpx) / 2 + tmPx;
  const opY       = pad + tmPx;

  const leafX = opX + sGap;
  const leafY = opY + tGap;

  // Shaker frame dimensions
  const stW   = (cfg.stileWidth / 10) * scale;
  const tR    = (cfg.topRail    / 10) * scale;
  const bR    = (cfg.bottomRail / 10) * scale;
  const inX   = leafX + stW;
  const inW   = leafW - stW * 2;
  const inH   = leafH - tR - bR;
  const midH  = tR * 0.8;
  const midYs = Array.from({ length: cfg.midRails }, (_, i) =>
    leafY + tR + (inH / (cfg.midRails + 1)) * (i + 1) - midH / 2,
  );

  return (
    <svg viewBox={`0 0 ${VW} ${VH}`} className="h-full max-h-80 w-auto">
      {/* ── Tapa marcos ── */}
      {cfg.tapaMarco && (
        <>
          {/* Head */}
          <rect x={opX - tmPx} y={pad} width={opW + 2 * tmPx} height={tmPx}
            fill="#2e2c2a" stroke="#5c5855" strokeWidth="1.2" />
          {/* Left leg */}
          <rect x={opX - tmPx} y={opY} width={tmPx} height={opH}
            fill="#2e2c2a" stroke="#5c5855" strokeWidth="1.2" />
          {/* Right leg */}
          <rect x={opX + opW} y={opY} width={tmPx} height={opH}
            fill="#2e2c2a" stroke="#5c5855" strokeWidth="1.2" />
        </>
      )}

      {/* ── Opening outline (dashed) ── */}
      <rect x={opX} y={opY} width={opW} height={opH}
        fill="none" stroke="#5c5855" strokeWidth="1" strokeDasharray="5 3" />

      {/* ── Door leaf ── */}
      <rect x={leafX} y={leafY} width={leafW} height={leafH}
        fill="#2a2827" stroke="#4a4744" strokeWidth="1.5" rx="1" />

      {/* Shaker / glass frame */}
      {cfg.style !== "slab" && (
        <>
          <rect x={leafX}                y={leafY} width={stW}  height={leafH} fill="#2e2c2a" />
          <rect x={leafX + leafW - stW}  y={leafY} width={stW}  height={leafH} fill="#2e2c2a" />
          <rect x={inX}                  y={leafY} width={inW}  height={tR}    fill="#2e2c2a" />
          <rect x={inX} y={leafY + leafH - bR}     width={inW}  height={bR}    fill="#2e2c2a" />
          <rect x={inX} y={leafY + tR}  width={inW} height={inH}
            fill={cfg.style === "shaker-glass" ? "#111927" : "#2a2827"}
            stroke="#4a4744" strokeWidth="1" />
          {midYs.map((y, i) => (
            <rect key={i} x={inX} y={y} width={inW} height={midH}
              fill="#2e2c2a" stroke="#4a4744" strokeWidth="0.8" />
          ))}
          {cfg.style === "shaker-glass" && (
            <g clipPath="url(#glCp)">
              {Array.from({ length: 10 }, (_, i) => (
                <line key={i}
                  x1={inX + i * (inW / 5)} y1={leafY + tR}
                  x2={inX + i * (inW / 5) - inW / 2} y2={leafY + leafH - bR}
                  stroke="#4a4744" strokeWidth="0.8" opacity="0.4" />
              ))}
            </g>
          )}
          <defs>
            <clipPath id="glCp">
              <rect x={inX} y={leafY + tR} width={inW} height={inH} />
            </clipPath>
          </defs>
        </>
      )}

      {/* ── Batiente gap labels (if > 0) ── */}
      {cfg.sidesGap > 0 && (
        <text x={opX + 2} y={leafY + leafH / 2} fill="#ffb800" fontSize="8" dominantBaseline="middle">
          {cfg.sidesGap}
        </text>
      )}
      {cfg.topGap > 0 && (
        <text x={leafX + leafW / 2} y={opY + 2} fill="#ffb800" fontSize="8" dominantBaseline="hanging" textAnchor="middle">
          {cfg.topGap}
        </text>
      )}

      {/* ── Dimension labels ── */}
      <text x={VW / 2} y={opY + opH + tmPx + 16} textAnchor="middle" fill="#5c5855" fontSize="10">
        hoja {cfg.width} × {cfg.height} cm · cerco {+(op.w.toFixed(1))} × {+(op.h.toFixed(1))} cm
      </text>
    </svg>
  );
}

// ─── Field helpers ────────────────────────────────────────────────────────────

function Field({ label, value, step = 1, onChange }: {
  label: string; value: number; step?: number; onChange: (v: number) => void;
}) {
  return (
    <div className="rounded-xl border border-[#302e2c] bg-[#1c1b1a] p-3">
      <div className="mb-1 text-[11px] uppercase tracking-wide text-[#8f8a85]">{label}</div>
      <input type="number" step={step} value={value}
        onChange={(e) => { const v = parseFloat(e.target.value); if (!isNaN(v)) onChange(v); }}
        className="w-full bg-transparent text-2xl font-semibold text-[#ffb800] outline-none" />
    </div>
  );
}

// ─── Controls ────────────────────────────────────────────────────────────────

function DoorControls({ cfg, set }: {
  cfg: DoorConfig;
  set: <K extends keyof DoorConfig>(k: K, v: DoorConfig[K]) => void;
}) {
  const tm = tapaMarcoQty(cfg);

  return (
    <div className="space-y-4">

      {/* Hoja */}
      <div className="space-y-3">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5c5855]">Hoja</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Ancho (cm)"  value={cfg.width}     onChange={(v) => set("width", v)} />
          <Field label="Alto (cm)"   value={cfg.height}    onChange={(v) => set("height", v)} />
          <Field label="Grosor (mm)" value={cfg.thickness} onChange={(v) => set("thickness", v)} />
        </div>
        <div className="rounded-xl border border-[#302e2c] bg-[#1c1b1a] p-3">
          <div className="mb-2 text-[11px] uppercase tracking-wide text-[#8f8a85]">Estilo</div>
          <div className="flex gap-1.5">
            {(["slab", "shaker", "shaker-glass"] as const).map((s) => (
              <button key={s} type="button" onClick={() => set("style", s)}
                className={cn(
                  "flex-1 rounded-lg border py-1.5 text-xs transition",
                  cfg.style === s
                    ? "border-[#ffb800] bg-[#ffb800]/10 text-[#ffb800]"
                    : "border-[#302e2c] text-[#8f8a85] hover:border-[#5c5855] hover:text-[#e7e4df]",
                )}>
                {STYLE_LABELS[s]}
              </button>
            ))}
          </div>
        </div>
        {cfg.style !== "slab" && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Montante (mm)"  value={cfg.stileWidth}  onChange={(v) => set("stileWidth", v)} />
            <Field label="Trav. sup (mm)" value={cfg.topRail}     onChange={(v) => set("topRail", v)} />
            <Field label="Trav. inf (mm)" value={cfg.bottomRail}  onChange={(v) => set("bottomRail", v)} />
            <div className="rounded-xl border border-[#302e2c] bg-[#1c1b1a] p-3">
              <div className="mb-1 text-[11px] uppercase tracking-wide text-[#8f8a85]">Trav. medios</div>
              <div className="flex items-center gap-2">
                <button type="button" disabled={cfg.midRails <= 0} onClick={() => set("midRails", cfg.midRails - 1)}
                  className="flex size-7 items-center justify-center rounded border border-[#302e2c] text-[#8f8a85] disabled:opacity-30 hover:text-[#e7e4df]">−</button>
                <span className="flex-1 text-center text-2xl font-semibold text-[#ffb800]">{cfg.midRails}</span>
                <button type="button" disabled={cfg.midRails >= 3} onClick={() => set("midRails", cfg.midRails + 1)}
                  className="flex size-7 items-center justify-center rounded border border-[#302e2c] text-[#8f8a85] disabled:opacity-30 hover:text-[#e7e4df]">+</button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Batientes */}
      <div className="space-y-3">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5c5855]">Batientes</p>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Lados (mm)"  value={cfg.sidesGap}   onChange={(v) => set("sidesGap", v)} />
          <Field label="Testa (mm)"  value={cfg.topGap}     onChange={(v) => set("topGap", v)} />
          <Field label="Suelo (mm)"  value={cfg.bottomGap}  onChange={(v) => set("bottomGap", v)} />
        </div>
        <div className="rounded-xl border border-[#302e2c] bg-[#1c1b1a] px-3 py-2 text-xs text-[#8f8a85]">
          Cerco: <span className="text-[#ffb800]">{+(opening(cfg).w.toFixed(1))} × {+(opening(cfg).h.toFixed(1))} cm</span>
        </div>
      </div>

      {/* Tapa marcos */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5c5855]">Tapa marcos</p>
          <button type="button" onClick={() => set("tapaMarco", !cfg.tapaMarco)}
            className={cn("h-4 w-7 rounded-full transition", cfg.tapaMarco ? "bg-[#ffb800]" : "bg-[#302e2c]")}>
            <span className={cn("block h-3 w-3 translate-x-0.5 rounded-full bg-[#1c1b1a] transition", cfg.tapaMarco && "translate-x-3.5")} />
          </button>
        </div>
        {cfg.tapaMarco && (
          <>
            <div className="rounded-xl border border-[#302e2c] bg-[#1c1b1a] p-3">
              <div className="mb-2 text-[11px] uppercase tracking-wide text-[#8f8a85]">Caras de muro</div>
              <div className="flex gap-1.5">
                {([1, 2] as const).map((n) => (
                  <button key={n} type="button" onClick={() => set("tapaMarcoSides", n)}
                    className={cn(
                      "flex-1 rounded-lg border py-1.5 text-xs transition",
                      cfg.tapaMarcoSides === n
                        ? "border-[#ffb800] bg-[#ffb800]/10 text-[#ffb800]"
                        : "border-[#302e2c] text-[#8f8a85] hover:border-[#5c5855] hover:text-[#e7e4df]",
                    )}>
                    {n} cara{n > 1 ? "s" : ""}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Ancho (cm)"  value={cfg.tapaMarcoWidth}     onChange={(v) => set("tapaMarcoWidth", v)} />
              <Field label="Grosor (mm)" value={cfg.tapaMarcoThickness} onChange={(v) => set("tapaMarcoThickness", v)} />
            </div>
            {/* Piece summary */}
            <div className="rounded-xl border border-[#302e2c] bg-[#1c1b1a] p-3 space-y-1.5">
              <div className="text-[11px] uppercase tracking-wide text-[#8f8a85] mb-2">Piezas de tapa marco</div>
              {tm.pieces.map((p) => (
                <div key={p.label} className="flex items-center justify-between text-xs">
                  <span className="text-[#a8a39d]">{p.label}</span>
                  <span className="text-[#ffb800]">{p.w.toFixed(1)} × {p.h.toFixed(1)} cm</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

    </div>
  );
}

// ─── Pane ────────────────────────────────────────────────────────────────────

export function DoorPane() {
  const cfg = useStudioStore((s) => s.doorConfig);
  const setDoorConfig = useStudioStore((s) => s.setDoorConfig);
  const [mobileView, setMobileView] = useState<"2d" | "3d">("2d");
  const set = <K extends keyof DoorConfig>(k: K, v: DoorConfig[K]) =>
    setDoorConfig({ ...cfg, [k]: v });
  const boxes3d = useMemo(() => doorToBoxes(cfg), [cfg]);

  return (
    <div className="h-full">
      {/* ── Mobile ── */}
      <div className="flex h-full flex-col lg:hidden">
        {mobileView === "2d" ? (
          <>
            <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-[#161514] p-4">
              <DoorDiagram cfg={cfg} />
            </div>
            <div className="m-2 overflow-y-auto rounded-3xl bg-[#1f1d1c] p-4">
              <div className="space-y-4">
                <DoorControls cfg={cfg} set={set} />
                <button type="button" onClick={() => setMobileView("3d")}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#353230] bg-[#1c1b1a] py-2.5 text-sm font-medium text-[#a8a39d] transition active:bg-[#242221]">
                  <Box className="size-4" /> Ver en 3D
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="relative m-2 h-[calc(100%-1rem)] overflow-hidden rounded-2xl bg-[#161514]">
            <button type="button" onClick={() => setMobileView("2d")}
              className="absolute left-3 top-3 z-10 flex items-center gap-1.5 rounded-full bg-[#242221]/90 px-3 py-1.5 text-xs font-medium text-[#e7e4df] shadow backdrop-blur">
              <ChevronLeft className="size-3.5" /> Editar
            </button>
            <Viewer3D overrideBoxes={boxes3d} />
          </div>
        )}
      </div>

      {/* ── Desktop ── */}
      <div className="hidden h-full lg:grid lg:grid-cols-2">
        <div className="relative flex min-h-0 flex-col">
          <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-[#161514] p-6">
            <DoorDiagram cfg={cfg} />
          </div>
          <div className="m-2 overflow-y-auto rounded-3xl bg-[#1f1d1c] p-4" style={{ maxHeight: "55%" }}>
            <DoorControls cfg={cfg} set={set} />
          </div>
        </div>
        <div className="relative m-2 ml-0 min-h-[340px] overflow-hidden rounded-2xl bg-[#161514]">
          <Viewer3D overrideBoxes={boxes3d} />
        </div>
      </div>
    </div>
  );
}
