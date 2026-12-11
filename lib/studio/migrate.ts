/**
 * lib/studio/migrate.ts
 * Brings a stored document to the current shape. Deterministic: no LLM, no
 * network. A document already at version 2 is returned as is.
 *
 * Version 2 = one builder. The old Cabinet / Desk / Door / Column modes are
 * gone. This file is the only place that still knows their stored fields.
 *
 * - A cabinet document (or one saved before modes existed) only loses the
 *   unused mode fields. Columns, cells and extra pieces are untouched.
 * - A document whose live design was a Desk, Door or Column config is rebuilt
 *   from blocks with the main sizes of that config. Not carried: desk apron,
 *   modesty panel, square legs and leg inset; door style, rails and gaps;
 *   column shelves, drawers and partial sides. The hidden cabinet columns of
 *   such a document are replaced. The stored row changes only on save.
 */
import type { StudioDocument } from "./document";
import { columnStarter, deskStarter, doorStarter } from "./starters";

/** The fields the old modes stored. Only the ones migration reads are typed. */
interface LegacyFields {
  furnitureMode?: "cabinet" | "desk" | "door" | "column";
  deskConfig?: {
    width?: number; depth?: number; height?: number;
    topThickness?: number; legThickness?: number;
  };
  doorConfig?: {
    width?: number; height?: number; thickness?: number;
    tapaMarco?: boolean; tapaMarcoSides?: 1 | 2;
    tapaMarcoWidth?: number; tapaMarcoThickness?: number;
  };
  columnConfig?: {
    colWidth?: number; colDepth?: number; height?: number;
    claddingThickness?: number; plinth?: boolean; plinthHeight?: number; cap?: boolean;
  };
}

/** A document as it may come out of storage. */
export type StoredStudioDocument = StudioDocument & LegacyFields;

/** Drop keys whose value is missing, so starter defaults apply. */
function defined<T extends object>(values: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(values).filter(([, v]) => v !== undefined && v !== null),
  ) as Partial<T>;
}

export function migrateStudioDocument(stored: StoredStudioDocument): StudioDocument {
  if (stored.schemaVersion === 2) return stored;
  const OLD_THICKNESS = 18;
  const { furnitureMode, deskConfig: desk, doorConfig: door, columnConfig: column, ...doc } = stored;

  if (furnitureMode === "desk") {
    return deskStarter(doc, defined({
      width: desk?.width, depth: desk?.depth, height: desk?.height,
      // Old projects were built at 18 mm when they did not say otherwise.
      topThickness: desk?.topThickness, thickness: desk?.legThickness ?? OLD_THICKNESS,
    }));
  }
  if (furnitureMode === "door") {
    return doorStarter(doc, defined({
      width: door?.width, height: door?.height, leafThickness: door?.thickness,
      // The old Door mode had a leaf and an optional casing, never an inner frame.
      frame: false,
      casing: door?.tapaMarco ?? false, casingSides: door?.tapaMarcoSides,
      casingWidth: door?.tapaMarcoWidth, casingThickness: door?.tapaMarcoThickness,
    }));
  }
  if (furnitureMode === "column") {
    return columnStarter(doc, defined({
      width: column?.colWidth, depth: column?.colDepth, height: column?.height,
      thickness: column?.claddingThickness ?? OLD_THICKNESS,
      plinth: column?.plinth ? column.plinthHeight : 0, cap: column?.cap,
    }));
  }
  return { ...doc, schemaVersion: 2 };
}
