/**
 * lib/studio/starters.ts
 * One-tap starting points. A starter writes ordinary blocks, faces and spans,
 * so everything it makes can be edited with the same controls as any other
 * piece. Nothing is stored about the starter: what the editor offers for a
 * door is decided from its boards (see isDoorPiece).
 *
 * Sizes are OUTER sizes in centimeters (thickness in millimeters). Side boards
 * sit on the column boundaries, so a column is one board thickness narrower
 * than the piece.
 */
import {
  cellFaces,
  doorColumnIndex,
  genId,
  setCellsFace,
  type CellFace,
  type CellFaces,
  type StudioCell,
  type StudioDocument,
  type StudioSpan,
} from "./document";

export type StarterKind = "cabinet" | "desk" | "door" | "kitchen";

export interface DeskStarter {
  width: number;
  depth: number;
  height: number;
  topThickness: number; // mm
  thickness: number;    // mm, legs
}
export interface DoorStarter {
  /** Clear opening: the leaf is this size minus its reveal. */
  width: number;
  height: number;
  leafThickness: number; // mm
  /** Inner frame ("marco"): two legs and a head, as deep as the wall. */
  frame: boolean;
  wall: number; // cm, depth of the inner frame
  /** Outer frame ("tapa marco"): the casing on the wall, around the opening. */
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

export interface KitchenStarter {
  width: number;        // cm, one module
  depth: number;        // cm, base cabinets
  counterHeight: number; // cm from the floor to the top of the countertop
  plinth: number;       // cm, toe kick
  topThickness: number; // mm
  topOverhang: number;  // mm
  splash: number;       // cm of wall left free between countertop and upper cabinets
  upperHeight: number;  // cm
  upperDepth: number;   // cm
  thickness: number;    // mm
}
export const KITCHEN_STARTER: KitchenStarter = {
  width: 60, depth: 58, counterHeight: 90, plinth: 10, topThickness: 38, topOverhang: 20,
  splash: 60, upperHeight: 70, upperDepth: 35, thickness: 18,
};

export const DESK_STARTER: DeskStarter = { width: 140, depth: 70, height: 75, topThickness: 25, thickness: 18 };
export const DOOR_STARTER: DoorStarter = {
  width: 82.5, height: 203, leafThickness: 40,
  frame: true, wall: 10,
  casing: true, casingSides: 2, casingWidth: 7, casingThickness: 12,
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
  const desk = piece(
    doc,
    d.width - d.thickness / 10,
    { height: d.height, interior: "empty", front: "none", faces: { bottom: false, back: false, top: false } },
    { depth: d.depth, thickness: d.thickness },
    [{ kind: "top", thickness: d.topThickness }],
  );
  // The top is tied to the legs: blocks added above stand on it (shelves, a mirror tower).
  const legs = desk.columns[0].cells[0].id;
  return { ...desk, spans: desk.spans?.map((s) => ({ ...s, onCellId: legs })) };
}

/**
 * One kitchen module: a base cabinet on a toe kick under the countertop, the
 * free wall above it, and an upper cabinet hung on the wall. "+" beside it
 * repeats the module; the countertop and the toe kick run along every one.
 */
export function kitchenStarter(doc: StudioDocument, p: Partial<KitchenStarter> = {}): StudioDocument {
  const k = { ...KITCHEN_STARTER, ...p };
  const kitchen = piece(
    doc,
    k.width,
    { height: round1(k.counterHeight - k.plinth), interior: "shelf", shelfCount: 1, front: "left" },
    { depth: k.depth, thickness: k.thickness },
    [
      { kind: "top", thickness: k.topThickness, overhang: k.topOverhang },
      { kind: "plinth", height: k.plinth },
    ],
  );
  const column = kitchen.columns[0];
  const base = column.cells[0];
  return {
    ...kitchen,
    columns: [{
      ...column,
      cells: [
        base,
        { id: genId("cell"), height: k.splash, interior: "empty", front: "none", active: false },
        { id: genId("cell"), height: k.upperHeight, depth: k.upperDepth, interior: "shelf", shelfCount: 1, front: "left" },
      ],
    }],
    spans: kitchen.spans?.map((s) => (s.kind === "top" ? { ...s, onCellId: base.id } : s)),
    globals: { ...kitchen.globals, wallMounted: true },
  };
}

/** The boards of a door's inner frame. The floor and the back stay open. */
export const DOOR_FRAME_FACES: CellFace[] = ["left", "right", "top"];
const DOOR_OPEN: CellFaces = { bottom: false, back: false };

/**
 * A room door as it is built: the leaf, the inner frame it hangs in ("marco")
 * and the casing on both faces of the wall ("tapa marco"). All ordinary boards:
 * the frame is the block's two sides and top, the casing is a trim span.
 */
export function doorStarter(doc: StudioDocument, p: Partial<DoorStarter> = {}): StudioDocument {
  const d = { ...DOOR_STARTER, ...p };
  const thickness = doc.globals.thickness || 18;
  const t = thickness / 10;
  return piece(
    doc,
    // With a frame the legs stand outside the opening; without one the leaf fills the column.
    d.frame ? d.width + t : d.width - t,
    {
      height: d.frame ? round1(d.height + t) : d.height,
      interior: "empty",
      front: "left",
      faces: d.frame ? DOOR_OPEN : NO_BOX,
      frontSpec: { thickness: d.leafThickness, ...(d.frame ? { inset: true } : {}) },
    },
    { depth: d.wall, thickness },
    d.casing
      ? [{ kind: "trim", height: d.casingWidth, thickness: d.casingThickness, sides: d.casingSides }]
      : [],
  );
}

/** True when the piece has a door (see doorColumnIndex). */
export function isDoorPiece(doc: StudioDocument): boolean {
  return doorColumnIndex(doc) >= 0;
}

/** True when the door has its inner frame: both legs and the head. */
export function hasDoorFrame(doc: StudioDocument): boolean {
  const column = doc.columns[doorColumnIndex(doc)];
  if (!column) return false;
  const faces = cellFaces(column, column.cells[0]);
  return DOOR_FRAME_FACES.every((f) => faces[f]);
}

/**
 * Put the inner frame on the door, or take it off. The opening keeps its size:
 * the legs and the head are added outside it, so the leaf is never recut.
 */
export function setDoorFrame(doc: StudioDocument, on: boolean): StudioDocument {
  const column = doc.columns[doorColumnIndex(doc)];
  if (!column || hasDoorFrame(doc) === on) return doc;
  const [cell] = column.cells;
  const faces = cellFaces(column, cell);
  const t = (doc.globals.thickness || 18) / 10;
  // Each side on the column boundary takes half a board from the opening on its own side.
  const sides = (faces.left ? 1 : 0) + (faces.right ? 1 : 0);
  const width = on ? column.width + (2 - sides) * t : column.width - 2 * t;
  const height = on ? cell.height + (faces.top ? 0 : t) : cell.height - t;
  let next = doc;
  for (const face of DOOR_FRAME_FACES) next = setCellsFace(next, [cell.id], face, on);
  return {
    ...next,
    columns: next.columns.map((col) =>
      col.id !== column.id
        ? col
        : {
            ...col,
            width: round1(Math.max(5, width)),
            cells: col.cells.map((c) => ({
              ...c,
              height: round1(Math.max(5, height)),
              frontSpec: { ...c.frontSpec, inset: on ? true : undefined },
            })),
          },
    ),
  };
}

/**
 * Cladding around a pillar: two sides, a back and a fixed front. No longer
 * offered as a starting point; kept to open projects saved in the old Column mode.
 */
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
    case "kitchen":
      return kitchenStarter(doc);
    default:
      return piece(doc, 45, { height: 30, interior: "shelf", front: "none", shelfCount: 1 }, {
        depth: doc.globals.depth,
        thickness: doc.globals.thickness,
      }, []);
  }
}
