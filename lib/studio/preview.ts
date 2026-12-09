/**
 * lib/studio/preview.ts
 * Compact front-view summary of a Studio document, small enough to ship with the
 * project list so each card can draw the design without loading the document.
 *
 * Built in the worker from the stored JSON (see workers/studio-repo.ts) and
 * rendered as SVG by components/studio/projects/ProjectThumbnail.tsx.
 */
import {
  CELL_FACES,
  cellFront,
  cellInterior,
  type CellFront,
  type CellInterior,
  type StudioDocument,
} from "./document";
import { legacyModeOf } from "./migrate";

export interface PreviewCell {
  /** Height in cm. */
  h: number;
  /** Interior, omitted when "empty". */
  i?: Exclude<CellInterior, "empty">;
  /** Front door, omitted when "none". */
  f?: Exclude<CellFront, "none">;
  /** Drawer / shelf / divider count, when the interior uses one. */
  n?: number;
  /** True when the cell is a hole (active === false). */
  v?: true;
  /** Carcass boards switched off: any of l, r, t, b, k (back). */
  x?: string;
}

export interface PreviewColumn {
  /** Width in cm. */
  w: number;
  /** Bottom to top, like the document. */
  cells: PreviewCell[];
}

export type StudioPreview =
  | {
      kind: "cabinet";
      columns: PreviewColumn[];
      /** Top board over the piece: thickness in cm. */
      top?: number;
      /** Plinth height in cm. */
      plinth?: number;
    }
  | {
      kind: "desk";
      w: number;
      h: number;
      top: number; // top thickness, cm
      inset: number; // leg inset, cm
      apron: number; // apron height, cm (0 = none)
      modesty: boolean;
    }
  | { kind: "door"; w: number; h: number; style: string; rails: number }
  | { kind: "column"; w: number; h: number; plinth: number; cap: number };

const MAX_COLUMNS = 12;
const MAX_CELLS = 16;

const num = (value: unknown, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : fallback;

/** Never throws: a malformed document yields an empty cabinet preview. */
export function buildStudioPreview(doc: StudioDocument): StudioPreview {
  try {
    // Only a project still saved in an old mode is drawn from its config.
    const mode = legacyModeOf(doc) ?? "cabinet";

    if (mode === "desk" && doc.deskConfig) {
      const d = doc.deskConfig;
      return {
        kind: "desk",
        w: num(d.width, 140),
        h: num(d.height, 75),
        top: num(d.topThickness, 25) / 10,
        inset: Math.max(0, d.legInset ?? 0),
        apron: d.apron ? num(d.apronHeight, 70) / 10 : 0,
        modesty: Boolean(d.modesty),
      };
    }
    if (mode === "door" && doc.doorConfig) {
      const d = doc.doorConfig;
      return {
        kind: "door",
        w: num(d.width, 82),
        h: num(d.height, 203),
        style: d.style ?? "slab",
        rails: Math.max(0, d.midRails ?? 0),
      };
    }
    if (mode === "column" && doc.columnConfig) {
      const c = doc.columnConfig;
      return {
        kind: "column",
        w: num(c.colWidth, 30),
        h: num(c.height, 250),
        plinth: c.plinth ? num(c.plinthHeight, 10) : 0,
        cap: c.cap ? num(c.capHeight, 8) : 0,
      };
    }

    const columns = (doc.columns ?? []).slice(0, MAX_COLUMNS).map((col) => ({
      w: num(col.width, 45),
      cells: (col.cells ?? []).slice(0, MAX_CELLS).map((cell) => {
        const out: PreviewCell = { h: num(cell.height, 30) };
        const interior = cellInterior(cell);
        const front = cellFront(cell);
        if (interior !== "empty") out.i = interior;
        if (front !== "none") out.f = front;
        if (interior === "drawer") out.n = Math.max(1, cell.drawerCount ?? 1);
        if (interior === "shelf") out.n = Math.max(1, cell.shelfCount ?? 1);
        if (interior === "divider") out.n = Math.max(1, cell.dividerCount ?? 1);
        if (cell.active === false) out.v = true;
        // Only boards the user switched off on this block (cell.faces).
        const off = CELL_FACES.filter((f) => cell.faces?.[f] === false)
          .map((f) => (f === "back" ? "k" : f[0]))
          .join("");
        if (off && cell.active !== false) out.x = off;
        return out;
      }),
    }));
    const preview: StudioPreview = { kind: "cabinet", columns };
    const top = (doc.spans ?? []).find((s) => s.kind === "top");
    const plinth = (doc.spans ?? []).find((s) => s.kind === "plinth");
    if (top) preview.top = num(top.thickness, num(doc.globals?.thickness, 18)) / 10;
    if (plinth) preview.plinth = num(plinth.height, 10);
    return preview;
  } catch {
    return { kind: "cabinet", columns: [] };
  }
}

export function isEmptyPreview(preview: StudioPreview | undefined): boolean {
  return (
    !preview ||
    (preview.kind === "cabinet" &&
      preview.columns.every((col) => col.cells.length === 0))
  );
}
