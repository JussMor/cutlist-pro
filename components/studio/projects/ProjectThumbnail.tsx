import type { PreviewCell, StudioPreview } from "@/lib/studio/preview";
import { isEmptyPreview } from "@/lib/studio/preview";

/**
 * Front-view line drawing of a project, in the same visual language as the 2D
 * editor: accent uprights and decks, solid fronts with handle dots, outlined
 * open compartments. Pure SVG from the compact preview — no document fetch.
 */

const VIEW = 100; // square viewBox
const FIT = 58; // the drawing occupies at most this much of the tile
const INK = "#1a1918"; // handle dots, on top of solid fronts

type Shape = React.ReactElement;

function describe(preview: StudioPreview | undefined): string {
  if (isEmptyPreview(preview) || !preview) return "Proyecto sin diseño todavía";
  switch (preview.kind) {
    case "desk":
      return `Escritorio de ${Math.round(preview.w)} por ${Math.round(preview.h)} cm`;
    case "door":
      return `Puerta de ${Math.round(preview.w)} por ${Math.round(preview.h)} cm`;
    case "column":
      return `Columna de ${Math.round(preview.w)} por ${Math.round(preview.h)} cm`;
    default: {
      const n = preview.columns.length;
      return `Mueble de ${n} ${n === 1 ? "columna" : "columnas"}`;
    }
  }
}

function cabinetShapes(
  columns: { w: number; cells: PreviewCell[] }[],
  topSpan = 0,
): { shapes: Shape[]; width: number; height: number } {
  // A board switched off in every cell of a column (see PreviewCell.x).
  const allOff = (i: number, face: string) =>
    !columns[i] || columns[i].cells.every((c) => c.v || c.x?.includes(face));
  const heights = columns.map((c) => c.cells.reduce((sum, cell) => sum + cell.h, 0));
  const width = columns.reduce((sum, c) => sum + c.w, 0);
  const height = Math.max(...heights, 1);
  // Line weights scale with the piece so small and large designs read the same.
  const t = Math.max(width, height) * 0.017; // upright thickness
  const d = t * 0.62; // deck thickness
  const g = t * 0.75; // gap between structure and fronts
  const shapes: Shape[] = [];
  let key = 0;
  const rect = (x: number, y: number, w: number, h: number, extra?: object) => {
    if (w <= 0 || h <= 0) return;
    shapes.push(<rect key={key++} x={x} y={y} width={w} height={h} {...extra} />);
  };
  const dot = (cx: number, cy: number, r: number) =>
    shapes.push(<circle key={key++} cx={cx} cy={cy} r={r} fill={INK} />);

  // Uprights: one per column boundary, as tall as the taller neighbour.
  let x = 0;
  columns.forEach((col, i) => {
    const left = Math.max(heights[i], i > 0 ? heights[i - 1] : 0);
    if (!(allOff(i, "l") && (i === 0 || allOff(i - 1, "r")))) rect(x - t / 2, 0, t, left);
    if (i === columns.length - 1 && !allOff(i, "r")) rect(x + col.w - t / 2, 0, t, heights[i]);

    const x0 = x + t / 2 + g;
    const innerW = col.w - t - 2 * g;
    let y = 0;
    if (!col.cells[0]?.x?.includes("b")) rect(x0, 0, innerW, d); // floor deck
    col.cells.forEach((cell, ci) => {
      const top = y + cell.h;
      const above = col.cells[ci + 1];
      // The deck above stays while either block wants it; a top span replaces the last one.
      const deckOff = cell.x?.includes("t") && (!above || above.x?.includes("b"));
      if (!deckOff && !(topSpan > 0 && !above)) rect(x0, top - d, innerW, d);
      const cy0 = y + d + g;
      const ch = cell.h - d - 2 * g - (y === 0 ? 0 : 0);
      if (!cell.v && ch > 0) {
        const r = Math.min(t * 0.5, ch * 0.12, innerW * 0.05);
        if (cell.f) {
          // A door covers the whole compartment.
          if (cell.f === "double") {
            const half = (innerW - g) / 2;
            rect(x0, cy0, half, ch);
            rect(x0 + half + g, cy0, half, ch);
            dot(x0 + half - r * 2.4, cy0 + ch * 0.5, r);
            dot(x0 + half + g + r * 2.4, cy0 + ch * 0.5, r);
          } else {
            rect(x0, cy0, innerW, ch);
            if (cell.f === "left") dot(x0 + innerW - r * 2.4, cy0 + ch * 0.5, r);
            else if (cell.f === "right") dot(x0 + r * 2.4, cy0 + ch * 0.5, r);
            else if (cell.f !== "panel") dot(x0 + innerW / 2, cy0 + r * 2.4, r);
          }
        } else if (cell.i === "drawer") {
          const n = Math.min(cell.n ?? 1, 8);
          const dh = (ch - (n - 1) * g) / n;
          for (let k = 0; k < n; k += 1) {
            const dy = cy0 + k * (dh + g);
            rect(x0, dy, innerW, dh);
            const rr = Math.min(r, dh * 0.16);
            dot(x0 + innerW / 2 - rr * 2, dy + dh * 0.68, rr);
            dot(x0 + innerW / 2 + rr * 2, dy + dh * 0.68, rr);
          }
        } else {
          // Open compartment: thin outline, plus a hint of what is inside.
          // A block that lost part of its box is not outlined.
          const sw = d * 0.45;
          if (!cell.x) {
            rect(x0 + sw / 2, cy0 + sw / 2, innerW - sw, ch - sw, {
              fill: "none",
              stroke: "currentColor",
              strokeWidth: sw,
            });
          }
          const n = Math.min(cell.n ?? 1, 6);
          if (cell.i === "shelf") {
            for (let k = 1; k <= n; k += 1) {
              rect(x0, cy0 + (ch * k) / (n + 1) - sw / 2, innerW, sw);
            }
          } else if (cell.i === "divider") {
            for (let k = 1; k <= n; k += 1) {
              rect(x0 + (innerW * k) / (n + 1) - sw / 2, cy0, sw, ch);
            }
          } else if (cell.i === "hanging") {
            rect(x0 + innerW * 0.08, cy0 + ch * 0.82, innerW * 0.84, sw * 1.4);
          }
        }
      }
      y = top;
    });
    x += col.w;
  });
  // Board laid over the whole piece (desk top, counter).
  if (topSpan > 0) rect(-t / 2, height - Math.max(topSpan, d), width + t, Math.max(topSpan, d));
  return { shapes, width, height };
}

function singleShapes(
  preview: Exclude<StudioPreview, { kind: "cabinet" }>,
): { shapes: Shape[]; width: number; height: number } {
  const { w, h } = preview;
  const t = Math.max(w, h) * 0.02;
  const shapes: Shape[] = [];
  let key = 0;
  const rect = (x: number, y: number, rw: number, rh: number, extra?: object) =>
    shapes.push(<rect key={key++} x={x} y={y} width={rw} height={rh} {...extra} />);
  const outline = { fill: "none", stroke: "currentColor", strokeWidth: t * 0.5 };

  if (preview.kind === "desk") {
    const top = Math.max(preview.top, t);
    const inset = Math.min(preview.inset, w * 0.3);
    rect(0, h - top, w, top); // top
    rect(inset, 0, t, h - top); // legs
    rect(w - inset - t, 0, t, h - top);
    if (preview.apron > 0) {
      rect(inset + t, h - top - preview.apron, w - 2 * inset - 2 * t, t * 0.6);
    }
    if (preview.modesty) {
      rect(inset + t * 2, h * 0.35, w - 2 * inset - 4 * t, h * 0.4, outline);
    }
  } else if (preview.kind === "door") {
    if (preview.style === "slab") {
      rect(0, 0, w, h);
      shapes.push(<circle key={key++} cx={w * 0.86} cy={h * 0.5} r={t * 0.8} fill={INK} />);
    } else {
      rect(t * 0.25, t * 0.25, w - t * 0.5, h - t * 0.5, outline);
      const m = w * 0.16;
      rect(m, m * 1.2, w - 2 * m, h - m * 2.2, outline);
      for (let k = 1; k <= Math.min(preview.rails, 4); k += 1) {
        rect(m, m * 1.2 + ((h - m * 2.2) * k) / (preview.rails + 1), w - 2 * m, t * 0.5);
      }
    }
  } else {
    rect(t * 0.25, t * 0.25, w - t * 0.5, h - t * 0.5, outline);
    if (preview.plinth > 0) rect(0, 0, w, Math.max(preview.plinth, t));
    if (preview.cap > 0) rect(0, h - Math.max(preview.cap, t), w, Math.max(preview.cap, t));
  }
  return { shapes, width: w, height: h };
}

export function ProjectThumbnail({
  preview,
  className,
}: {
  preview: StudioPreview | undefined;
  className?: string;
}) {
  const label = describe(preview);

  if (isEmptyPreview(preview) || !preview) {
    return (
      <div
        role="img"
        aria-label={label}
        className={`flex items-center justify-center ${className ?? ""}`}
      >
        <span className="rounded-lg border border-dashed border-[#4a4744] px-3 py-2 text-xs text-[#8f8a85]">
          Sin diseño
        </span>
      </div>
    );
  }

  const { shapes, width, height } =
    preview.kind === "cabinet" ? cabinetShapes(preview.columns, preview.top) : singleShapes(preview);
  const scale = FIT / Math.max(width, height, 1);
  const tx = (VIEW - width * scale) / 2;
  const ty = (VIEW + height * scale) / 2;

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${VIEW} ${VIEW}`}
      preserveAspectRatio="xMidYMid meet"
      className={`text-[#ffb800] ${className ?? ""}`}
    >
      {/* Shapes are authored in cm with y up; flip and fit them to the tile. */}
      <g transform={`translate(${tx} ${ty}) scale(${scale} ${-scale})`} fill="currentColor">
        {shapes}
      </g>
    </svg>
  );
}
