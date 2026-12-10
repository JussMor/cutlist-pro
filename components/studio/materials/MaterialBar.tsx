"use client";

import { ChevronDown } from "lucide-react";
import { useEffect } from "react";

import { MATERIAL_GROUPS, melamineColor, sheetIdForGroup, shortSheetName } from "@/lib/studio/materials";
import { useSheetsStore } from "@/store/sheetsStore";
import { useStudioStore } from "@/store/studioStore";

import { SheetPicker, Swatch } from "./SheetPicker";

/**
 * Melamine of the piece, on the design: one tile for the whole piece and one
 * small square per group that can take another color. The drawing and the
 * cut list follow at once.
 */
export function MaterialBar() {
  const plan = useStudioStore((s) => s.doc.materials);
  const setMain = useStudioStore((s) => s.setMainMaterial);
  const setGroup = useStudioStore((s) => s.setGroupMaterial);
  const catalog = useSheetsStore((s) => s.sheets);
  const load = useSheetsStore((s) => s.load);
  useEffect(() => {
    void load();
  }, [load]);

  // The catalog may not be here yet: a chosen sheet still shows by its stored name.
  const nameOf = (id: number | null | undefined) =>
    id == null ? undefined : (catalog.find((s) => s.odooId === id)?.name ?? plan?.names?.[String(id)]);
  const mainName = nameOf(plan?.main);

  return (
    <div className="flex items-stretch gap-2" data-testid="material-bar">
      <SheetPicker
        sheets={catalog}
        value={plan?.main ?? null}
        onPick={setMain}
        inheritLabel={plan?.main != null ? "Sin color" : undefined}
        testId="design-main-sheet"
        label="Melamina del mueble"
        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-2xl bg-[#161514] px-3 py-2 text-left hover:bg-[#1c1b1a]"
      >
        <Swatch color={mainName ? melamineColor(mainName) : null} dashed={!mainName} className="size-9 rounded-xl" />
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] text-[#a8a39d]">Melamina</span>
          <span className="block truncate text-[17px] leading-tight font-medium text-[#ffb800]">
            {mainName ? shortSheetName(mainName) : "Elegir"}
          </span>
        </span>
        <ChevronDown className="size-4 shrink-0 text-[#8f8a85]" />
      </SheetPicker>
      {MATERIAL_GROUPS.filter((g) => g.id !== "body").map((group) => {
        const own = plan?.groups?.[group.id] != null;
        const name = nameOf(sheetIdForGroup(plan, group.id));
        return (
          <SheetPicker
            key={group.id}
            sheets={catalog}
            value={sheetIdForGroup(plan, group.id)}
            inherits={!own}
            inheritLabel="Igual que el mueble"
            onPick={(sheet) => setGroup(group.id, sheet)}
            testId={`design-group-sheet-${group.id}`}
            label={`Melamina de ${group.label.toLowerCase()}`}
            className="flex w-[54px] shrink-0 flex-col items-center justify-center gap-1 rounded-2xl bg-[#161514] py-2 hover:bg-[#1c1b1a]"
          >
            <span className="flex size-6 items-center justify-center">
              <Swatch color={name ? melamineColor(name) : null} dashed={!name} className={own ? "size-6 rounded-lg" : "size-3.5 rounded-full"} />
            </span>
            <span className="text-[10px] text-[#a8a39d]">{group.label}</span>
          </SheetPicker>
        );
      })}
    </div>
  );
}
