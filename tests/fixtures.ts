/**
 * tests/fixtures.ts
 * Hand-written Studio documents with fixed ids, covering every grid feature the
 * geometry and cut-list engines support today. Add a fixture when a feature is
 * added; never edit one to make a test pass.
 */
import type {
  StudioCell,
  StudioColumn,
  StudioDocument,
  StudioGlobals,
} from "@/lib/studio/document";

const cell = (id: string, patch: Partial<StudioCell>): StudioCell => ({
  id,
  height: 30,
  interior: "shelf",
  front: "none",
  ...patch,
});

const column = (
  id: string,
  width: number,
  cells: StudioCell[],
  patch: Partial<StudioColumn> = {},
): StudioColumn => ({ id, width, cells, ...patch });

function doc(
  id: string,
  columns: StudioColumn[],
  globals: Partial<StudioGlobals> = {},
): StudioDocument {
  return {
    id,
    title: id,
    columns,
    globals: { depth: 45, thickness: 15, overhang: 0, ...globals },
    manualPanels: [],
    createdAt: 0,
    updatedAt: 0,
  };
}

export const GRID_FIXTURES: StudioDocument[] = [
  doc("empty", []),

  doc("single-shelf", [
    column("A", 60, [cell("a1", { height: 80, interior: "shelf", shelfCount: 2 })]),
  ]),

  // Two drawer chests side by side, one with an open niche on top.
  doc(
    "chest-two-columns",
    [
      column("A", 80, [cell("a1", { height: 90, interior: "drawer", drawerCount: 5 })]),
      column("B", 80, [
        cell("b1", { height: 90, interior: "drawer", drawerCount: 5 }),
        cell("b2", { height: 30, interior: "empty" }),
      ]),
    ],
    { thickness: 18 },
  ),

  // Every front type and the hanging interior.
  doc(
    "wardrobe-fronts",
    [
      column("A", 90, [
        cell("a1", { height: 180, interior: "hanging", front: "double" }),
        cell("a2", { height: 40, interior: "empty", front: "flip-up" }),
      ]),
      column("B", 45, [
        cell("b1", { height: 110, interior: "shelf", shelfCount: 3, front: "left" }),
        cell("b2", { height: 110, interior: "shelf", shelfCount: 2, front: "right" }),
      ]),
      column("C", 60, [
        cell("c1", { height: 70, interior: "drawer", drawerCount: 3 }),
        cell("c2", { height: 150, interior: "shelf", shelfCount: 4 }),
      ]),
    ],
    { depth: 60, thickness: 18 },
  ),

  // Taller than one board: the column splits into stacked modules.
  doc("tall-split", [
    column("A", 50, [
      cell("a1", { height: 100, interior: "shelf", shelfCount: 2 }),
      cell("a2", { height: 100, interior: "shelf", shelfCount: 2 }),
      cell("a3", { height: 80, interior: "empty", front: "double" }),
    ]),
    column("B", 50, [cell("b1", { height: 200, interior: "hanging" })]),
  ]),

  // Voids (active: false) and a subgrid with one empty sub-cell.
  doc("voids-subgrid", [
    column("A", 40, [
      cell("a1", { height: 40, interior: "empty" }),
      cell("a2", { height: 40, interior: "empty", active: false }),
      cell("a3", { height: 40, interior: "shelf", shelfCount: 1 }),
    ]),
    column("B", 80, [
      cell("b1", {
        height: 80,
        interior: "empty",
        subgrid: {
          cols: 2,
          rows: 2,
          cells: [
            { id: "s00", row: 0, col: 0 },
            { id: "s01", row: 0, col: 1 },
            { id: "s10", row: 1, col: 0, active: false },
            { id: "s11", row: 1, col: 1 },
          ],
        },
      }),
      cell("b2", { height: 40, interior: "empty", active: false }),
    ]),
    column("C", 40, [cell("c1", { height: 120, interior: "shelf", shelfCount: 3 })]),
  ]),

  // Merged decks, an open joint, a shared door, a hidden back and a carcass-less column.
  doc(
    "merges-and-joints",
    [
      column("A", 60, [
        cell("a1", { height: 60, interior: "shelf", shelfCount: 1, front: "left" }),
        cell("a2", { height: 60, interior: "shelf", shelfCount: 1, front: "left" }),
      ]),
      column("B", 60, [
        cell("b1", { height: 60, interior: "empty" }),
        cell("b2", { height: 60, interior: "empty" }),
      ]),
      column("C", 60, [cell("c1", { height: 120, interior: "empty" })]),
      column("D", 50, [cell("d1", { height: 120, interior: "drawer", drawerCount: 4 })], {
        noCarcass: true,
      }),
    ],
    {
      mergedDecks: ["A:B/0/1"],
      openJoints: ["B:C"],
      spanningFronts: ["A/a1/a2"],
      hiddenBackPanels: ["C/c1"],
    },
  ),

  doc("dividers-appliance", [
    column("A", 90, [
      cell("a1", { height: 60, interior: "divider", dividerCount: 2 }),
      cell("a2", { height: 45, interior: "appliance" }),
    ]),
  ]),

  // Independent blocks: own depth (shallow hutch, protruding box) and own width.
  doc(
    "own-size-blocks",
    [
      column("A", 60, [
        cell("a1", { height: 70, interior: "drawer", drawerCount: 3 }),
        cell("a2", { height: 40, interior: "shelf", shelfCount: 1, depth: 30 }),
        cell("a3", { height: 30, interior: "empty", width: 40, align: "center" }),
      ]),
      column("B", 50, [
        cell("b1", { height: 110, interior: "shelf", shelfCount: 2 }),
        cell("b2", { height: 30, interior: "empty", front: "left", depth: 60, width: 30, align: "right" }),
      ]),
    ],
    { depth: 45, thickness: 18 },
  ),

  // Two independent blocks side by side, plus one next to a void.
  doc("own-size-neighbors", [
    column("A", 50, [cell("a1", { height: 60, interior: "empty", depth: 40 })]),
    column("B", 50, [
      cell("b1", { height: 60, interior: "shelf", shelfCount: 1, depth: 25 }),
      cell("b2", { height: 30, interior: "empty", active: false }),
    ]),
    column("C", 50, [cell("c1", { height: 90, interior: "empty" })]),
  ]),

  // Boards removed one by one: a shelf, a back and a carcass deck.
  doc(
    "removed-boards",
    [
      column("A", 60, [
        cell("a1", { height: 80, interior: "shelf", shelfCount: 3, front: "double" }),
        cell("a2", { height: 40, interior: "empty" }),
      ]),
    ],
    { removedBoards: ["A/a1/shelf/1", "A/a2/back/0", "deck/A/a2~_", "does/not/exist"] },
  ),

  // Documents saved before `interior` / `front` existed.
  doc("legacy-cell-types", [
    column("A", 60, [
      { id: "a1", height: 70, type: "doors" },
      { id: "a2", height: 70, type: "left-door" },
    ]),
    column("B", 60, [
      { id: "b1", height: 70, type: "drawer", drawerCount: 3 },
      { id: "b2", height: 35, type: "shelf", shelfCount: 1 },
      { id: "b3", height: 35, type: "multiple" },
    ]),
  ]),
];
