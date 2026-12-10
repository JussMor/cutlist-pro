/**
 * lib/studio/doorParts.ts
 * The parts of a door's two frames, each with the boards it is made of, so one
 * part can be hidden without touching the rest (see globals.removedBoards).
 */
import { doorColumnIndex, type StudioDocument } from "./document";
import { boardsOfCell, buildAssembly } from "./geometry";

export type FramePartId = "left" | "head" | "right" | "stop";
export interface FramePart {
  id: FramePartId;
  /** Keys of the boards of this part: one per wall face for a casing. */
  keys: string[];
}

const present = (parts: FramePart[]) => parts.filter((p) => p.keys.length > 0);

/** Casing ("tapa marco"): left leg, head, right leg, on every wall face it has. */
export function casingParts(doc: StudioDocument, spanId: string): FramePart[] {
  const prefix = `span/${spanId}/`;
  const keys = buildAssembly(doc).flatMap((b) => (b.key?.startsWith(prefix) ? [b.key] : []));
  const pick = (tag: string) => keys.filter((k) => k.slice(prefix.length).startsWith(tag));
  return present([
    { id: "left", keys: pick("leg-l") },
    { id: "head", keys: pick("head") },
    { id: "right", keys: pick("leg-r") },
  ]);
}

/** Inner frame ("marco"): the two legs, the head and the stop strips. */
export function doorFrameParts(doc: StudioDocument): FramePart[] {
  const di = doorColumnIndex(doc);
  if (di < 0) return [];
  const boards = boardsOfCell(doc, doc.columns[di].cells[0].id);
  const sides = boards.filter((b) => b.box.role === "side").sort((a, b) => a.box.pos[0] - b.box.pos[0]);
  const middle = sides.length > 0 ? (sides[0].box.pos[0] + sides[sides.length - 1].box.pos[0]) / 2 : 0;
  const leg = (left: boolean) =>
    sides
      .filter((b) => (sides.length === 1 ? left : left ? b.box.pos[0] < middle : b.box.pos[0] > middle))
      .map((b) => b.key);
  const ofRole = (role: string) => boards.filter((b) => b.box.role === role).map((b) => b.key);
  return present([
    { id: "left", keys: leg(true) },
    { id: "head", keys: ofRole("deck") },
    { id: "right", keys: sides.length === 1 ? [] : leg(false) },
    { id: "stop", keys: ofRole("door-stop") },
  ]);
}
