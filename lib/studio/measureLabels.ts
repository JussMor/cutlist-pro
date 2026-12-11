/**
 * lib/studio/measureLabels.ts
 * The measure tags of the exploded 3D view: one tag per cut-list part, not one
 * per board. Five equal shelves read once, as "H3 59 × 45 ×5", with the same
 * badge, measures and quantity as their row in the cut list.
 */
import { partOfBox, type StudioPanel } from "./despiece";
import type { Box3D } from "./geometry";

export interface MeasureLabel {
  /** The board the tag sits on. */
  box: Box3D;
  badge: string;
  /** Largo × ancho in cm, as the cut list shows them. */
  text: string;
  qty: number;
}

const fmt = (v: number) => String(Number(v.toFixed(1)));

/**
 * `boxes` are the boards as drawn; `panels` is the cut list of the same piece.
 * `skip` leaves out boards that are drawn faded (hidden or removed).
 *
 * A part with several boards can carry its tag on any of them, so the tags are
 * spread: parts with the fewest boards choose first, and each next part takes
 * the board farthest from the tags already placed. Six drawers then show their
 * five parts on different drawers instead of in one pile. A first tag goes on
 * the board farthest from `center`, the least covered in an exploded view.
 */
export function measureLabels(
  boxes: Box3D[],
  panels: StudioPanel[],
  center: [number, number, number],
  skip: (box: Box3D) => boolean = () => false,
): MeasureLabel[] {
  const known = new Set(panels.map((p) => p.key));
  const candidates = new Map<string, Box3D[]>();
  for (const box of boxes) {
    if (skip(box)) continue;
    // A top's part key carries its banding, which depends on the wall: try both.
    const part = [partOfBox(box), partOfBox(box, false)].find((p) => p && known.has(p.key));
    if (!part) continue;
    const list = candidates.get(part.key);
    if (list) list.push(box);
    else candidates.set(part.key, [box]);
  }
  const dist = (a: readonly number[], b: readonly number[]) =>
    (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

  const placed: Box3D[] = [];
  const chosen = new Map<string, Box3D>();
  const order = [...candidates.entries()].sort((a, b) => a[1].length - b[1].length);
  for (const [key, list] of order) {
    let best = list[0];
    let bestScore = -1;
    for (const box of list) {
      const apart = placed.length > 0 ? Math.min(...placed.map((p) => dist(p.pos, box.pos))) : 0;
      // Distance from the center only breaks ties between equally free boards.
      const score = apart + dist(box.pos, center) * 1e-3;
      if (score > bestScore) {
        best = box;
        bestScore = score;
      }
    }
    chosen.set(key, best);
    placed.push(best);
  }

  return panels.flatMap((panel) => {
    const box = chosen.get(panel.key);
    if (!box) return [];
    return [{ box, badge: panel.badge, text: `${fmt(panel.height)} × ${fmt(panel.width)}`, qty: panel.qty }];
  });
}
