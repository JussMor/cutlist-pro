# Unified Builder Plan

**Purpose:** Recommend one way to replace the Cabinet, Desk, Door, and Column modes with a single block-based builder that keeps the 2D grid, the generated 3D view, and the automatic cut list.

**EX:** Extend the existing grid into the only builder. Four primitives cover every piece: Block, Fill, Front, and Span. Each block can carry its own width, height, and depth, and any single piece can be removed. All new fields are optional, so every saved document keeps loading. Desk, door, and column become starter presets that insert ordinary blocks.

Companion documents: `docs/research/unified-builder-research.md` [1] and `docs/research/unified-builder-plan.svg`.

## 0. Priority and user feedback

The product priority is creative freedom: people build as much "mobiliario creativo" as they can imagine, and the grid stays as easy as it is today [1, Sec. 6].

| # | User request | Answer in this plan | Phase |
|---|---|---|---|
| F1 | Own width, height, and depth per block | Independent blocks (Sections 2, 5, 6) | 1 |
| F2 | Remove one added piece without touching the rest | "Dejar hueco" for a block and "Quitar pieza" for a single board (Sections 3, 5, 6) | 1 |

Production holds 16 projects. All 16 are grid cabinets and none uses the Desk, Door, or Column mode [1, Sec. 7].

## 1. Recommendation

Keep `StudioDocument.columns[].cells[]` as the single model [2], [3]. Add three things to it:

1. **Faces on a block.** Each of the five carcass boards of a cell (left, right, top, bottom, back) can be switched off. This generalizes the approved `active` flag [2].
2. **A fixed front.** `front: "panel"` adds a non-opening board on the front of a cell.
3. **Spans.** A board that runs along the outside of one or more columns: a top, a plinth, or a trim frame.

Remove `furnitureMode`, the three config objects, the three panes, and the mode selector. Replace them with presets, which are pure functions that return ordinary columns, cells, and spans.

**Basis.** A verified shelving configurator uses the same column, compartment, and clicked-on-front model [1, Sec. 3]. LEGO-style tools show that a fixed grid plus placement at valid positions is enough for fast building [1, Sec. 2]. The four modes already share the `Box3D[]` output and the cut-list function [4], [5].

**Inference:** the existing fields `noCarcass`, `hiddenBackPanels`, `mergedDecks`, `openJoints`, and `spanningFronts` are early forms of faces and spans. The plan names the pattern and completes it.

## 2. Primitives

| Primitive | LEGO analogy | Stored as | Status |
|---|---|---|---|
| **Block** ("Bloque") | A brick with its own size and removable walls | `StudioCell` in `columns[].cells[]`, plus optional `width`, `depth`, `align`, `faces`, and the existing `active` | Own size and `faces` are new |
| **Fill** ("Interior") | What sits inside the brick | `interior`, counts, `subgrid` | Exists |
| **Front** ("Frente") | A tile clipped to the front | `front`, plus the new value `"panel"` and optional `frontSpec` | Mostly exists |
| **Span** ("Tablero corrido") | A plate laid across several bricks | `doc.spans[]` with kind `top`, `plinth`, or `trim` | New |

The grid itself (columns left to right, cells bottom to top) stays as is. `manualPanels` ("Pieza extra") stays as the escape hatch for a board the grid cannot express. Half of the production projects already use it [1, Sec. 7].

**Independent block.** A block with its own width or depth behaves like a separate LEGO brick: a complete box with its own sides, top, bottom, and back at its own size. Blocks without an own size keep sharing boards exactly as today.

**Remove a piece.** Any generated board can be taken out by itself. The 3D view and the cut list both drop it, and nothing else moves.

## 3. Interaction model

The order of taps on a phone. The desktop layout shows the same controls beside the canvas.

1. **Create and name the project.** Unchanged.
2. **Pick a starter or start blank.** An empty canvas shows one row: "Mueble", "Closet", "Escritorio", "Puerta", "Columna", "En blanco". One tap inserts ordinary blocks. No mode is stored.
3. **Grow the grid.** Tap "+" at the left or right to add a column. Tap "+" above a column to add a block. Unchanged.
4. **Tap a block.** The inspector opens with rows in a fixed order:
   1. **Caja:** three shortcuts ("Completa", "Sin caja", "Hueco") and five face toggles.
   2. **Interior:** the existing choices, plus "Dividir" for the subgrid.
   3. **Frente:** the existing choices, plus "Fijo".
   4. **Medidas:** three big-number tiles, Width, Height, and Depth, shown as soon as a block is selected. Width and Depth carry a chain button. Chain closed: the tile edits the shared value (column width, depth of the piece). Chain open: the value belongs to this block only. A position row (left, center, right) appears only when the block is narrower than its place.
   5. **Eliminar:** two buttons. "Dejar hueco" keeps the space and empties it. "Eliminar" removes the block and lets the blocks above drop.
5. **Tap an edge.** An edge between two blocks toggles the shared board. The top edge of the piece offers "Tablero superior". The bottom edge offers "Zocalo". The outline of a front offers "Marco".
6. **Look at the 3D view.** It regenerates after every tap. Phones keep the "Ver en 3D" switch.
   - **Remove one board:** open "Piezas" in the inspector and tap the board, or long-press it in the exploded 3D view. The same tap puts it back. The 3D layers menu lists every removed board under "Piezas quitadas".

**Design rule for every control:** minimal and dynamic. A control appears only when it applies, and a number is edited by tapping it. The product owner named this the most important feature of the app (Dec. 9, 2026).
7. **Open the cut list.** Unchanged. It always derives from the same document.

Tap counts from a blank canvas (**Inference**, counted from this flow): a plain desk takes 6 taps, a loose door takes 4. A starter takes 1.

Rules that keep it simple:

- Every control is a tap or a stepper. Nothing is dragged in 3D.
- "+" and edge handles appear only where the result is valid.
- Each hit area on a phone measures at least 1 cm [1, Sec. 3].
- "Sin caja" keeps the fill and the front. "Hueco" removes everything.

## 4. Desk, door, and column as compositions

Widths below are outer sizes. `geometry.ts` places side boards on column boundaries, so each starter subtracts one board thickness when it writes `column.width` [4].

### Desk (140 × 70 × 75 cm)

- One column, one block, `interior: "empty"`, `front: "none"`.
- `faces: { bottom: false, back: false, top: false }`. The two remaining sides are the legs.
- One `top` span, 25 mm thick, over that column. Leg inset becomes left and right overhang.
- Apron: a thin block stacked on top with `front: "panel"`.
- Modesty panel: a block whose `back` face stays on.
- New capability: add a second column with `interior: "drawer"` under the same top span. That is a desk with a drawer pedestal.

```json
{
  "columns": [{ "id": "A", "width": 138.2, "cells": [
    { "id": "a1", "height": 75, "interior": "empty", "front": "none",
      "faces": { "bottom": false, "back": false, "top": false } }
  ]}],
  "spans": [{ "id": "s1", "kind": "top", "fromColumnId": "A", "toColumnId": "A", "thickness": 25 }],
  "globals": { "depth": 70, "thickness": 18, "overhang": 0 }
}
```

### Door (82.5 × 203 cm, 40 mm leaf)

- One column, one block, "Sin caja" (all five faces off).
- `front: "left"` with `frontSpec: { thickness: 40, style: "shaker", gaps: {...} }`.
- Casing ("tapa marco"): one `trim` span around the block, 7 cm wide, 12 mm thick, on one or two wall sides.

### Column cladding (30 × 30 cm pillar, 250 cm high)

- One column, one block, `front: "panel"`, top and bottom faces off.
- Exposed sides map to faces: one side keeps the front only, the corner case adds `left`, the wall case adds `left` and `back`, the full case adds `right`.
- Shelves or drawers on the front face become the block's `interior`.
- Plinth and cap become a `plinth` span and a `top` span.

### Other shapes

- Front-view L, U, T, O, and C silhouettes use `active: false`, as approved [2].
- A half shelf or a partial divider uses `subgrid`, as approved [2].
- Plan-view corners (an L-shaped kitchen run) are outside this plan's first four phases. See Phase 5.

## 5. Data-model changes

All additions are optional. A document without them behaves exactly as today.

```typescript
// lib/studio/document.ts
export type CellFront = "none" | "double" | "left" | "right" | "flip-up" | "panel";

/** Carcass boards of a block. Omitted or true = board present. */
export interface CellFaces {
  left?: boolean;
  right?: boolean;
  top?: boolean;
  bottom?: boolean;
  back?: boolean;
}

/** Only the values that differ from the globals. */
export interface FrontSpec {
  thickness?: number; // mm
  style?: "slab" | "shaker" | "shaker-glass";
  gaps?: { sides: number; top: number; bottom: number }; // mm
  stileWidth?: number; topRail?: number; bottomRail?: number; midRails?: number; // mm
}

export interface StudioCell {
  // existing fields, including active and subgrid, stay untouched
  /** Own size in cm. Omitted = column width / global depth. Setting either makes the block independent. */
  width?: number;                       // at most the column width
  depth?: number;
  align?: "left" | "center" | "right";  // where a narrower block sits in its column. Default "left".
  faces?: CellFaces;
  frontSpec?: FrontSpec;
}

export interface StudioSpan {
  id: string;
  kind: "top" | "plinth" | "trim";
  fromColumnId: string;
  toColumnId: string;   // same id = one column
  thickness?: number;   // mm, defaults to globals.thickness
  height?: number;      // cm: plinth height or trim width
  overhang?: { left?: number; right?: number; front?: number; back?: number }; // mm
  sides?: 1 | 2;        // trim only
}

export interface StudioDocument {
  // existing fields stay
  schemaVersion?: 2;
  spans?: StudioSpan[];
}

export interface StudioGlobals {
  // existing fields stay
  /** Boards removed one by one. Keys use column and cell ids, so they survive reordering. */
  removedBoards?: string[];             // Box3D.key, e.g. "${columnId}/${cellId}/${role}/${n}"
}
```

One resolver, in the style of the existing `cellInterior()` and `cellFront()` [3]:

```typescript
/** Single source of truth for which carcass boards a block has. */
export function cellFaces(doc, column, cell): Required<CellFaces>
// active === false          -> all false
// column.noCarcass          -> all false           (legacy alias, still honored)
// hiddenBackPanels has key  -> back false          (legacy alias, still honored)
// otherwise                 -> cell.faces over a default of all true
```

Compatibility with the approved design [2]:

- `active` keeps its meaning and its rules. `active: false` equals all faces off with no fill and no front.
- `subgrid` is unchanged. A sub-cell keeps its own `active` flag.
- `mergedDecks`, `openJoints`, and `spanningFronts` keep their string keys and their behavior.

## 6. Geometry and cut-list changes

Changes in `lib/studio/geometry.ts` [4]:

| Board | Rule today | Rule after |
|---|---|---|
| Side between two columns | Either neighbor is `active` and has a carcass | The left block's `right` face or the right block's `left` face is on |
| Deck between two cells | Either neighbor is `active` | The lower block's `top` face or the upper block's `bottom` face is on |
| Back | Block is active, column has a carcass, key is not hidden | The block's `back` face is on |
| Fill and front | Block is active | Unchanged |

New geometry:

- `front: "panel"` emits one fixed board the size of the opening.
- A `top` span emits one board over its columns, removes their top decks, and shortens the sides below it by its thickness. Total height stays as entered.
- A `plinth` span raises the piece and emits a kick board. Version one requires it to cover every column.
- A `trim` span emits two legs and one head on the front plane, doubled when `sides` is 2.
- `frontSpec.thickness` and a span's `thickness` are written into `Box3D.size`. The cut list already reads thickness from the box [5].
- **Independent block.** A block with `width` or `depth` is built as its own box: two sides, top, bottom, and back at the block's size. It sits back-flush and follows `align` inside its column. Its neighbors close themselves with their own boards, so a board is doubled where two boxes meet, as in real modular furniture.
- **Removed boards.** After generation, boxes whose key is in `removedBoards` are filtered out. The 3D view and the cut list read the same filtered list.

As built in Phase 1 [4]:

- For every shared-board rule an independent block counts as a void. The deck that closes a neighbor sits fully inside that neighbor, so the block keeps its exact height.
- The block's place reaches the outer face of the piece, or the inner face of a neighbor's side board. An own width is clamped to that place.
- Merged decks, grouped columns, and shared doors skip an independent block.
- Every board carries a stable `key` built from column and cell ids. `removedBoards` stores those keys.

Changes in `lib/studio/despiece.ts` [5]: one new role, `fixed-panel`, with badge "P", flat in the x-y plane, and no machining operations. Trim boards and fixed fronts use it. This gives those boards the correct width, height, and thickness, which the legacy modes get wrong today [1, Sec. 4].

The UI writes both faces when the user taps a shared edge. The stored rule stays an OR, which matches the approved `active` rule [2].

## 7. Saved documents

Facts:

- Documents are JSON in one D1 column. No SQL schema change is needed [6].
- Production holds no desk, door, or column project [1, Sec. 7]. No conversion of legacy designs is required.
- Every saved document still carries `furnitureMode` and the three config objects, because the store writes them on each save [7].

Design:

1. Add `lib/studio/migrate.ts` with a pure, idempotent function `migrateStudioDocument(doc)`, keyed on `schemaVersion`.
2. Call it in `load` in `store/studioStore.ts` and in the preview builder. Saving writes version 2. No bulk rewrite is required.
3. The function sets `schemaVersion: 2` and drops `furnitureMode` and the three configs. Columns, cells, and "Pieza extra" rows pass through untouched.
4. Safety guard: a document whose `furnitureMode` is `desk`, `door`, or `column` is left unconverted and opens read-only with a notice. The count is re-run on the day Phase 3 ships. If it is still zero, the guard is removed in Phase 4.

The desk, door, and column starters (Section 4) are written fresh as presets. They do not need to reproduce the legacy generators, whose cut-list rows are wrong today [1, Sec. 4].

## 8. What gets deleted

| Item | Path | Phase |
|---|---|---|
| Mode selector and its two mounts | `components/studio/FurnitureModeSelector.tsx`, `components/studio/StudioTopNav.tsx` | 3 |
| Three mode panes (about 780 lines) | `components/studio/design/DeskPane.tsx`, `DoorPane.tsx`, `ColumnPane.tsx` | 3 |
| Mode branches | `components/studio/design/DesignPane.tsx`, `components/studio/cutlist/CutlistPane.tsx`, `lib/studio/preview.ts` | 3 |
| Mode state and setters | `furnitureMode`, `deskConfig`, `doorConfig`, `columnConfig` in `store/studioStore.ts` | 3 |
| `overrideBoxes` prop | `components/studio/viewer/Viewer3D.tsx`, `Scene.tsx` | 3 |
| Legacy generators | `deskToBoxes`, `doorToBoxes`, `columnToBoxes` in `lib/studio/furnitureGeometry.ts` | 4 |
| Legacy fields | `furnitureMode` and the three configs on `StudioDocument` | 4 |

The config types move into `migrate.ts` as read-only legacy types.

## 9. Phased roadmap

Durations are my estimates for one developer and are **assumptions**.

| Phase | Scope | Exit test |
|---|---|---|
| **0. Safety net** | Test runner (`npm test`). Golden cut lists for sample grid documents and for the three legacy generators. Production mode count. | Golden files pass on the current code. **Done.** |
| **1. Free blocks** | The two user requests. Own `width`, `depth`, and `align` per block. "Dejar hueco" next to "Eliminar". `removedBoards` with the "Piezas" list and "Piezas quitadas". Three measure tiles in the inspector. | Golden files are byte-identical. New golden files cover independent blocks and removed boards. Both requests work on a phone. **Deployed to production, Dec. 9, 2026.** |
| **2. Faces, fixed front, spans** | `faces`, `front: "panel"`, `frontSpec.thickness`, `spans`, `cellFaces()`, the `fixed-panel` role. Five "Caja" chips in the block inspector. "+ Tapa", "+ Zócalo", "+ Marco" chips for the whole piece. | Golden files are byte-identical. A desk, a door, and a column cladding can each be built from blank. **Deployed to production, Dec. 9, 2026.** |
| **3. One builder** | Three starter chips on the empty canvas ("Escritorio", "Puerta", "Columna"). Mode selector and the three panes removed. `migrate.ts` and `schemaVersion`. Thumbnails and the 2D drawing show switched-off boards. | Each starter builds in one tap. `furnitureMode` is no longer written. **Deployed to production, Dec. 9, 2026.** |
| **4. Cleanup** | `lib/studio/furnitureGeometry.ts`, the legacy fields, the old-project notice, and the legacy thumbnail shapes are deleted. Legacy reading lives in `migrate.ts` only. | `grep furnitureMode` over the app code returns only `migrate.ts`. **Deployed to production, Dec. 9, 2026.** |
| **5. Corners, fit to width, support check** | `turn` flag on a column and a corner button between columns. "Total" tile that fits every column to an outer width. Amber "piezas sin apoyo" pill, with the same boards in red in 3D. | A two-column piece becomes an L in one tap. Typing a total width lands exactly. Every sample design passes the support check. **Deployed to production, Dec. 9, 2026.** |

Every phase is shippable by itself. Phase 1 delivers the user's two requests before any mode is removed.

### Phase 5 as built

Phase 5 had no written design. These are the decisions taken.

Corners (`StudioColumn.turn`, `planAssembly()` in `lib/studio/geometry.ts`):

- A corner splits the columns into runs. Each run is a complete carcass with its own end boards, so a corner adds one side board to the cut list.
- The cut list and the 2D drawing stay unfolded. Only the 3D view places the runs around the corner.
- Every corner is an inside corner that turns the same way. Two corners make a U.
- The next run stands in front of the end of the previous one, one board thickness clear of its fronts. This is a blind corner. No corner cabinet or filler strip is generated.
- A top board or plinth is made once per run. The two top boards butt at the corner. With an overhang they overlap there.
- "Agrupar" and "Unir tablero de piso" do not apply across a corner.
- **Assumption:** an inside corner with a blind end is the common kitchen and closet case. Outside corners and a choice of turn direction are not built.

Fit to width (`setTotalWidth()` in `lib/studio/document.ts`):

- The "Total" tile shows the outer width: the columns plus one board thickness.
- Typing a number scales every column by the same factor. The last column takes the rounding remainder.
- The tile is hidden on a piece with a corner. A block's own width is left as set.

Support check (`lib/studio/checks.ts`):

- Deterministic geometry, with no model inference. Two boards are joined when their faces touch. A board is supported when joined boards lead from it to the floor or the plinth.
- It covers sides, decks, shelves, backs, dividers, and the top board. Doors, fixed fronts, casing, drawers, and rods are skipped.
- It reports nothing about strength, sag, or tipping.
- It is a warning. It never blocks saving or the cut list.

### Control fixes after phase 5 (Dec. 9, 2026)

The owner tested phases 1 to 5 and raised three control problems. The findings and sources are in Section 8 of the research document. **Deployed to production, Dec. 9, 2026.**

| Point | Before | Now |
|---|---|---|
| Removing a block | "Dejar hueco" and "Eliminar" | "Vaciar" (the space stays) and "Eliminar" (the space closes). Each button draws the result and states it in one line. |
| Splitting a block | "Shape": two number fields, columns × rows | "Dividir": two counters, "A lo ancho" and "A lo alto", each with − and +. A hint says a tap on a part empties it. |
| Tapa, Zócalo, Marco | Three chips at the bottom of the control bar | Chips on the drawing: Tapa and Marco above the piece, Zócalo below it. A chip shows its size while on. The top, the plinth, and the frame are drawn in 2D. A tap on a chip or on the drawn board opens its size tiles, with "Quitar" and "Listo". |

Decisions and limits:

- The split counters sit in the block panel. Buttons drawn on the block itself were too small on short blocks.
- The top board is drawn at the height of the tallest column, as the 3D view builds it.
- The frame is a drawing only. Its chip is the control.
- The model did not change. No saved project is affected, and the cut-list tests are unchanged.
- The depth work (top view, "Recta", "L", "U") is not started.

### Phase 6 as built: the top view (Dec. 9, 2026)

The owner reported that shapes work in width and height and have no equal tool in depth. Section 8 of the research document holds the findings. This phase is options A and B of that section. **Deployed to production, Dec. 9, 2026** (commit `76061ea`, frontend version `42eb91dc`).

What the user sees:

- A "Planta" strip under the front view: the piece seen from above. Each side is a rectangle with its length and depth. The thick edge is the side the fronts are on.
- Three chips: "Recta", "L", "U". One tap sets the shape.
- A tap on a side opens two tiles: "Largo" and "Fondo".
- The strip steps aside while a block is selected.

Decisions:

- **A side, not a column, carries a depth** (`StudioColumn.depth`, read through `runDepthCm()`). The first side uses the depth of the piece. A later side follows the piece until it gets its own depth. A depth per column inside one straight side is not built; a block's own Depth tile covers that case.
- **Shape presets place corners at the ends** (`setPlanShape()`). L turns before the last column. U turns after the first and before the last. A piece with too few columns gets a copy of its end column as the new side, 60 cm long. Going back to "Recta" keeps every column.
- **The first side of a U is made longer by the depth of the middle side.** The end of a side stands behind the side that follows, so that part is out of view.
- **Tops meet at a corner.** After a corner the top board is longer by one board thickness, less twice the overhang, so the two tops butt edge to edge. This changes the cut list of a piece with a corner and a top: the golden file `grid-corner-l` was re-recorded on purpose (61.8 → 63.6 cm).
- The plan of a U is drawn a quarter turn round, so its middle side is at the top.
- The corner button between two columns stays in the front view.

Also in this change: the "Con carcasa / Sin carcasa" option is removed at the owner's request. A column saved without its box keeps working and shows one button, "Volver a poner carcasa".

Limits:

- Every corner is still an inside corner that turns the same way. A return on the left of an L is not built.
- An L or U top is two or three rectangles. The joint always runs along the front edge of the side before the corner.
- A desk gets a leg board on each side of every corner.
- The "Total" tile is hidden on a piece with a corner. "Largo" of each side replaces it.
- Project thumbnails still draw a piece with a corner unfolded.

### Door with its frames; Columna and the plinth chip removed (Dec. 9, 2026)

The owner's report, with a photo of a room door: a door has an inner and an outer frame and the builder made neither; "Tapa" and "Marco" belong to a door only; the plinth chip should go; the Columna starter is of no use. **Deployed Dec. 9, 2026** (commit `8ccf923`, frontend version `c41003b4`).

- **Door starter.** One tap makes the door of the photo: the leaf, the inner frame ("Marco": two legs and a head, as deep as the wall, 10 cm) and the casing on both faces of the wall ("Tapa marco", 7 cm), laid over the edge of the frame. The 82.5 x 203 cm size is the clear opening; the leaf is that minus its 3 mm reveal. The leaf hangs inside the frame (`FrontSpec.inset`). All ordinary boards: the frame is the block's two sides and top, the casing is the `trim` span.
- **Door chips.** "Marco" and "Tapa marco" show only on a door piece. A door is read from its boards (`isDoorPiece` in `lib/studio/starters.ts`): one block, a hinged leaf, open at the floor and at the back. Nothing is stored about it. "Marco" off and on again keeps the opening, so the leaf is never recut (`setDoorFrame`).
- **"Tapa" (top board) and "Zócalo".** No longer offered on any piece. A top or a plinth already on a piece keeps its chip and its sizes, so a desk keeps its top and a saved wardrobe keeps its plinth. **Inference:** the owner's "tapa" was read as the casing ("tapa marco"), and "zócalo debe desaparecer" as every piece, not doors only.
- **Columna starter.** Removed from the blank canvas. `columnStarter` stays for projects saved in the old Column mode.
- **Old Door-mode projects** open as before: a leaf and its optional casing, no inner frame.
- **Frame as one piece, with its stop.** The head of the inner frame has the color of its legs. The frame carries the stop ("batiente"): a strip around the inside of the frame that the leaf closes against. It runs from right behind the leaf to the back edge of the frame, so its depth is the wall minus the leaf. Same board as the frame: two legs of 6 x 203 cm and a head of 6 x 78.9 cm on the default door (`finishDoorFrame` in `lib/studio/geometry.ts`, board type `door-stop`).
- **The casing lies over the frame.** The casing ends at the clear opening and covers the front edge of the inner frame, so from the front only the casing shows. Its sizes no longer depend on the frame: legs 7 x 203 cm, heads 96.5 x 7 cm on the default door. The side of the frame inside the wall thickness stays visible between the two casings.
- **Casing in its own color.** In the 3D view each part of a door has its own color: the leaf is yellow, the frame is blue, the stop is pink, the casing is violet (`ROLE_COLORS` and `CASING_COLOR` in `lib/studio/colors.ts`). The front drawing keeps its melamine palette.
- **The frames never leave the door.** The door is a column of the piece (`doorColumnIndex` in `lib/studio/document.ts`). Columns added beside it leave it a door: its frame, its stop and its casing stay around that column, in the 3D view, the cut list and the front view.
- **Hiding one part.** "Tapa marco" has chips for Izquierda, Arriba and Derecha; "Marco" opens Izquierda, Arriba, Derecha and Batiente. A tap hides that part (on every wall face for the casing) and takes it off the cut list; another tap brings it back. The frame stays on with its sizes (`lib/studio/doorParts.ts`, `components/studio/design/FrameParts.tsx`). The long press on a board in the exploded 3D view works on these boards too.

### Desk and vanity: a top that keeps its height, pieces hung on the wall (Dec. 9, 2026)

The owner's request, with a photo of a wall-to-wall study nook: research 50 desks and 50 vanities in melamine and make Escritorio able to build them. The research was done in Google Images at the owner's request. The catalog, the counts and the remaining gaps are in `docs/research/desk-vanity-models.md`.

**Deployed to production, Dec. 9, 2026** (commit `ca4edc6`, frontend version `901160ab`).

- **The top keeps its height.** The top of the desk starter is tied to the block it sits on (`StudioSpan.onCellId`). Blocks added above stand on the top; a column added beside goes under it. The top follows the block when its height changes. Any board that crosses the top is cut in two, and both parts reach the cut list (`insertWorktop` in `lib/studio/geometry.ts`).
- **Desk-aware "+".** Beside a tied top, "+" adds a drawer pedestal 40 cm wide and as tall as the top. Above it, "+" adds an open block 40 cm high and 25 cm deep (`addColumn`, `addCell` in `lib/studio/document.ts`).
- **Altura.** The Tapa panel shows the height of the top with two arrows that move it block by block (`stepSpanLevel`). The front drawing shows the top at that height.
- **Next to a taller column it does not cover, the top stops at that column's side.** No control picks the covered columns yet; the rule is tested.
- **Hung on the wall.** A piece whose boards rest on nothing shows the support warning. The warning now offers "Va colgado en la pared" when the wall would hold those boards (`globals.wallMounted`, `lib/studio/checks.ts`). A hung piece shows "Colgado en la pared", with a tap to undo. The 3D floor stays at floor level, so a hung piece is drawn in the air.
- **Old pieces are untouched.** A top without `onCellId` stays on top of the piece, as before.

### Study nook from the owner's photo: four gaps closed (Dec. 9, 2026)

The owner's request: build the wall-to-wall study nook of the photo, fix what blocks it, keep the creation controls minimal. **Deployed to production, Dec. 9, 2026** (commit `ca4edc6`, frontend version `901160ab`).

The piece: a 180 cm desk zone (knee space, two drawers side by side under the top, open work zone, shallow shelf niche, upper cabinet with four doors) and a 45 cm tower (door cabinet below, open shelves above). It was built in the local editor from the "Escritorio" starter with the controls alone and saved as "Centro de estudio de la foto". `tests/desk.test.ts` rebuilds it with the same steps.

- **Drawers under the top, one step.** Inside → Drawers on the knee block of a desk adds a 12 cm drawer block right under the top and moves the top onto it (`addDrawerBand`, `isKneeBlock` in `lib/studio/document.ts`). The knee space stays below. The new block comes selected.
- **Drawers side by side.** A split block set to Drawers builds one drawer stack in every filled part (`addSubgridContent` in `lib/studio/geometry.ts`). Dividir · A lo ancho is the count. Inside offers Empty and Drawers on a split block.
- **One door per part.** A double door on a block split in three or more parts across is one leaf per part (`addSplitFront`). Two parts or fewer keep the two leaves. The Door buttons work on split blocks.
- **Which columns the top covers.** The Tapa panel shows one chip per column under "Cubre" (`span-top-column-N`, `toggleSpanColumn`). The covered columns stay one stretch. The column of the block the top sits on stays covered.
- **A new block comes selected.** "+" above a block or beside the piece selects what it added (`addColumn`, `addCellToColumn` in `store/studioStore.ts`).
- **Behavior change for saved pieces.** A saved split block with Drawers gains drawers in its parts. A saved block split in three or more across with a double door gets one leaf per part. No golden project carries either case.
- **Limits.** The LED strip and the slat back of the niche are not boards. The support check passes by contact: the tower holds the desk zone in the model, and the real piece is fixed to both walls.

### Kitchens: "Cocina" starter, repeated modules, uppers that meet at the corner (Dec. 9, 2026)

The owner's request, with a photo of a U kitchen in melamine: build kitchens. **Deployed to production, Dec. 9, 2026** (commit `bb39606`, frontend version `11374195`). Three models were uploaded to production the same day through `POST /api/studio`, with the owner's permission: "Cocina en U de la foto" (`studio-mxgxtjuu-2`), "Centro de estudio de la foto" (`studio-mxgye9bd-1`) and "Prueba ropero 130x200" (`studio-mxgscwhd-2`).

The U kitchen of the photo was built in the local editor with the controls alone and saved as "Cocina en U de la foto": nine modules on three sides, one countertop, one toe kick, upper cabinets on two walls, none under the window. `tests/kitchen.test.ts` rebuilds it with the same steps.

- **"Cocina" starter** (`kitchenStarter` in `lib/studio/starters.ts`, chip `starter-kitchen`). One 60 cm module: base cabinet 58 cm deep on a 10 cm toe kick, 38 mm countertop with its upper face at 90 cm and 2 cm of overhang, 60 cm of free wall, upper cabinet 70 cm tall and 35 cm deep. The piece is marked as hung on the wall. Every part is an ordinary block or span.
- **"+" repeats the module.** Beside a cabinet that stands on the floor up to the countertop, the new column is a copy of its neighbor with new ids (`addColumn` in `lib/studio/document.ts`). Beside a desk's legs it stays a drawer pedestal.
- **Corners.** "Hacer esquina aquí" between two columns turns the corner, as before. The plan strip now shows L for one corner and U for two, wherever they are (`planShape`). A side of a kitchen is several columns long.
- **Upper cabinets meet at the corner.** A side starts in front of the full depth of the side before it. Where that side ends in a shallower block, a shallow block at the start of the next side runs on into the free space (`cornerReach` in `lib/studio/geometry.ts`): 23 cm for 35 cm uppers over 58 cm bases. The cut list carries the wider cabinet.
- **No holes at the base corners.** The owner's report, with two close-ups: "dos huecos". The last module of a side stands behind the side that follows, and its front was built at full width or left open. Its front now covers only the part left in view (`frontInView`, `cornerCover` in `lib/studio/geometry.ts`): a door hinged on the side in view, drawers as wide as that part, or a fixed filler strip when less than 15 cm stay in view. "Ninguna" stays open. Above, the same rule uses the depth of the next side's upper cabinets.
- **Reference file changed.** `tests/golden/grid-corner-l.json`: the three drawers at the end of the first side go from 87.9 cm to 29.7 cm wide, the part in view beside the 60 cm second side. Two corner tests in `tests/cutlist.test.ts` compare the carcass alone and state the new drawer widths.
- **Behavior change for saved pieces.** A saved L or U piece gets narrower doors and drawers on the last module of each side that ends in a corner. A saved L or U piece whose side ends in a shallower block gets the corner reach on the next side. "+" beside a pedestal repeats that pedestal with what stands on it. A piece with one corner away from its last column reads as L in the plan strip.
- **Limits.** Glass doors, a steel or stone countertop, the hood, the sink and the hob are not boards. The countertop has no cutouts. A blind corner module is a plain open box. The handle channel between drawer fronts is not modeled. The front drawing and the Width tile show the corner upper at its column width, and a corner module with its whole door; the 3D view and the cut list carry the real sizes. Base sides start above the toe kick; an end panel down to the floor is not offered.

### Block panel: repeated options removed, undo added (Dec. 9, 2026)

The owner's report: options in "Inside" repeat what "Dividir" does, doubt about "Vaciar", and no Ctrl+Z. **Deployed to production, Dec. 9, 2026** (commit `594e715`, frontend version `fef7124f`).

- **Removed from Inside: "Divider".** It built the same divider boards as Dividir · A lo ancho. A block saved with it still shows it and still builds.
- **Removed from Inside: "Appliance".** It built no boards, exactly as "Empty". A block saved with it still shows it.
- **Split blocks keep one back.** A split block with every part filled keeps its single back (`hasEmptiedPart` in `lib/studio/geometry.ts`). One back per part appears only once a part is emptied. This changes the cut list of saved projects that have a fully filled split block.
- **"Vaciar" stays.** It is the one-tap hole of the approved grid design: the block's boards go, the space stays, neighbors keep theirs, and "Rellenar" brings the block back with its settings. Switching the five Caja boards off reaches almost the same boards in five taps.
- **Undo and redo.** `store/studioStore.ts` keeps up to 100 designs. Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z (or Ctrl+Y) work anywhere outside a text field; two arrows sit next to the Design/Cutlist tabs (`components/studio/HistoryButtons.tsx`). Changes under 350 ms apart are one step. The project name and the saved cut result are never undone. History is per session and per project.
- **Still overlapping.** "Shelves" and Dividir · A lo alto draw the same thing. Shelves are loose boards 2 cm short of the front; A lo alto builds fixed boards that make parts a tap can turn into a hole.
- **Follow-up, deployed Dec. 9, 2026** (commit `b2e999b`, frontend version `74e6ece0`). The button "Vaciar" is named "Hueco" ("Empty" in Inside is a box with nothing in it; "Hueco" is no box). A lo alto boards now span the full width of their part: up to the block's side at the edge, up to the divider's face between two parts. They were 1.5 cm short in a block split only a lo alto. Golden `grid-voids-subgrid` changed with it (37.8 → 38.5 cm).

### 3D view: measure tags and motion (Dec. 9, 2026)

The owner's report: the measure pop-ups of the exploded view were intrusive, and adding modules or changing mode felt cold. **Deployed to production, Dec. 9, 2026** (commit `67cdc0f`, frontend version `ffc8be0e`).

- **Measure tags.** One small tag per cut-list part, not one per board: badge, largo × ancho and quantity, exactly as its row in the Cutlist tab (`lib/studio/measureLabels.ts`). Tags keep one size on screen at any zoom. Tags of equal parts are spread over different boards. A ruler button under the view toolbar hides them; the choice is remembered on the device.
- **Motion.** Each board glides to its place and angle every frame (`components/studio/viewer/PanelMesh.tsx`): doors swing, drawers slide, and the piece pulls apart on a mode change. A new board drops in with a small pop. The first build rises from the floor up. The camera glides to reframe after an edit and stops when the user touches the view. The floor shadow follows the motion, then rests.
- **Limits.** A removed board disappears at once. Devices set to reduced motion get no animation.

### Melamine colors and the Cutlist tab (Dec. 9, 2026)

The owner's report: changing the melamine color was listed as working, yet the optimization ignored it, results were lost on reload, and "Otros muebles en este cálculo" was poor UI. **Deployed to production, Dec. 9, 2026** (commit `8ca0062`, frontend version `3b7f48e2`).

**Cause.** The old tab merged sheets by catalog family and size before optimizing. Every melamine shares one family ("TABLEROS / MELAMINA") and one size, so all colors collapsed into the first sheet. Color choices and results lived in component state only.

**What the user sees.**

- One big tile sets the melamine of the piece. The parts list is grouped as Cuerpo, Frentes, Cajones and Fondos; each group header carries its color. A part can take its own color from the dot at the end of its row. A part that follows shows a small dot; a part on its own color shows a full square.
- The design has the same control under the measures. The 2D drawing and the 3D view show the colors in the "Material" look, and choosing a color switches to that look.
- "Optimizar corte" cuts every color on its own sheets. The result shows sheets per color, every sheet drawn in its color, waste, cuts and price.
- The result is saved with the project and returns on reload. A change to parts, colors, sheet size, saw width or catalog price marks it out of date and the button reads "Volver a optimizar".
- Another project is added from one button under the parts. It appears as a closed section with a unit stepper. It keeps its own colors.
- Cut order, grain, saw width and the catalog refresh sit behind one settings button.
- On a phone the tab has two views, Piezas and Corte, with the optimize button fixed at the bottom.

**Decisions.**

- Stored on the document: `materials` (`main`, `groups`, `parts`, `names`), `cutSetup` (sheet size, cut order, grain, saw width, other projects) and `optimization` (result, fingerprint, labels). No API or database change.
- Resolution order: part, then group, then piece (`sheetIdForPart`, `lib/studio/materials.ts`). One function, `buildCutPlan` (`lib/studio/cutplan.ts`), feeds the parts list and the optimizer.
- A part is identified by role and size (`StudioPanel.key`), as banding overrides already are.
- The drawn color is read from the catalog name by a fixed word table (`melamineColor`). The catalog carries no color field.
- With no melamine chosen, the first melamine in stock is used and labeled "por defecto".

**Limits.**

- Two boards of the same role and size are one part and share one color.
- A part that changes size loses its own color and follows its group.
- The drawn color is an approximation from the name.
- The saw width defaults to 1.5 cm (`store/pricingStore.ts`). That value predates this work.

### Doors across columns (Dec. 9, 2026)

Test case from the owner: a 130 x 200 cm wardrobe from a photo. Three columns below (a tall door; two doors over three drawers) and a storage band on top with two doors whose split matches neither column joint. The builder reproduced everything except that band: a door and its uprights belonged to the columns, so the band came out with three doors and two uprights. The owner's correction: the band has one division, and it sits under the door split. **Deployed to production, Dec. 9, 2026** (commit `b75314d`, frontend version `d42f5abb`).

What the user sees:

- With a block selected, a round button appears on the joint with the block beside it. One tap joins the two blocks. A second tap cuts them apart at that joint.
- The joined blocks are one compartment. One tap selects all of them.
- Two tiles: "Puertas" (1 to 6) and "Primera puerta" (cm). The other doors share the rest of the width. "Puertas iguales" resets the split. "Una puerta por bloque" removes the set.
- The front view draws the compartment as it is built: long floor and top, the division under each door split, the leaves.
- The drawing keeps at least 36 % of the pane while a block is open; the controls scroll.

Decisions:

- Model: `globals.wideFronts` (`WideFront { id, cells, doors, first? }`).
- **The joined blocks are one compartment.** The uprights of the columns stop under its floor. Its floor and its top are one board each. It has one back. A division stands under every place two doors meet: two doors, one division.
- What is inside (shelves, rail) comes from the first block and is built once per compartment, as wide as that compartment.
- A joined set is valid when its blocks sit in neighboring columns of one side, on one level, with one height, and none holds drawers, is split, is a hole, has its own size, or shares a door upward. A set over one block is described under "Doors on one block". A set that stops being valid is ignored and each block is built on its own again.
- The last of several leaves hangs from the far side; the others hang from their left.

Limits:

- A division always follows a door split. Two doors over one open space with no division is not built.
- Only the first leaf has a free width. Three or more leaves with three different widths are not built.
- Push-open (no handles) and individual feet are still missing; the kick board stands in for the feet.

### Exploded view: one reference, no crossing boards (Dec. 9, 2026)

The owner's note, with a screenshot of the U kitchen exploded: the boards should leave toward a reference, with motion, and never run into each other "y se vuelva una sopa". **Deployed to production, Dec. 9, 2026** (commit `94c9901`, frontend version `5c333ed8`).

What the user sees:

- Every board moves straight away from one point: the middle of the piece, on the floor.
- The sides of an L or a U move away from each other. Modules separate. Inside a module the boards separate.
- The boards glide there. No board crosses another on the way or at the end.
- A drawer moves as one box. Nothing goes under the floor.

Decisions:

- `expandAssembly` in `lib/studio/geometry.ts` scales the middle of each board about the reference: 1.5 across and in depth, 1.4 in height. Board sizes stay.
- **Why no board crosses:** two boards that stand apart on one axis stand farther apart on that axis after the same scaling. The viewer glides every board at one rate, so each moment of the motion is the same scaling with a smaller ratio.
- The viewer explodes the piece as it stands in the room, after `planAssembly`. The old layout exploded the unfolded sides and moved each role by a fixed amount of the whole piece: side boards crossed neighboring modules and the doors of facing sides met in the middle of a U.

Limits:

- Gaps grow with the distance from the reference. A long piece ends 1.5 times as long.
- A drawer stays closed as a box. Its five boards are not separated.
- A door in front of a shallow block moves forward a few centimeters only.

### Doors on one block (Dec. 9, 2026)

The owner's note: "Puertas a lo ancho" is useful and belonged to joined blocks only; every block should have it. **Deployed to production, Dec. 9, 2026** (commit `71bfd0c`, frontend version `d40da2dd`).

What the user sees:

- Any block that takes a door shows one tile, "Puertas a lo ancho", at 1. One tap on "+" gives the block two doors.
- From two doors on, the block shows the tiles of a joined set: "Puertas" (1 to 6), "Primera puerta" (cm), "Puertas iguales", and "Una puerta".
- Back at one door the block returns to its own door and its Door buttons.
- The joint button still joins the block with its neighbor. The joined set keeps the number of doors.

Decisions:

- Model: the same `globals.wideFronts`. A `WideFront` with one block in `cells` is a set of its own (`setBlockDoors`, `canSplitDoors` in `lib/studio/document.ts`). No migration: saved projects hold no such set.
- The block keeps its own box. `addLeafSet` in `lib/studio/geometry.ts` adds a division under each door joint, builds the inside once per bay, and hangs the leaves. Board keys stay under the block (`<column>/<block>/...`), so colors and banding follow it.
- **A block with its own depth or width takes a set alone.** Kitchen upper cabinets are the case. The leaves and divisions sit in the shallow box.
- "Primera puerta" reads the piece as built (`blockLeafWidths`), so an upper that runs into a corner shows its real opening.

Limits:

- Drawer blocks, split blocks ("Dividir"), holes, and blocks that share a door upward take no set. A split block keeps its one leaf per part.
- A block with its own size joins no neighbor. It takes doors alone.
- At a corner, a block that stands partly behind the next side keeps the front that fits the part in view; its set is ignored there.
- The front drawing spreads the leaves over the column width. A block narrower than its column is drawn wider than built.

### Cut sheet report (Dec. 9, 2026)

The owner asked for a downloadable, very detailed cut sheet with the Panelex Center logo. **Deployed to production, Dec. 9, 2026** (commit `71bfd0c`, frontend version `d40da2dd`).

What the user sees:

- One button beside "Optimizar corte" in the Cutlist tab (`cut-report`). It opens the report in a new tab.
- The report has two buttons: "Guardar como PDF o imprimir" (the browser's print dialog) and "Descargar archivo" (the report as one `.html` file).
- Head: logo, "Hoja de corte", project, date, project code. Warnings: no optimization, out-of-date optimization, parts that did not fit.
- Summary tiles: sheets, parts, part types, part area, use, waste, cuts, cut length, banding meters, total price.
- Setup: sheet size, cut order, grain, saw thickness, banding type, date of the optimization, projects cut along.
- "Planchas a usar": sheets per melamine with parts and use.
- "Lista de piezas": every part with code, length, width, thickness, quantity, banded edges (glyph and text), banding meters, area, and a box to tick. Grouped by melamine, with totals.
- One page per sheet: a numbered drawing with banded edges and offcut hatching, a table of its parts with position and rotation, a second drawing with the cuts numbered, and the cut list with position and length.
- Four signature lines and a footer. Printed pages carry the project name and "Página n de m".

Decisions:

- `lib/studio/cutReport.ts` builds one self-contained HTML document from the cut plan and the saved optimization with string templates. The same input gives the same document. No library was added and no LLM is involved.
- PDF comes from the browser's print dialog. A PDF library was not added.
- Text from the project is escaped in the markup and in the page footer.
- The logo is loaded from the company website (`REPORT_BRAND.logoUrl`). The repository holds no copy. Without a connection the report prints the company name alone.
- Use and waste in the report count the parts placed on the sheets.

Limits:

- The report needs an optimization for the sheet pages. Without one it lists the parts and says so.
- The Cutlist tab shows waste from the optimizer's figure, which counts parts that did not fit as used. With parts left out, the tab and the report differ.
- A cut step names the part it frees and the position of the cut. It does not name the strip it is cut from.

### Phase 4 as built: differences from Sections 7 and 8

- The notice and its "Convertir a bloques" button are removed. A project saved in an old mode is rebuilt from blocks when it opens. Section 7 planned to drop the guard with no replacement.
- The rebuild carries the main sizes only, as listed under Phase 3. The stored project changes only when the user saves.
- The project list draws such a project as its rebuilt blocks.
- The seven golden files of the legacy generators are deleted with the generators. 33 tests remain.
- `migrate.ts` types only the legacy fields it reads.

### Phase 3 as built: differences from Sections 4 and 7

- A legacy desk, door, or column project opens on a notice with one button, "Convertir a bloques". Section 7 planned a read-only view.
- The conversion carries the main sizes. It drops the desk apron, modesty panel, square legs, and leg inset; the door style, rails, and gaps; the column shelves, drawers, and partial sides.
- The stored legacy project changes only when the user saves after converting.
- The project list still draws an unconverted legacy project from its old config.
- Starters appear only on an empty canvas. They are three: desk, door, column. A cabinet starts from the "+" button.
- `lib/studio/furnitureGeometry.ts` stays until Phase 4. Its types are read by `migrate.ts` and its generators by the legacy golden tests.
- The 2D drawing hides a side only when every block of that column has it switched off.
- The production count of legacy projects was re-run on the day of the deploy: zero of 16.

### Phase 2 as built: differences from Sections 5 and 6

- `FrontSpec` carries `thickness` only. Shaker style, rails, and custom gaps are not built.
- A span's `overhang` is one number in millimeters, applied to the front and both sides.
- `fromColumnId` and `toColumnId` are optional. The editor creates one span per kind over the whole piece.
- A top span emits the board role `top`. It reaches the cut list as `fixed-panel`, laid flat, with no machining.
- A plinth emits one kick board, set back 5 cm. It emits no rear support. **Assumption:** the workshop adds supports.
- `hiddenBackPanels` keeps its own mechanism. It was not folded into `cellFaces()`, which keeps every saved cut list byte-identical.
- Where a face is off, the block reaches its full place. A "Sin caja" block is `column.width` plus one board thickness wide.
- The 2D facade does not yet draw a switched-off face.

## 9a. What you can build

"Today" means the current release. Counts are distinct furniture families.

| # | Piece | Needs | Available |
|---|---|---|---|
| 1 | Closet, wardrobe | Columns, shelves, rail, doors | Today |
| 2 | Chest of drawers, nightstand | Drawer blocks | Today |
| 3 | Bookcase, open shelving | Shelf blocks | Today |
| 4 | Kitchen base and wall run (front view) | Columns, doors, drawers | Today |
| 5 | Stepped or L, U, T, O silhouettes (front view) | Voids (`active: false`) | Today |
| 6 | Asymmetric niches, half shelves | Subgrid | Today |
| 7 | Stepped storage: deep base with a shallow hutch | Own depth per block | Phase 1 |
| 8 | Staircase shelving, pyramid display | Own width and depth per block | Phase 1 |
| 9 | TV unit with floating side boxes | Own size, voids | Phase 1 |
| 10 | Vanity or sideboard with one protruding module | Own depth | Phase 1 |
| 11 | Any piece with one board taken out (open back, missing shelf, pass-through) | "Quitar pieza" | Phase 1 |
| 12 | Desk, table, bench | Faces off, top span | Phase 2 |
| 13 | Desk with a drawer pedestal | Top span over two columns | Phase 2 |
| 14 | Door with casing | "Sin caja", front, trim span | Phase 2 |
| 15 | Column or pillar cladding | Fixed panel, faces | Phase 2 |
| 16 | Counter or bar with overhanging top | Top span with overhang | Phase 2 |
| 17 | Headboard, wall panel, room divider | Fixed panels, "Sin caja" | Phase 2 |
| 18 | Bed base with drawers | Top span, drawer blocks, plinth | Phase 2 |
| 19 | Kitchen island with plinth and worktop | Plinth and top spans | Phase 2 |
| 20 | Corner (L-shaped plan) runs | `turn` flag | Phase 5 |

Six families exist today. Phase 1 adds five and Phase 2 adds eight. **Inference:** the count is a planning estimate from the primitives, and it was not validated with built examples.

Outside every phase: curved boards, angled cuts, and non-rectangular boards. The cut list and the sheet optimizer assume rectangles.

## 10. Risks

| Risk | Mitigation |
|---|---|
| A geometry change alters the cut list of existing cabinets. | Phase 0 snapshots gate every later phase. |
| Doubled boards between independent blocks raise the board count. | Show the count change in the inspector when a block becomes independent. "Restablecer" undoes it. |
| A desk, door, or column project is saved before Phase 3 ships. | The read-only guard keeps it intact. The count is re-run on ship day. |
| A removed board leaves the piece structurally unsound. | The app does not judge structure today. The "Piezas quitadas" list keeps every removal visible and reversible. |
| The inspector grows and slows the common case. | Shortcuts first, faces second. Starters cover desk, door, and column in one tap. |
| Shared-edge toggles confuse users. | The tap acts on the edge and writes both blocks. |
| Mixed thicknesses in one piece reach the sheet optimizer. | Verify how the optimizer groups by thickness before Phase 1. This was not checked. |
| Users expect plan-view L and U runs from "L or U shapes." | State the scope in the release note. Phase 5 covers it. |

## 11. Rejected alternatives

1. **Free 3D part editor** (place, stretch, and rotate each board, as in Moblo [1, Sec. 3]). Rejected. It replaces `columns[].cells[]`, needs many gestures per board, and gives up the rule-based cut list. **Inference** on gesture cost.
2. **General docking graph or plugin artifacts** (components with connection points, as in Roomle Rubens [1, Sec. 2], or a plugin per furniture type). Rejected for now. It can express corners and multi-sided pieces, yet it requires a new document format, a new geometry engine, and a full migration. A plugin per furniture type also recreates the mode split under another name.

## 12. Assumptions and inferences

- **Assumption:** one project holds one piece. The cut-list screen already combines several projects (`CombinedProjectsPicker.tsx`).
- **Assumption:** the workshop accepts a kick board and a top board in place of the legacy solid plinth and cap.
- **Assumption:** Spanish labels above are placeholders for the product owner to confirm.
- **Inference:** tap counts and phase durations are estimates and were not measured.
- **Inference:** the user's reference app was not available. The plan matches its described layout: lettered 2D columns on the left, generated 3D on the right, facade thumbnails in the project grid.
- No LLM feature is proposed. Presets, migration, validation, and golden-file tests are plain functions and scripts.

**Tooling note:** the golden-file tests run as `npm test` with zero LLM tokens. A Claude Code `PostToolUse` hook can run them after each edit to `lib/studio/`, and the same command fits a CI job.

## References

[1] "Unified Builder Research," project document, `docs/research/unified-builder-research.md`, Dec. 2026.

[2] "CutList Pro: Decisiones de arquitectura (Grid & Subgrid)," project document, `CLAUDE.md`.

[3] "Studio authoring model," source file, `lib/studio/document.ts`.

[4] "Studio assembly builder," source file, `lib/studio/geometry.ts`.

[5] "Studio cut-list engine," source file, `lib/studio/despiece.ts`.

[6] "D1 CRUD for Studio documents," source file, `workers/studio-repo.ts`.

[7] "Studio store," source file, `store/studioStore.ts`.
