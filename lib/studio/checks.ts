/**
 * lib/studio/checks.ts
 * Deterministic checks on a design. No network, no model inference.
 *
 * findUnsupportedBoards(): carcass boards that rest on nothing. Two boards are
 * joined when their faces touch. A board is supported when a chain of joined
 * boards leads from it to the floor (or to the plinth, when there is one).
 *
 * The piece is held by the wall too, unless it is marked as standing free
 * (globals.wallMounted === false): a board that reaches the back plane counts
 * as supported.
 *
 * Limits, on purpose:
 * - It checks sides, decks, shelves, backs, dividers and the top board. Doors,
 *   fixed fronts, casing, drawers and rods hang from hardware and are skipped.
 * - It says nothing about strength, sag or tipping.
 */
import { SPAN_DEFAULTS, spanOf, type StudioDocument } from "./document";
import { buildAssembly, withoutRemovedBoards, type Box3D, type BoxRole } from "./geometry";

const CARCASS: ReadonlySet<BoxRole> = new Set<BoxRole>([
  "side",
  "deck",
  "shelf",
  "back",
  "divider-panel",
  "top",
]);

/** Fixed to the wall unless marked as standing free. */
export function isWallMounted(doc: StudioDocument): boolean {
  return doc.globals.wallMounted !== false;
}

const SLACK = 0.0006; // 0.6 mm of rounding slack
const FACE = 0.001;   // 1 mm: shared length that counts as a face, not an edge

function touching(a: Box3D, b: Box3D, reach: number): boolean {
  let faces = 0;
  for (let axis = 0; axis < 3; axis += 1) {
    const gap = Math.max(
      a.pos[axis] - a.size[axis] / 2 - (b.pos[axis] + b.size[axis] / 2),
      b.pos[axis] - b.size[axis] / 2 - (a.pos[axis] + a.size[axis] / 2),
    );
    if (gap > reach) return false;
    if (gap < -FACE) faces += 1;
  }
  return faces >= 2;
}

/** Carcass boards with no path of joined boards down to the floor. */
export function findUnsupportedBoards(doc: StudioDocument): Box3D[] {
  const plinth = spanOf(doc, "plinth");
  const floor = plinth ? (plinth.height ?? SPAN_DEFAULTS.plinthHeight) / 100 : 0;
  // Boards inside a subdivided block are drawn half a thickness clear of the
  // carcass, so boards up to that far apart count as joined.
  const reach = doc.globals.thickness / 2000 + SLACK;
  const boards = withoutRemovedBoards(doc, buildAssembly(doc)).filter(
    (b) => CARCASS.has(b.role) && (!b.rotation || b.rotation.every((r) => r === 0)),
  );

  // Each run after a corner stands on its own.
  const runs = new Map<number, Box3D[]>();
  for (const b of boards) {
    const r = b.meta?.run ?? 0;
    runs.set(r, [...(runs.get(r) ?? []), b]);
  }

  const floating: Box3D[] = [];
  for (const run of runs.values()) {
    const supported = new Set<number>();
    const queue: number[] = [];
    // A piece hung on the wall: every board that reaches the wall is held by it.
    const wall = isWallMounted(doc)
      ? Math.max(...run.map((b) => b.pos[2] + b.size[2] / 2))
      : Number.POSITIVE_INFINITY;
    run.forEach((b, i) => {
      if (b.pos[1] - b.size[1] / 2 <= floor + SLACK || b.pos[2] + b.size[2] / 2 >= wall - SLACK) {
        supported.add(i);
        queue.push(i);
      }
    });
    while (queue.length > 0) {
      const i = queue.pop() as number;
      run.forEach((other, j) => {
        if (!supported.has(j) && touching(run[i], other, reach)) {
          supported.add(j);
          queue.push(j);
        }
      });
    }
    run.forEach((b, i) => {
      if (!supported.has(i)) floating.push(b);
    });
  }
  return floating;
}

/**
 * True when the piece only stands because it is marked as hung on the wall:
 * without the wall some boards would rest on nothing.
 */
export function hangsOnWall(doc: StudioDocument): boolean {
  if (!isWallMounted(doc)) return false;
  return findUnsupportedBoards({ ...doc, globals: { ...doc.globals, wallMounted: false } }).length > 0;
}
