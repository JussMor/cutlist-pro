"use client";

import { Eye, EyeOff, Layers, Link, Ruler, Undo2, Unlink, X } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { MAX_MODULE_HEIGHT_CM } from "@/lib/studio/document";
import type { StudioColumn } from "@/lib/studio/document";
import { boardLabel, buildAssembly, previewBoardJoin } from "@/lib/studio/geometry";
import { cn } from "@/lib/utils";
import { SHOW_MEASURES_KEY, useStudioStore } from "@/store/studioStore";

import { ViewToolbar } from "../ViewToolbar";

const LETTERS = "ABCDEFGHIJ";

function colModuleCount(col: StudioColumn): number {
  let count = 1;
  let cumH = 0;
  for (const cell of col.cells) {
    if (cumH > 0 && cumH + cell.height > MAX_MODULE_HEIGHT_CM) { count++; cumH = 0; }
    cumH += cell.height;
  }
  return count;
}

const Scene = dynamic(() => import("./Scene"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center text-xs text-[#8f8a85]">
      Cargando vista 3D…
    </div>
  ),
});

export function Viewer3D() {
  const doc = useStudioStore((s) => s.doc);
  const mode = useStudioStore((s) => s.renderMode);
  const colorMode = useStudioStore((s) => s.colorMode);
  const setGlobals = useStudioStore((s) => s.setGlobals);
  const toggleRemovedBoard = useStudioStore((s) => s.toggleRemovedBoard);
  const showMeasures = useStudioStore((s) => s.showMeasures);
  const joinBoards = useStudioStore((s) => s.joinBoards);
  const separateBoards = useStudioStore((s) => s.separateBoards);

  // Boards picked to be joined in the exploded view: up to two.
  const [picked, setPicked] = useState<string[]>([]);
  useEffect(() => {
    if (mode !== "expanded") setPicked([]);
  }, [mode]);
  // A pick whose board is gone (the design changed) is dropped.
  const keys = useMemo(() => new Set(buildAssembly(doc).map((b) => b.key)), [doc]);
  const live = picked.filter((k) => keys.has(k));
  const pickBoard = useCallback((key: string | null) => {
    setPicked((current) => {
      if (key == null) return [];
      if (current.includes(key)) return current.filter((k) => k !== key);
      return [...current, key].slice(-2);
    });
  }, []);
  const join = useMemo(
    () => (live.length === 2 ? previewBoardJoin(doc, live[0], live[1]) : null),
    [doc, live],
  );
  const joinedPick = live.length === 1 && live[0].startsWith("join:") ? live[0] : null;
  const setShowMeasures = useStudioStore((s) => s.setShowMeasures);
  // The choice to hide the measure tags is remembered on this device.
  useEffect(() => {
    if (window.localStorage.getItem(SHOW_MEASURES_KEY) === "0") setShowMeasures(false);
  }, [setShowMeasures]);

  // Boards removed one by one, with a readable name so they can be put back.
  const removedBoards = useMemo(() => {
    const keys = doc.globals.removedBoards ?? [];
    if (keys.length === 0) return [];
    const byKey = new Map(buildAssembly(doc).map((b) => [b.key, b]));
    return keys.flatMap((key) => {
      const box = byKey.get(key);
      return box ? [{ key, label: boardLabel(box) }] : [];
    });
  }, [doc]);

  const hiddenPanels = useMemo(
    () => doc.globals.hiddenBackPanels ?? [],
    [doc.globals.hiddenBackPanels],
  );
  const hiddenSet = useMemo(() => new Set(hiddenPanels), [hiddenPanels]);
  const hiddenCount = hiddenPanels.length + removedBoards.length;

  // ── Back panel visibility helpers ─────────────────────────────────────────
  const backPanelItems = useMemo(() => {
    // Columns whose individual back panels are replaced by a grouped spanning back
    const groupedColIds = new Set<string>();
    for (const key of doc.globals.openJoints ?? []) {
      const sep = key.indexOf(":");
      if (sep >= 0) { groupedColIds.add(key.slice(0, sep)); groupedColIds.add(key.slice(sep + 1)); }
    }

    const items: { key: string; label: string; isHidden: boolean }[] = [];

    // Individual back panels — skip cells belonging to grouped column pairs
    doc.columns.forEach((col, ci) => {
      if (groupedColIds.has(col.id)) return;
      col.cells.forEach((cell, idx) => {
        const key = `${col.id}/${cell.id}`;
        items.push({ key, label: `Columna ${ci + 1} – Sección ${idx + 1}`, isHidden: hiddenSet.has(key) });
      });
    });

    // Grouped back panels — one per module per grouped pair
    for (const joint of doc.globals.openJoints ?? []) {
      const sep = joint.indexOf(":");
      if (sep < 0) continue;
      const leftColId = joint.slice(0, sep);
      const rightColId = joint.slice(sep + 1);
      const ciL = doc.columns.findIndex((c) => c.id === leftColId);
      const ciR = doc.columns.findIndex((c) => c.id === rightColId);
      if (ciL < 0 || ciR < 0) continue;
      const maxMi = Math.max(colModuleCount(doc.columns[ciL]), colModuleCount(doc.columns[ciR]));
      for (let mi = 0; mi < maxMi; mi++) {
        const key = `grouped/${leftColId}/${rightColId}/m${mi}`;
        const colLabel = `${LETTERS[ciL] ?? ciL + 1}+${LETTERS[ciR] ?? ciR + 1}`;
        const label = maxMi > 1 ? `Columnas ${colLabel} – Módulo ${mi + 1}` : `Columnas ${colLabel}`;
        items.push({ key, label, isHidden: hiddenSet.has(key) });
      }
    }

    return items;
  }, [doc.columns, doc.globals.openJoints, hiddenSet]);

  const toggleBackPanel = useCallback(
    (key: string) => {
      const current = doc.globals.hiddenBackPanels ?? [];
      const next = current.includes(key)
        ? current.filter((k) => k !== key)
        : [...current, key];
      setGlobals({ hiddenBackPanels: next });
    },
    [doc.globals.hiddenBackPanels, setGlobals],
  );

  const hideAll = useCallback(() => {
    setGlobals({ hiddenBackPanels: backPanelItems.map((p) => p.key) });
  }, [backPanelItems, setGlobals]);

  const showAll = useCallback(() => {
    setGlobals({ hiddenBackPanels: [] });
  }, [setGlobals]);

  return (
    <div className="relative h-full w-full">
      <Scene
        doc={doc}
        mode={mode}
        colorMode={colorMode}
        showMeasures={showMeasures}
        onToggleBackPanel={mode === "expanded" ? toggleBackPanel : undefined}
        onToggleBoard={mode === "expanded" ? toggleRemovedBoard : undefined}
        pickedKeys={live}
        onPickBoard={mode === "expanded" ? pickBoard : undefined}
      />

      {/* Join two boards: tap one, tap the other, then Unir. */}
      {mode === "expanded" && live.length > 0 && (
        <div className="pointer-events-auto absolute inset-x-3 bottom-3 z-10 flex justify-center" data-testid="viewer-join-bar">
          <div className="flex max-w-md items-center gap-2 rounded-2xl bg-[#242221]/95 py-2 pr-2 pl-3.5 text-[13px] text-[#e7e4df] shadow-lg shadow-black/30 backdrop-blur">
            <p className="min-w-0 flex-1" data-testid="viewer-join-text">
              {joinedPick
                ? "Tabla unida."
                : join == null
                  ? "Toca otra tabla para unirla con esta."
                  : join.ok
                    ? `Unidas miden ${join.sizeCm[0]} × ${join.sizeCm[1]} cm.${
                        join.grows ? ` La más angosta crece de ${join.grows.fromCm} a ${join.grows.toCm} cm.` : ""
                      }`
                    : join.reason}
            </p>
            {joinedPick && (
              <button
                type="button"
                data-testid="viewer-separate"
                onClick={() => {
                  separateBoards(joinedPick);
                  setPicked([]);
                }}
                className="flex h-10 items-center gap-1.5 rounded-xl bg-[#ffb800] px-3.5 font-semibold text-[#17120a]"
              >
                <Unlink className="size-4" /> Separar
              </button>
            )}
            {join?.ok && (
              <button
                type="button"
                data-testid="viewer-join"
                onClick={() => {
                  joinBoards(live[0], live[1]);
                  setPicked([]);
                }}
                className="flex h-10 items-center gap-1.5 rounded-xl bg-[#ffb800] px-3.5 font-semibold text-[#17120a]"
              >
                <Link className="size-4" /> Unir
              </button>
            )}
            <button
              type="button"
              aria-label="Soltar las tablas elegidas"
              data-testid="viewer-join-cancel"
              onClick={() => setPicked([])}
              className="flex size-10 items-center justify-center rounded-xl text-[#a8a39d] hover:bg-[#302e2c] hover:text-[#f2efea]"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      )}

      {/* View toggles float over the 3D pane, next to what they change. */}
      <ViewToolbar
        className="absolute top-3 right-3 z-10"
      />

      {mode === "expanded" && (
        <div className="pointer-events-auto absolute top-[68px] right-3 z-10 flex flex-col gap-1.5">
          <button
            type="button"
            title={showMeasures ? "Ocultar medidas" : "Mostrar medidas"}
            aria-label="Medidas sobre las piezas"
            aria-pressed={showMeasures}
            data-testid="viewer-measures"
            onClick={() => setShowMeasures(!showMeasures)}
            className={cn(
              "flex size-11 items-center justify-center rounded-full shadow-lg shadow-black/20 backdrop-blur transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800]",
              showMeasures
                ? "bg-[#f2efea] text-[#161514]"
                : "bg-[#242221]/95 text-[#a8a39d] hover:text-[#f2efea]",
            )}
          >
            <Ruler className="size-4" />
          </button>
          {/* Back panels visibility menu */}
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                title="Gestionar piezas visibles"
                aria-label="Gestionar piezas visibles"
                data-testid="viewer-layers"
                className="relative flex size-11 items-center justify-center rounded-full bg-[#242221]/95 text-[#a8a39d] shadow-lg shadow-black/20 backdrop-blur transition-colors hover:text-[#f2efea] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800]"
              >
                <Layers className="size-4" />
                {hiddenCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-[#ffb800] text-[9px] font-bold text-[#17120a]">
                    {hiddenCount}
                  </span>
                )}
              </button>
            </PopoverTrigger>
            <PopoverContent
              align="end"
              side="bottom"
              className="w-56 border-[#2b2928] bg-[#171615] p-3"
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#e7e4df]">
                  Fondos
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={showAll}
                    className="text-[10px] text-[#9a958f] hover:text-[#e7e4df]"
                  >
                    ver todos
                  </button>
                  <span className="text-[#4a4744]">·</span>
                  <button
                    type="button"
                    onClick={hideAll}
                    className="text-[10px] text-[#9a958f] hover:text-[#e7e4df]"
                  >
                    ocultar todos
                  </button>
                </div>
              </div>
              {backPanelItems.length === 0 ? (
                <p className="py-2 text-center text-[11px] text-[#6b6763]">
                  Sin piezas
                </p>
              ) : (
                <div className="max-h-52 space-y-0.5 overflow-y-auto">
                  {backPanelItems.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => toggleBackPanel(item.key)}
                      className={cn(
                        "flex w-full items-center justify-between rounded px-2 py-1.5 text-left transition hover:bg-[#242221]",
                        item.isHidden ? "text-[#6b6763]" : "text-[#a8a39d]",
                      )}
                    >
                      <span className="text-xs">{item.label}</span>
                      {item.isHidden ? (
                        <EyeOff className="size-3.5 shrink-0 text-[#ffb800]" />
                      ) : (
                        <Eye className="size-3.5 shrink-0" />
                      )}
                    </button>
                  ))}
                </div>
              )}
              {removedBoards.length > 0 && (
                <div className="mt-3 border-t border-[#2b2928] pt-2.5">
                  <span className="text-xs font-semibold text-[#e7e4df]">
                    Piezas quitadas
                  </span>
                  <div className="mt-1 max-h-40 space-y-0.5 overflow-y-auto">
                    {removedBoards.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        data-testid="viewer-restore-board"
                        title="Volver a poner esta pieza"
                        onClick={() => toggleRemovedBoard(item.key)}
                        className="flex min-h-9 w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-[#a8a39d] transition hover:bg-[#242221] hover:text-[#e7e4df]"
                      >
                        <span className="text-xs">{item.label}</span>
                        <Undo2 className="size-3.5 shrink-0 text-[#ffb800]" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <p className="mt-2.5 text-[10px] text-[#8f8a85]">
                Toca dos piezas para unirlas. Mantén presionada una pieza para quitarla o volver a ponerla.
              </p>
            </PopoverContent>
          </Popover>
        </div>
      )}
    </div>
  );
}
