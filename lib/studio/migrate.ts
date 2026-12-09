/**
 * lib/studio/migrate.ts
 * Brings a stored document to the current shape. Pure and idempotent: running
 * it twice gives the same result. No LLM, no network.
 *
 * Version 2 = one builder. The old Cabinet / Desk / Door / Column modes are
 * gone; `furnitureMode` and its three config objects are no longer written.
 *
 * - A cabinet document (or one saved before modes existed) only loses the
 *   unused mode fields. Columns, cells and extra pieces are untouched.
 * - A document whose live design was a Desk, Door or Column config is left
 *   exactly as stored. The editor shows a notice and offers convertLegacy(),
 *   which rebuilds it from blocks using the main sizes of the old config.
 */
import type { StudioDocument } from "./document";
import { columnStarter, deskStarter, doorStarter } from "./starters";

export type LegacyMode = "desk" | "door" | "column";

/** The old mode a document still depends on, or null. */
export function legacyModeOf(doc: StudioDocument): LegacyMode | null {
  if (doc.schemaVersion === 2) return null;
  const mode = doc.furnitureMode;
  return mode === "desk" || mode === "door" || mode === "column" ? mode : null;
}

function withoutModeFields(doc: StudioDocument): StudioDocument {
  const { furnitureMode: _m, deskConfig: _d, doorConfig: _o, columnConfig: _c, ...rest } = doc;
  return rest;
}

export function migrateStudioDocument(doc: StudioDocument): StudioDocument {
  if (doc.schemaVersion === 2) return doc;
  if (legacyModeOf(doc)) return doc;
  return { ...withoutModeFields(doc), schemaVersion: 2 };
}

/**
 * Rebuild a legacy Desk / Door / Column design from blocks. Carries the main
 * sizes. Not carried: desk apron, modesty panel, square legs and leg inset;
 * door style, rails and gaps; column shelves, drawers and partial sides.
 * The hidden cabinet columns of the old document are replaced.
 */
export function convertLegacy(doc: StudioDocument): StudioDocument {
  const mode = legacyModeOf(doc);
  if (!mode) return migrateStudioDocument(doc);
  const base = withoutModeFields(doc);
  if (mode === "desk") {
    const d = doc.deskConfig;
    return deskStarter(base, d && {
      width: d.width, depth: d.depth, height: d.height,
      topThickness: d.topThickness, thickness: d.legThickness,
    });
  }
  if (mode === "door") {
    const d = doc.doorConfig;
    return doorStarter(base, d && {
      width: d.width, height: d.height, leafThickness: d.thickness,
      casing: d.tapaMarco, casingSides: d.tapaMarcoSides === 1 ? 1 : 2,
      casingWidth: d.tapaMarcoWidth, casingThickness: d.tapaMarcoThickness,
    });
  }
  const c = doc.columnConfig;
  return columnStarter(base, c && {
    width: c.colWidth, depth: c.colDepth, height: c.height,
    thickness: c.claddingThickness, plinth: c.plinth ? c.plinthHeight : 0, cap: c.cap,
  });
}
