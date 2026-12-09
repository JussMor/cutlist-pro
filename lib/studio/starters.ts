/**
 * lib/studio/starters.ts
 * One-tap starting points. A starter writes ordinary blocks, faces and spans:
 * there is no "desk mode" or "door mode" behind it, so everything it makes can
 * be edited with the same controls as any other piece.
 *
 * Sizes are OUTER sizes in centimeters (thickness in millimeters). Side boards
 * sit on the column boundaries, so a column is one board thickness narrower
 * than the piece.
 */
import {
  genId,
  type CellFaces,
  type StudioCell,
  type StudioDocument,
  type StudioSpan,
} from "./document";

export type StarterKind = "cabinet" | "desk" | "door" | "column";

export interface DeskStarter {
  width: number;
  depth: number;
  height: number;
  topThickness: number; // mm
  thickness: number;    // mm, legs
}
export interface DoorStarter {
  width: number;
  height: number;
  leafThickness: number; // mm
  casing: boolean;
  casingSides: 1 | 2;
  casingWidth: number;     // cm
  casingThickness: number; // mm
}
export interface ColumnStarter {
  width: number;  // pillar width
  depth: number;  // pillar depth
  height: number;
  thickness: number; // mm, cladding boards
  plinth: number;    // cm, 0 = none
  cap: boolean;
}

export const DESK_STARTER: DeskStarter = { width: 140, depth: 70, height: 75, topThickness: 25, thickness: 18 };
export const DOOR_STARTER: DoorStarter = {
  width: 82.5, height: 203, leafThickness: 40,
  casing: false, casingSides: 2, casingWidth: 7, casingThickness: 12,
};
export const COLUMN_STARTER: ColumnStarter = { width: 30, depth: 30, height: 250, thickness: 18, plinth: 0, cap: false };

const NO_BOX: CellFaces = { left: false, right: false, top: false, bottom: false, back: false };
const round1 = (v: number) => Math.round(v * 10) / 10;

function piece(
  doc: StudioDocument,
  width: number,
  cell: Omit<StudioCell, "id">,
  globals: { depth: number; thickness: number },
  spans: Omit<StudioSpan, "id">[],
): StudioDocument {
  return {
    ...doc,
    columns: [{ id: genId("col"), width: round1(width), cells: [{ id: genId("cell"), ...cell }] }],
    spans: spans.map((s) => ({ id: genId("span"), ...s })),
    globals: { ...doc.globals, ...globals, removedBoards: [] },
    schemaVersion: 2,
    updatedAt: Date.now(),
  };
}

/** Two legs and a top. */
export function deskStarter(doc: StudioDocument, p: Partial<DeskStarter> = {}): StudioDocument {
  const d = { ...DESK_STARTER, ...p };
  return piece(
    doc,
    d.width - d.thickness / 10,
    { height: d.height, interior: "empty", front: "none", faces: { bottom: false, back: false, top: false } },
    { depth: d.depth, thickness: d.thickness },
    [{ kind: "top", thickness: d.topThickness }],
  );
}

/** One leaf without a box, hinged left. */
export function doorStarter(doc: StudioDocument, p: Partial<DoorStarter> = {}): StudioDocument {
  const d = { ...DOOR_STARTER, ...p };
  const thickness = doc.globals.thickness || 18;
  return piece(
    doc,
    d.width - thickness / 10,
    { height: d.height, interior: "empty", front: "left", faces: NO_BOX, frontSpec: { thickness: d.leafThickness } },
    { depth: 10, thickness },
    d.casing
      ? [{ kind: "trim", height: d.casingWidth, thickness: d.casingThickness, sides: d.casingSides }]
      : [],
  );
}

/** Cladding around a pillar: two sides, a back and a fixed front. */
export function columnStarter(doc: StudioDocument, p: Partial<ColumnStarter> = {}): StudioDocument {
  const c = { ...COLUMN_STARTER, ...p };
  const t = c.thickness / 10;
  const spans: Omit<StudioSpan, "id">[] = [];
  if (c.cap) spans.push({ kind: "top" });
  if (c.plinth > 0) spans.push({ kind: "plinth", height: c.plinth });
  return piece(
    doc,
    c.width + t, // pillar + two boards outside, minus one for the boundary rule
    { height: c.height, interior: "empty", front: "panel", faces: { top: false, bottom: false } },
    { depth: c.depth + t, thickness: c.thickness },
    spans,
  );
}

/** Replace the (empty) design with a starter. "cabinet" is one plain block. */
export function applyStarter(doc: StudioDocument, kind: StarterKind): StudioDocument {
  switch (kind) {
    case "desk":
      return deskStarter(doc);
    case "door":
      return doorStarter(doc);
    case "column":
      return columnStarter(doc);
    default:
      return piece(doc, 45, { height: 30, interior: "shelf", front: "none", shelfCount: 1 }, {
        depth: doc.globals.depth,
        thickness: doc.globals.thickness,
      }, []);
  }
}
