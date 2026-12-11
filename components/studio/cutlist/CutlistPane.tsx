"use client";

import { ChevronDown, FileDown, Plus, RefreshCw, Scissors, SlidersHorizontal } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Swatch, SheetPicker } from "@/components/studio/materials/SheetPicker";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  fetchStudioDocs,
  loadStudioDoc,
  optimize,
  type StudioDocSummary,
} from "@/lib/api/client";
import type { GrainDirection, GuillotineSplitPreference } from "@/lib/domain/types";
import { panelFitsSheetWithGrain } from "@/lib/optimizer/grain";
import {
  buildCutPlan,
  cutSignature,
  stockShortfalls,
  thicknessMismatches,
  toSavedOptimization,
  unplacedParts,
} from "@/lib/studio/cutplan";
import { buildCutReportHtml } from "@/lib/studio/cutReport";
import { sheetSizeFor, usableSize } from "@/lib/studio/sheets";
import { DEFAULT_CUT_SETUP, type CutSetup, type MaterialGroup, type PartThickness, type StudioDocument } from "@/lib/studio/document";
import { MATERIAL_GROUPS, melamineColor, sheetIdForGroup, shortSheetName } from "@/lib/studio/materials";
import { migrateStudioDocument } from "@/lib/studio/migrate";
import { cn } from "@/lib/utils";
import { usePricingStore } from "@/store/pricingStore";
import { useSheetsStore } from "@/store/sheetsStore";
import { StudioTitleRequiredError, useStudioStore } from "@/store/studioStore";

import { CutResultView } from "./CutResultView";
import { ThicknessChip, type ThicknessField } from "./ThicknessChip";
import { fmt, PartsList } from "./PartsList";

const SHEET_SIZES: { L: number; W: number; note: string }[] = [
  { L: 244, W: 215, note: "Plancha entera" },
  { L: 244, W: 122, note: "Media plancha" },
  { L: 244, W: 61, note: "Un cuarto, a lo largo" },
  { L: 122, W: 122, note: "Un cuarto, cuadrado" },
];

const SPLITS: { id: GuillotineSplitPreference; label: string }[] = [
  { id: "vertical-first", label: "Normal" },
  { id: "horizontal-first", label: "Invertido" },
  { id: "short-side-first", label: "Lado menor" },
  { id: "auto-best", label: "El mejor" },
];

const GRAINS: { id: GrainDirection; label: string }[] = [
  { id: "none", label: "Libre" },
  { id: "vertical", label: "Vertical" },
  { id: "horizontal", label: "Horizontal" },
];

function Chips<T extends string>({
  label,
  items,
  value,
  onChange,
  testId,
}: {
  label: string;
  items: { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  testId: string;
}) {
  return (
    <div>
      <div className="mb-1.5 text-[12px] text-[#a8a39d]">{label}</div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={item.id === value}
            data-testid={`${testId}-${item.id}`}
            onClick={() => onChange(item.id)}
            className={cn(
              "rounded-full px-3 py-1.5 text-[13px] transition-colors",
              item.id === value
                ? "bg-[#ffb800] font-medium text-[#17120a]"
                : "bg-[#262423] text-[#d7d2c8] hover:bg-[#302e2c]",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function CutlistPane() {
  const doc = useStudioStore((s) => s.doc);
  const save = useStudioStore((s) => s.save);
  const setMainMaterial = useStudioStore((s) => s.setMainMaterial);
  const setGroupMaterial = useStudioStore((s) => s.setGroupMaterial);
  const setPartMaterial = useStudioStore((s) => s.setPartMaterial);
  const setCutSetup = useStudioStore((s) => s.setCutSetup);
  const setOptimization = useStudioStore((s) => s.setOptimization);
  const addManualPanel = useStudioStore((s) => s.addManualPanel);
  const updateManualPanel = useStudioStore((s) => s.updateManualPanel);
  const deleteManualPanel = useStudioStore((s) => s.deleteManualPanel);
  const updateBandingOverride = useStudioStore((s) => s.updateBandingOverride);
  const pricing = usePricingStore((s) => s.pricing);

  const catalog = useSheetsStore((s) => s.sheets);
  const catalogLoaded = useSheetsStore((s) => s.loaded);
  const catalogLoading = useSheetsStore((s) => s.loading);
  const catalogError = useSheetsStore((s) => s.error);
  const loadCatalog = useSheetsStore((s) => s.load);

  const [view, setView] = useState<"parts" | "cut">("parts");
  const [optimizing, setOptimizing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unsaved, setUnsaved] = useState<string | null>(null);
  const [projects, setProjects] = useState<StudioDocSummary[]>([]);
  const [extraDocs, setExtraDocs] = useState<Record<string, StudioDocument>>({});
  const [addOpen, setAddOpen] = useState(false);
  const [sizeOpen, setSizeOpen] = useState(false);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    let alive = true;
    fetchStudioDocs()
      .then((list) => alive && setProjects(list))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const setup: CutSetup = useMemo(
    () => ({ ...DEFAULT_CUT_SETUP, ...(doc.cutSetup ?? {}) }),
    [doc.cutSetup],
  );
  const kerf = setup.kerfCm ?? pricing.kerfCm;
  const cutPricing = useMemo(() => ({ ...pricing, kerfCm: kerf }), [pricing, kerf]);
  const extraList = useMemo(() => setup.extras ?? [], [setup.extras]);

  /** Stores the project as it is now; an unnamed project only says so. */
  const persist = useCallback(() => {
    save().then(
      () => setUnsaved(null),
      (e) =>
        setUnsaved(
          e instanceof StudioTitleRequiredError
            ? "Ponle nombre al proyecto para guardar esto."
            : "No se pudo guardar. Lo que ves sigue en pantalla.",
        ),
    );
  }, [save]);

  // Other projects cut along: their documents are read once each.
  useEffect(() => {
    let alive = true;
    for (const extra of extraList) {
      if (extraDocs[extra.id]) continue;
      loadStudioDoc(extra.id)
        .then((record) => {
          if (!alive) return;
          if (!record) {
            // Deleted since: it leaves this cut.
            setCutSetup({ extras: extraList.filter((e) => e.id !== extra.id) });
            return;
          }
          const loaded = migrateStudioDocument({
            ...record.document,
            manualPanels: record.document.manualPanels ?? [],
          });
          setExtraDocs((current) => ({ ...current, [extra.id]: loaded }));
        })
        .catch(() => undefined);
    }
    return () => {
      alive = false;
    };
  }, [extraList, extraDocs, setCutSetup]);

  const extras = useMemo(
    () =>
      extraList
        .filter((e) => extraDocs[e.id])
        .map((e) => ({ doc: extraDocs[e.id], quantity: e.quantity })),
    [extraList, extraDocs],
  );
  const ready = catalogLoaded && extras.length === extraList.length;

  const plan = useMemo(
    () => buildCutPlan({ doc, extras, catalog, setup }),
    [doc, extras, catalog, setup],
  );
  const signature = useMemo(() => cutSignature(plan, setup, cutPricing), [plan, setup, cutPricing]);
  const saved = doc.optimization;
  const stale = !!saved && ready && saved.signature !== signature;

  const tooBig = useMemo(
    () =>
      // Each part against its own sheet, less the trimmed edges.
      plan.panels.filter((p) => {
        const sheet = plan.sheets.find((s) => s.odooId === p.stockSheetId);
        return !panelFitsSheetWithGrain(p, usableSize(sheet ?? { L: setup.sheetL, W: setup.sheetW }, setup));
      }),
    [plan.panels, plan.sheets, setup],
  );
  const wrongThickness = useMemo(() => thicknessMismatches(plan, catalog), [plan, catalog]);
  const flagged = useMemo(
    () => new Map(wrongThickness.flatMap((w) => w.parts.map((p) => [p.id, w.sheetMm] as const))),
    [wrongThickness],
  );
  const flaggedIds = useMemo(() => new Set(flagged.keys()), [flagged]);

  // Board thickness per group of parts: the piece's, or set apart.
  const setGlobals = useStudioStore((s) => s.setGlobals);
  const thicknessOf = (group: MaterialGroup) => {
    const t = doc.globals.thickness;
    const own = doc.globals.partThickness ?? {};
    const setPart = (key: keyof PartThickness, mm: number | undefined) => {
      setGlobals({ partThickness: { ...own, [key]: mm } });
      persist();
    };
    const part = (key: keyof PartThickness, label: string, rule: number, resetLabel?: string): ThicknessField => ({
      label,
      value: own[key] ?? rule,
      own: own[key] != null,
      onChange: (mm) => setPart(key, mm),
      onReset: () => setPart(key, undefined),
      resetLabel,
      testId: `thickness-${key}`,
    });
    const fields: ThicknessField[] =
      group === "body"
        ? [{ label: "Cuerpo", value: t, own: true, onChange: (mm) => { setGlobals({ thickness: mm }); persist(); }, testId: "thickness-body" }]
        : group === "fronts"
          ? [part("front", "Frentes", t)]
          : group === "backs"
            ? [part("back", "Fondos", t)]
            : [
                // The automatic rule, to the mm as the cut list shows it.
                part("drawerBox", "Caja del cajón", Math.round(Math.min(t, Math.max(8, t * 0.83))), "Automático"),
                part("drawerBottom", "Fondo de cajón", Math.round(Math.min(t, Math.max(4, t * 0.28))), "Automático"),
              ];
    return <ThicknessChip group={MATERIAL_GROUPS.find((g) => g.id === group)?.label.toLowerCase() ?? group} fields={fields} />;
  };
  const shortStock = useMemo(
    () => (saved && !stale ? stockShortfalls(saved.result, catalog) : []),
    [saved, stale, catalog],
  );
  const missing = useMemo(
    () => (saved && !stale ? unplacedParts(saved.result, plan.panels) : []),
    [saved, stale, plan.panels],
  );

  const mainSheet = catalog.find((s) => s.odooId === plan.mainId);
  const pieceCount = plan.parts.reduce((sum, p) => sum + p.qty, 0);
  const addable = projects.filter((p) => p.id !== doc.id && !extraList.some((e) => e.id === p.id));

  async function runOptimize() {
    try {
      setOptimizing(true);
      setError(null);
      if (plan.panels.length === 0) throw new Error("No hay piezas para cortar.");
      if (plan.sheets.length === 0) throw new Error("Elige la melamina del mueble.");
      const result = await optimize(plan.panels, plan.sheets, cutPricing, {
        splitPreference: setup.split,
        trimCm: setup.trimCm ?? 0,
      });
      if (result.sheets.every((s) => s.placed.length === 0)) {
        throw new Error("Ninguna pieza cabe en la plancha. Revisa la medida de la plancha.");
      }
      setOptimization(toSavedOptimization(result, plan, signature, Date.now()));
      setView("cut");
      persist();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo optimizar");
    } finally {
      setOptimizing(false);
    }
  }

  /** The cut sheet as a document of its own, in a new tab: saved as PDF or as a file from there. */
  const openReport = () => {
    const html = buildCutReportHtml({
      title: doc.title,
      docId: doc.id,
      generatedAt: Date.now(),
      plan,
      setup,
      kerfCm: kerf,
      bandingType: pricing.bandingType,
      saved,
      stale,
      missing,
      extras: extraList.map((e) => ({ title: e.title, quantity: e.quantity })),
    });
    const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
    if (!window.open(url, "_blank")) setError("El navegador bloqueó la ventana del reporte. Permite las ventanas emergentes.");
  };

  const changeSetup = (patch: Partial<CutSetup>) => {
    setCutSetup(patch);
    persist();
  };

  const settings = (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Ajustes de corte"
          title="Ajustes de corte"
          data-testid="cut-settings"
          className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-[#161514] text-[#d7d2c8] hover:bg-[#262423]"
        >
          <SlidersHorizontal className="size-5" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={10}
        className="w-[min(21rem,calc(100vw-1.25rem))] space-y-3.5 rounded-2xl border-[#302e2c] bg-[#1c1b1a] p-3.5"
      >
        <Chips label="Orden de corte" items={SPLITS} value={setup.split} onChange={(split) => changeSetup({ split })} testId="cut-split" />
        <Chips label="Veta" items={GRAINS} value={setup.grain} onChange={(grain) => changeSetup({ grain })} testId="cut-grain" />
        <label className="block">
          <span className="mb-1.5 block text-[12px] text-[#a8a39d]">Grosor de la sierra (cm)</span>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            step={0.05}
            defaultValue={kerf}
            key={kerf}
            data-testid="cut-kerf"
            onBlur={(e) => {
              const v = parseFloat(e.target.value);
              if (!Number.isNaN(v) && v >= 0 && v !== kerf) changeSetup({ kerfCm: v });
            }}
            className="w-24 rounded-xl bg-[#121110] px-3 py-1.5 text-[18px] font-medium tabular-nums text-[#ffb800] outline-none focus:ring-2 focus:ring-[#ffb800]/70"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[12px] text-[#a8a39d]">Muebles iguales a este</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={50}
            step={1}
            defaultValue={setup.copies ?? 1}
            key={`copies-${setup.copies ?? 1}`}
            data-testid="cut-copies"
            onBlur={(e) => {
              const v = Math.round(parseFloat(e.target.value));
              if (!Number.isNaN(v) && v >= 1 && v <= 50 && v !== (setup.copies ?? 1)) changeSetup({ copies: v });
            }}
            className="w-24 rounded-xl bg-[#121110] px-3 py-1.5 text-[18px] font-medium tabular-nums text-[#ffb800] outline-none focus:ring-2 focus:ring-[#ffb800]/70"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[12px] text-[#a8a39d]">Refilado por lado (cm)</span>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            step={0.1}
            defaultValue={setup.trimCm ?? 0}
            key={setup.trimCm ?? 0}
            data-testid="cut-trim"
            onBlur={(e) => {
              const v = parseFloat(e.target.value);
              if (!Number.isNaN(v) && v >= 0 && v !== (setup.trimCm ?? 0)) changeSetup({ trimCm: v });
            }}
            className="w-24 rounded-xl bg-[#121110] px-3 py-1.5 text-[18px] font-medium tabular-nums text-[#ffb800] outline-none focus:ring-2 focus:ring-[#ffb800]/70"
          />
        </label>
        <button
          type="button"
          data-testid="catalog-refresh"
          disabled={catalogLoading}
          onClick={() => void loadCatalog(true)}
          className="flex items-center gap-2 rounded-full bg-[#262423] px-3 py-1.5 text-[13px] text-[#d7d2c8] hover:bg-[#302e2c] disabled:opacity-50"
        >
          <RefreshCw className={cn("size-3.5", catalogLoading && "animate-spin")} />
          {catalogLoading ? "Actualizando…" : "Actualizar precios y stock"}
        </button>
      </PopoverContent>
    </Popover>
  );

  const current = !!saved && !stale;
  const actions = (
    <div className="flex items-center gap-2">
      <button
        type="button"
        data-testid="cut-optimize"
        disabled={optimizing || !ready}
        onClick={() => void runOptimize()}
        className={cn(
          "flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl px-4 text-[15px] font-semibold transition-colors disabled:opacity-60",
          current
            ? "bg-[#161514] text-[#f2efea] hover:bg-[#262423]"
            : "bg-[#ffb800] text-[#17120a] hover:bg-[#ffc533]",
        )}
      >
        <Scissors className="size-4 shrink-0" />
        <span className="truncate">
          {optimizing ? "Optimizando…" : stale ? "Volver a optimizar" : "Optimizar corte"}
        </span>
      </button>
      <button
        type="button"
        aria-label="Descargar hoja de corte"
        title="Descargar hoja de corte"
        data-testid="cut-report"
        disabled={!ready || plan.parts.length === 0}
        onClick={openReport}
        className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-[#161514] text-[#d7d2c8] hover:bg-[#262423] disabled:opacity-50"
      >
        <FileDown className="size-5" />
      </button>
      {settings}
    </div>
  );

  const notes = (
    <>
      {error && (
        <p className="rounded-2xl bg-[#2a1512] px-3.5 py-2.5 text-[13px] text-[#f2a987]" data-testid="cut-error">
          {error}
        </p>
      )}
      {catalogError && (
        <p className="rounded-2xl bg-[#2a1512] px-3.5 py-2.5 text-[13px] text-[#f2a987]">
          {catalogError}
        </p>
      )}
      {tooBig.length > 0 && (
        <div className="rounded-2xl bg-[#241a08] px-3.5 py-2.5 text-[13px] text-[#ffb800]" data-testid="cut-too-big">
          <p className="font-medium">
            {tooBig.length === 1 ? "1 pieza no cabe" : `${tooBig.length} piezas no caben`} en su plancha
            {(setup.trimCm ?? 0) > 0 ? `, ya refilada ${fmt(setup.trimCm ?? 0)} cm por lado` : ""}
          </p>
          <ul className="mt-0.5 text-[#e0a200]">
            {tooBig.map((p) => {
              const sheet = plan.sheets.find((x) => x.odooId === p.stockSheetId);
              return (
                <li key={p.id}>
                  {p.label} · {fmt(p.L)} × {fmt(p.W)}
                  {sheet ? ` · plancha ${fmt(sheet.L)} × ${fmt(sheet.W)}` : ""}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {wrongThickness.map((w) => (
        <div key={w.sheetId} className="rounded-2xl bg-[#241a08] px-3.5 py-2.5 text-[13px] text-[#ffb800]" data-testid="cut-wrong-thickness">
          <p className="font-medium">
            {w.parts.reduce((n, p) => n + p.qty, 0)} piezas no son de {fmt(w.sheetMm)} mm, el grosor de {w.sheetName}
          </p>
          <ul className="mt-0.5 text-[#e0a200]">
            {Array.from(
              w.parts.reduce((byMm, p) => byMm.set(p.mm, [...(byMm.get(p.mm) ?? []), p]), new Map<number, typeof w.parts>()),
            ).map(([mm, parts]) => (
              <li key={mm}>
                ×{parts.reduce((n, p) => n + p.qty, 0)} de {fmt(mm)} mm · {parts.slice(0, 6).map((p) => p.badge).join(", ")}
                {parts.length > 6 ? "…" : ""}
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-[#d9b877]">Van marcadas en la lista y en las planchas. Cambia su grosor o su plancha.</p>
        </div>
      ))}
      {shortStock.length > 0 && (
        <div className="rounded-2xl bg-[#241a08] px-3.5 py-2.5 text-[13px] text-[#ffb800]" data-testid="cut-short-stock">
          <p className="font-medium">No hay planchas suficientes en stock</p>
          <ul className="mt-0.5 text-[#e0a200]">
            {shortStock.map((s) => (
              <li key={s.sheetId}>
                {s.name} · se usan {s.needed}, hay {Number(s.inStock.toFixed(2))}
              </li>
            ))}
          </ul>
        </div>
      )}
      {missing.length > 0 && (
        <div className="rounded-2xl bg-[#241a08] px-3.5 py-2.5 text-[13px] text-[#ffb800]" data-testid="cut-missing">
          <p className="font-medium">Quedaron piezas sin ubicar</p>
          <ul className="mt-0.5 text-[#e0a200]">
            {missing.map((p) => (
              <li key={p.id}>
                ×{p.missing} {p.label} · {fmt(p.L)} × {fmt(p.W)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="cutlist-pane">
      <div className="px-3 pt-3 xl:hidden">
        <div className="grid grid-cols-2 gap-1 rounded-2xl bg-[#161514] p-1" role="group" aria-label="Qué ver">
          {(
            [
              ["parts", `Piezas · ${pieceCount}${(setup.copies ?? 1) > 1 ? ` (${setup.copies} muebles)` : ""}`],
              ["cut", saved ? `Corte · ${saved.result.sheets.length} ${saved.result.sheets.length === 1 ? "plancha" : "planchas"}` : "Corte"],
            ] as ["parts" | "cut", string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={view === id}
              data-testid={`cutlist-view-${id}`}
              onClick={() => setView(id)}
              className={cn(
                "truncate rounded-xl px-3 py-2 text-[14px] transition-colors",
                view === id ? "bg-[#2a2827] font-medium text-[#f2efea]" : "text-[#a8a39d]",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto grid max-w-[1500px] gap-4 p-3 sm:p-5 xl:grid-cols-2 xl:gap-6">
          {/* What is cut: melamine, sheet size, parts */}
          <div className={cn("min-w-0 space-y-4", view !== "parts" && "hidden xl:block")}>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
              <SheetPicker
                sheets={catalog}
                value={plan.mainId}
                onPick={(sheet) => {
                  setMainMaterial(sheet);
                  persist();
                }}
                testId="main-sheet"
                label="Melamina del mueble"
                disabled={!catalogLoaded}
                className="flex min-w-0 items-center gap-3 rounded-2xl bg-[#161514] px-3.5 py-3 text-left hover:bg-[#1c1b1a]"
              >
                <Swatch color={mainSheet ? melamineColor(mainSheet.name) : null} dashed={!mainSheet} className="size-11 rounded-xl" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] text-[#a8a39d]">Melamina</span>
                  <span className="block truncate text-[22px] leading-tight font-medium tracking-tight text-[#ffb800]">
                    {mainSheet ? shortSheetName(mainSheet.name) : catalogLoading ? "Cargando…" : "Elegir"}
                  </span>
                  {mainSheet && (
                    <span className="block truncate text-[12px] text-[#8f8a85]">
                      ${(mainSheet.pricePerSheet ?? 0).toFixed(2)} la plancha
                      {doc.materials?.main == null && " · por defecto"}
                    </span>
                  )}
                </span>
                <ChevronDown className="size-4 shrink-0 text-[#8f8a85]" />
              </SheetPicker>

              <Popover open={sizeOpen} onOpenChange={setSizeOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    data-testid="sheet-size"
                    aria-label="Medida de la plancha"
                    className="rounded-2xl bg-[#161514] px-3.5 py-3 text-left hover:bg-[#1c1b1a]"
                  >
                    <span className="block text-[13px] text-[#a8a39d]">
                      Plancha <span className="text-[#8f8a85]">(cm)</span>
                    </span>
                    <span className="block text-[22px] leading-tight font-medium tracking-tight whitespace-nowrap tabular-nums text-[#ffb800]">
                      {fmt(setup.sheetL)} × {fmt(setup.sheetW)}
                    </span>
                    <span className="block text-[12px] text-[#8f8a85]">
                      {SHEET_SIZES.find((s) => s.L === setup.sheetL && s.W === setup.sheetW)?.note ?? "A medida"}
                    </span>
                  </button>
                </PopoverTrigger>
                <PopoverContent align="end" collisionPadding={10} className="max-h-[70vh] w-72 overflow-y-auto rounded-2xl border-[#302e2c] bg-[#1c1b1a] p-1.5">
                  {SHEET_SIZES.map((size) => {
                    const on = size.L === setup.sheetL && size.W === setup.sheetW;
                    return (
                      <button
                        key={`${size.L}x${size.W}`}
                        type="button"
                        aria-pressed={on}
                        data-testid={`sheet-size-${size.L}x${size.W}`}
                        onClick={() => {
                          changeSetup({ sheetL: size.L, sheetW: size.W });
                          setSizeOpen(false);
                        }}
                        className={cn("flex w-full items-baseline justify-between gap-3 rounded-xl px-3 py-2 text-left hover:bg-[#262423]", on && "bg-[#262423]")}
                      >
                        <span className={cn("text-[16px] font-medium tabular-nums", on ? "text-[#ffb800]" : "text-[#f2efea]")}>
                          {size.L} × {size.W}
                        </span>
                        <span className="text-[12px] text-[#8f8a85]">{size.note}</span>
                      </button>
                    );
                  })}
                                  {plan.sheets.length > 0 && (
                    <div className="mt-1.5 border-t border-[#302e2c] px-1.5 pt-2.5 pb-1" data-testid="sheet-sizes">
                      <p className="px-1.5 pb-1.5 text-[12px] text-[#a8a39d]">Cada material, si su plancha es otra (cm)</p>
                      {plan.sheets.map((sheet) => {
                        const size = sheetSizeFor(sheet, setup);
                        const own = setup.sheetSizes?.[String(sheet.odooId)];
                        const setOwn = (next: { L: number; W: number } | null) => {
                          const all = { ...(setup.sheetSizes ?? {}) };
                          if (next) all[String(sheet.odooId)] = next;
                          else delete all[String(sheet.odooId)];
                          changeSetup({ sheetSizes: Object.keys(all).length > 0 ? all : undefined });
                        };
                        const field = (key: "L" | "W") => (
                          <input
                            type="number"
                            inputMode="decimal"
                            min={30}
                            step={0.5}
                            aria-label={`${key === "L" ? "Largo" : "Ancho"} de ${shortSheetName(sheet.name)}`}
                            data-testid={`sheet-size-${sheet.odooId}-${key}`}
                            defaultValue={size[key]}
                            key={`${sheet.odooId}-${key}-${size[key]}`}
                            onBlur={(e) => {
                              const v = parseFloat(e.target.value);
                              if (Number.isNaN(v) || v < 30 || v === size[key]) return;
                              setOwn({ L: size.L, W: size.W, [key]: v });
                            }}
                            className={cn(
                              "w-16 rounded-lg bg-[#121110] px-2 py-1 text-[15px] font-medium tabular-nums outline-none focus:ring-2 focus:ring-[#ffb800]/70",
                              own ? "text-[#ffb800]" : "text-[#d7d2c8]",
                            )}
                          />
                        );
                        return (
                          <div key={sheet.odooId} className="flex items-center gap-1.5 rounded-xl px-1.5 py-1.5">
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[13px] text-[#f2efea]">{shortSheetName(sheet.name)}</span>
                              <span className="block text-[11px] text-[#8f8a85]">
                                {size.source === "own" ? "Puesta aquí" : size.source === "name" ? "Según su nombre" : "La del proyecto"}
                                {own && (
                                  <button type="button" className="ml-1.5 underline" onClick={() => setOwn(null)} data-testid={`sheet-size-${sheet.odooId}-reset`}>
                                    quitar
                                  </button>
                                )}
                              </span>
                            </span>
                            {field("L")}
                            <span className="text-[#8f8a85]">×</span>
                            {field("W")}
                          </div>
                        );
                      })}
                    </div>
                  )}
</PopoverContent>
              </Popover>
            </div>

            <PartsList
              parts={plan.parts}
              catalog={catalog}
              boardCm={doc.globals.thickness / 10}
              flagged={flagged}
              thicknessOf={thicknessOf}
              mainId={plan.mainId}
              groupSheet={(group) => ({
                id: sheetIdForGroup(doc.materials, group, plan.mainId),
                own: doc.materials?.groups?.[group] != null,
              })}
              onGroupSheet={(group, sheet) => {
                setGroupMaterial(group, sheet);
                persist();
              }}
              onPartSheet={(key, role, sheet) => {
                setPartMaterial(key, role, sheet);
                persist();
              }}
              onBanding={(key, banding) => {
                updateBandingOverride(key, banding);
                persist();
              }}
              onAddManual={() => {
                addManualPanel({
                  label: "Pieza extra",
                  L: 60,
                  W: 30,
                  thickness: Number((doc.globals.thickness / 10).toFixed(1)),
                  qty: 1,
                  banding: { top: false, bottom: false, left: false, right: false },
                });
                persist();
              }}
              onUpdateManual={(id, patch) => {
                updateManualPanel(id, patch);
                persist();
              }}
              onDeleteManual={(id) => {
                deleteManualPanel(id);
                persist();
              }}
              extras={extraList.map((e) => ({ ...e, loaded: !!extraDocs[e.id] }))}
              onExtraQuantity={(id, quantity) =>
                changeSetup({
                  extras: extraList.map((e) => (e.id === id ? { ...e, quantity: Math.max(1, quantity) } : e)),
                })
              }
              onRemoveExtra={(id) => changeSetup({ extras: extraList.filter((e) => e.id !== id) })}
            />

            {(addable.length > 0 || extraList.length > 0) && (
              <Popover open={addOpen} onOpenChange={setAddOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    data-testid="extra-add"
                    disabled={addable.length === 0}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-[#3a3735] px-3 py-3 text-[14px] text-[#d7d2c8] hover:bg-[#161514] disabled:opacity-40"
                  >
                    <Plus className="size-4" />
                    Cortar otro mueble junto con este
                  </button>
                </PopoverTrigger>
                <PopoverContent align="center" collisionPadding={10} className="w-[min(21rem,calc(100vw-1.25rem))] rounded-2xl border-[#302e2c] bg-[#1c1b1a] p-1.5">
                  <div className="max-h-[min(20rem,55vh)] overflow-y-auto" data-testid="extra-list">
                    {addable.map((project) => (
                      <button
                        key={project.id}
                        type="button"
                        data-testid="extra-option"
                        onClick={() => {
                          changeSetup({
                            extras: [...extraList, { id: project.id, title: project.title, quantity: 1 }],
                          });
                          setAddOpen(false);
                        }}
                        className="block w-full truncate rounded-xl px-3 py-2 text-left text-[14px] text-[#f2efea] hover:bg-[#262423]"
                      >
                        {project.title}
                      </button>
                    ))}
                  </div>
                </PopoverContent>
              </Popover>
            )}
          </div>

          {/* How it is cut: the saved optimization */}
          <div className={cn("min-w-0 space-y-3", view !== "cut" && "hidden xl:block")}>
            <div className="hidden xl:block">{actions}</div>
            {notes}
            {stale && (
              <p className="rounded-2xl bg-[#241a08] px-3.5 py-2.5 text-[13px] text-[#ffb800]" data-testid="cut-stale">
                El mueble cambió después de esta optimización. Lo de abajo es el corte anterior.
              </p>
            )}
            {saved ? (
              <CutResultView saved={saved} stale={stale} unsaved={unsaved} flagged={flaggedIds} />
            ) : (
              <div className="rounded-2xl border border-dashed border-[#3a3735] px-4 py-10 text-center text-[14px] text-[#8f8a85]" data-testid="cut-empty">
                Optimiza el corte para ver cuántas planchas lleva cada color y cómo se cortan.
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="shrink-0 space-y-2 px-3 pt-2 pb-3 xl:hidden">
        {view === "parts" && error && (
          <p className="rounded-2xl bg-[#2a1512] px-3.5 py-2 text-[13px] text-[#f2a987]">{error}</p>
        )}
        {actions}
      </div>
    </div>
  );
}
