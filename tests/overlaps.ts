/**
 * tests/overlaps.ts
 * Boards that sit inside each other: two cut boards of one run that share
 * more than half a millimeter on all three axes. Such a pair cannot be built
 * as drawn, so one of the two is cut too big.
 *
 * Allowed on purpose: a drawer bottom sits in grooves of the drawer's back
 * and inner front.
 */
import type { Box3D } from "@/lib/studio/geometry";

const IN_GROOVE = new Set(["drawer-back+drawer-bottom", "drawer-bottom+drawer-inner-front"]);
const TOL = 0.0005;

export function boardsInsideEachOther(boxes: Box3D[]): string[] {
  const cut = boxes.filter((b) => b.role !== "hanging-bar" && (!b.rotation || b.rotation.every((r) => r === 0)));
  const found: string[] = [];
  for (let i = 0; i < cut.length; i += 1) {
    for (let j = i + 1; j < cut.length; j += 1) {
      const a = cut[i];
      const b = cut[j];
      if ((a.meta?.run ?? 0) !== (b.meta?.run ?? 0)) continue;
      if (IN_GROOVE.has([a.role, b.role].sort().join("+"))) continue;
      const shared = [0, 1, 2].map(
        (ax) =>
          Math.min(a.pos[ax] + a.size[ax] / 2, b.pos[ax] + b.size[ax] / 2) -
          Math.max(a.pos[ax] - a.size[ax] / 2, b.pos[ax] - b.size[ax] / 2),
      );
      if (shared.every((v) => v > TOL)) {
        found.push(`${a.id} / ${b.id}: ${shared.map((v) => Math.round(v * 1000) / 10).join(" × ")} cm`);
      }
    }
  }
  return found;
}
