/**
 * lib/studio/joins.ts
 * Joining two neighboring columns into one body (the link between them) makes
 * boards that run across both. A floor joined on its own is no longer offered;
 * saved projects that have one can still separate it.
 *
 * A join is offered only when every such board fits the project's sheet in
 * one piece; otherwise the board would be cut in two anyway, and the join
 * would only say so in the drawing.
 */
import { setJointGaps, toggleMergedDeck, toggleOpenJoint, type StudioDocument } from "./document";
import { joinOversizeCm, sheetSizeCm } from "./geometry";

export type JoinKind = "group" | "floor";

export interface JoinSize {
  /** The join is on now. */
  on: boolean;
  /** Longest board of the join (cm) that does not fit the sheet; null when it fits. */
  oversizeCm: number | null;
  /** The sheet, long side first (cm). */
  sheetCm: [number, number];
}

const toggle = (doc: StudioDocument, kind: JoinKind, left: string, right: string) =>
  kind === "group" ? toggleOpenJoint(doc, left, right) : toggleMergedDeck(doc, left, right, 0, 0);

const isOn = (doc: StudioDocument, kind: JoinKind, left: string, right: string) =>
  kind === "group"
    ? (doc.globals.openJoints ?? []).includes(`${left}:${right}`)
    : (doc.globals.mergedDecks ?? []).includes(`${left}:${right}/0/0`);

/** How a join between two neighboring columns fits the sheet: as it is now, or as it would be once on. */
export function joinSize(doc: StudioDocument, kind: JoinKind, left: string, right: string): JoinSize {
  const on = isOn(doc, kind, left, right);
  const li = doc.columns.findIndex((c) => c.id === left);
  const ri = doc.columns.findIndex((c) => c.id === right);
  const joined = on ? doc : toggle(doc, kind, left, right);
  return { on, oversizeCm: li < 0 || ri < 0 ? null : joinOversizeCm(joined, li, ri), sheetCm: sheetSizeCm(doc) };
}

/** May this join be turned on? Turning one off is always allowed. */
export function canJoin(doc: StudioDocument, kind: JoinKind, left: string, right: string): boolean {
  const size = joinSize(doc, kind, left, right);
  return size.on || size.oversizeCm == null;
}

/** Words for the button: why a join is off, or that a saved one is too big. */
export function joinSizeNote(size: JoinSize): string | null {
  if (size.oversizeCm == null) return null;
  const sheet = `${size.sheetCm[0]} × ${size.sheetCm[1]}`;
  const len = String(Math.round(size.oversizeCm * 10) / 10);
  return size.on
    ? `Unido mide ${len} cm y no cabe en la plancha de ${sheet}: se corta en piezas. Toca para separar.`
    : `No se puede unir: mediría ${len} cm y la plancha es de ${sheet}.`;
}

/** Joined columns: do they run over the gaps as one body? (Saved joins without a choice do.) */
export function joinIncludesGaps(doc: StudioDocument, left: string, right: string): boolean {
  return doc.globals.jointGaps?.[`${left}:${right}`] !== false;
}

/**
 * Running a join over the gaps makes one tall back: the board it would make
 * that does not fit the sheet (cm), or null when it fits.
 */
export function gapsOversizeCm(doc: StudioDocument, left: string, right: string): number | null {
  const li = doc.columns.findIndex((c) => c.id === left);
  const ri = doc.columns.findIndex((c) => c.id === right);
  if (li < 0 || ri < 0) return null;
  return joinOversizeCm(setJointGaps(doc, left, right, true), li, ri);
}
