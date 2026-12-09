# Unified Builder Plan

**Purpose:** Recommend one way to replace the Cabinet, Desk, Door, and Column modes with a single block-based builder that keeps the 2D grid, the generated 3D view, and the automatic cut list.

**EX:** Extend the existing grid into the only builder. Four primitives cover every piece: Block, Fill, Front, and Span. All new fields are optional, so every saved document keeps loading. Desk, door, and column become starter presets that insert ordinary blocks.

Companion documents: `docs/research/unified-builder-research.md` [1] and `docs/research/unified-builder-plan.svg`.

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
| **Block** ("Bloque") | A brick with removable walls | `StudioCell` in `columns[].cells[]`, plus optional `faces` and the existing `active` | `faces` is new |
| **Fill** ("Interior") | What sits inside the brick | `interior`, counts, `subgrid` | Exists |
| **Front** ("Frente") | A tile clipped to the front | `front`, plus the new value `"panel"` and optional `frontSpec` | Mostly exists |
| **Span** ("Tablero corrido") | A plate laid across several bricks | `doc.spans[]` with kind `top`, `plinth`, or `trim` | New |

The grid itself (columns left to right, cells bottom to top) stays as is. `manualPanels` stays as the escape hatch for a board the grid cannot express.

## 3. Interaction model

The order of taps on a phone. The desktop layout shows the same controls beside the canvas.

1. **Create and name the project.** Unchanged.
2. **Pick a starter or start blank.** An empty canvas shows one row: "Mueble", "Closet", "Escritorio", "Puerta", "Columna", "En blanco". One tap inserts ordinary blocks. No mode is stored.
3. **Grow the grid.** Tap "+" at the left or right to add a column. Tap "+" above a column to add a block. Unchanged.
4. **Tap a block.** The inspector opens with rows in a fixed order:
   1. **Caja:** three shortcuts ("Completa", "Sin caja", "Hueco") and five face toggles.
   2. **Interior:** the existing choices, plus "Dividir" for the subgrid.
   3. **Frente:** the existing choices, plus "Fijo".
   4. **Medidas:** width and height steppers.
5. **Tap an edge.** An edge between two blocks toggles the shared board. The top edge of the piece offers "Tablero superior". The bottom edge offers "Zocalo". The outline of a front offers "Marco".
6. **Look at the 3D view.** It regenerates after every tap. Phones keep the "Ver en 3D" switch.
7. **Open the cut list.** Unchanged. It always derives from the same document.

Tap counts from a blank canvas (**Inference**, counted from this flow): a plain desk takes 6 taps, a loose door takes 4. A starter takes 1.

Rules that keep it simple:

- Every control is a tap or a stepper. Nothing is dragged in 3D.
- "+" and edge handles appear only where the result is valid.
- Each hit area on a phone measures at least 1 cm [1, Sec. 3].
- "Sin caja" keeps the fill and the front. "Hueco" removes everything.

## 4. Desk, door, and column as compositions

Widths below are outer sizes. `geometry.ts` places side boards on column boundaries, so the migration subtracts one board thickness when it writes `column.width` [4].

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
  legacy?: {            // written once by the migration, removed in Phase 4
    furnitureMode: StudioFurnitureMode;
    deskConfig?: DeskConfig; doorConfig?: DoorConfig; columnConfig?: ColumnConfig;
    columns?: StudioColumn[];
    residual?: string[];
  };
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

Changes in `lib/studio/despiece.ts` [5]: one new role, `fixed-panel`, with badge "P", flat in the x-y plane, and no machining operations. Trim boards and fixed fronts use it. This gives those boards the correct width, height, and thickness, which the legacy modes get wrong today [1, Sec. 4].

The UI writes both faces when the user taps a shared edge. The stored rule stays an OR, which matches the approved `active` rule [2].

## 7. Migration of saved documents

Facts that shape the migration:

- Documents are JSON in one D1 column. No SQL schema change is needed [6].
- Every saved document carries `furnitureMode` and all three configs [7]. Only `furnitureMode` says which design is live.
- A desk, door, or column document can also hold cabinet columns that the user no longer sees [7].

Design:

1. Add `lib/studio/migrate.ts` with a pure function `migrateStudioDocument(doc)`. It is idempotent and keyed on `schemaVersion`.
2. Call it in `load` in `store/studioStore.ts` and in the preview builder. Saving writes version 2. No bulk rewrite is required.
3. For `furnitureMode` of `cabinet` or missing: set `schemaVersion: 2` and drop the three configs. Nothing else changes.
4. For `desk`, `door`, or `column`: build columns and spans from the live config (Section 4). Store the old mode, the configs, and any hidden cabinet columns in `doc.legacy`.
5. Anything the grid cannot express becomes rows in `manualPanels`, and its name is listed in `legacy.residual`. Known cases: square desk legs, and column shelves or drawers on the left, right, or back face.
6. When `legacy.columns` is not empty, show a one-time action: "Guardar el mueble anterior como proyecto nuevo".

Parity check, with no LLM involved:

- A script feeds each legacy config through the old generator and through `buildAssembly(migrate(doc))`, then compares the two cut lists row by row.
- The four defective legacy rows [1, Sec. 4] are expected differences. Each one needs a yes or no from the workshop before Phase 2 ships.
- A one-line D1 query counts documents per mode before any code is written:

```sql
SELECT json_extract(document, '$.furnitureMode') AS mode, COUNT(*) FROM studio_documents GROUP BY mode;
```

## 8. What gets deleted

| Item | Path | Phase |
|---|---|---|
| Mode selector and its two mounts | `components/studio/FurnitureModeSelector.tsx`, `components/studio/StudioTopNav.tsx` | 3 |
| Three mode panes (about 780 lines) | `components/studio/design/DeskPane.tsx`, `DoorPane.tsx`, `ColumnPane.tsx` | 3 |
| Mode branches | `components/studio/design/DesignPane.tsx`, `components/studio/cutlist/CutlistPane.tsx`, `lib/studio/preview.ts` | 3 |
| Mode state and setters | `furnitureMode`, `deskConfig`, `doorConfig`, `columnConfig` in `store/studioStore.ts` | 3 |
| `overrideBoxes` prop | `components/studio/viewer/Viewer3D.tsx`, `Scene.tsx` | 3 |
| Legacy generators | `deskToBoxes`, `doorToBoxes`, `columnToBoxes` in `lib/studio/furnitureGeometry.ts` | 4 |
| Legacy fields and snapshot | `furnitureMode`, three configs, and `legacy` on `StudioDocument` | 4 |

The config types move into `migrate.ts` as read-only legacy types.

## 9. Phased roadmap

Durations are my estimates for one developer and are **assumptions**.

| Phase | Scope | Exit test |
|---|---|---|
| **0. Safety net** (2-3 days) | Add a test runner. Snapshot the cut list of sample cabinet documents. Run the D1 mode count. Get the workshop decision on the four defective legacy rows. | Snapshots pass on the current code. |
| **1. Model and geometry** (about 1 week) | `faces`, `front: "panel"`, `frontSpec`, `spans`, `cellFaces()`, the new geometry rules, the `fixed-panel` role. No UI change. | Every snapshot from Phase 0 is byte-identical. |
| **2. Migration** (3-4 days) | `migrate.ts`, `schemaVersion`, `legacy` snapshot, parity script, preview builder on the unified model. | Parity script reports only the approved differences. |
| **3. One builder UI** (about 1 week) | "Caja" row, edge taps, span sheets, starter presets, 1 cm hit areas. Remove the selector and the three panes. | A desk, a door, and a column cladding can each be built on a phone from blank and from a starter. |
| **4. Cleanup** (2 days) | Delete the legacy generators and fields. Optional scripted backfill of old rows. Remove `legacy` after one release. | `grep furnitureMode` returns only `migrate.ts`. |
| **5. Later, optional** | Plan-view corners through a `turn` flag on a column, shown as an unfolded facade. Fit-to-total-width. Tap a 3D board to select its block. Unsupported-board warning. | Scoped separately. |

Phases 1 and 2 ship without any visible change. Phase 3 is the only user-facing switch.

## 10. Risks

| Risk | Mitigation |
|---|---|
| A geometry change alters the cut list of existing cabinets. | Phase 0 snapshots gate every later phase. |
| Fixing the defective legacy rows changes saved totals and prices. | Decide per row in Phase 0. Show a one-time notice on affected projects. |
| Some legacy designs do not fit the grid. | Residual boards go to `manualPanels`, so the cut list keeps them. The 3D view does not draw manual panels today. The D1 count shows how many projects are affected. |
| The inspector grows and slows the common case. | Shortcuts first, faces second. Starters cover desk, door, and column in one tap. |
| Shared-edge toggles confuse users. | The tap acts on the edge and writes both blocks. |
| Mixed thicknesses in one piece reach the sheet optimizer. | Verify how the optimizer groups by thickness before Phase 1. This was not checked. |
| Other uncommitted work in this worktree touches the same files (`DesignPane.tsx`, `CutlistPane.tsx`, `preview.ts`, the projects view). | Start Phase 1 after that work lands. Phase 1 touches only `lib/studio/`. |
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
- No LLM feature is proposed. Presets, migration, validation, and parity checks are plain functions and scripts.

**Tooling note:** the parity script and the snapshot tests run as `npm` scripts with zero LLM tokens. A Claude Code `PostToolUse` hook can run them after each edit to `lib/studio/`, and the same command fits a CI job.

## References

[1] "Unified Builder Research," project document, `docs/research/unified-builder-research.md`, Dec. 2026.

[2] "CutList Pro: Decisiones de arquitectura (Grid & Subgrid)," project document, `CLAUDE.md`.

[3] "Studio authoring model," source file, `lib/studio/document.ts`.

[4] "Studio assembly builder," source file, `lib/studio/geometry.ts`.

[5] "Studio cut-list engine," source file, `lib/studio/despiece.ts`.

[6] "D1 CRUD for Studio documents," source file, `workers/studio-repo.ts`.

[7] "Studio store," source file, `store/studioStore.ts`.
