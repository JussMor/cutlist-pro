/**
 * lib/studio/sheets.ts
 * The size of each material's sheet. The catalog does not carry sizes, so a
 * sheet is as big as: the size set for it in the project, else the size in
 * its name ("MDF PLUS 4mm 213x244", "2,15 x 2,44"), else the project's sheet.
 * A trim taken off every edge leaves the part that can be cut.
 */
import type { StockSheet } from "../domain/types";
import type { CutSetup } from "./document";

export interface SheetSize {
  /** cm, long side first. */
  L: number;
  W: number;
  source: "own" | "name" | "project";
}

const order = (a: number, b: number) => (a >= b ? { L: a, W: b } : { L: b, W: a });

/** Size written in a sheet's name, in cm, long side first; null when it does not say. */
export function sheetSizeFromName(name: string): { L: number; W: number } | null {
  const m = /(\d+(?:[.,]\d+)?)\s*[x×X]\s*(\d+(?:[.,]\d+)?)/.exec(name);
  if (!m) return null;
  const toCm = (v: string) => {
    const n = Number(v.replace(",", "."));
    return n < 10 ? Math.round(n * 1000) / 10 : n; // 2.44 is meters
  };
  const a = toCm(m[1]);
  const b = toCm(m[2]);
  // A sheet, not a thickness or a small part: both sides 30 cm or more.
  if (!(a >= 30 && b >= 30)) return null;
  return order(a, b);
}

export function sheetSizeFor(sheet: Pick<StockSheet, "odooId" | "name">, setup: CutSetup): SheetSize {
  const own = setup.sheetSizes?.[String(sheet.odooId)];
  if (own && own.L > 0 && own.W > 0) return { ...order(own.L, own.W), source: "own" };
  const named = sheetSizeFromName(sheet.name);
  if (named) return { ...named, source: "name" };
  return { ...order(setup.sheetL, setup.sheetW), source: "project" };
}

/** The part of a sheet left to cut once its edges are trimmed (cm). */
export function usableSize(size: { L: number; W: number }, setup: Pick<CutSetup, "trimCm">): { L: number; W: number } {
  const trim = Math.max(0, setup.trimCm ?? 0);
  return { L: Math.max(0, size.L - 2 * trim), W: Math.max(0, size.W - 2 * trim) };
}
