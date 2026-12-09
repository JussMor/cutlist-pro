# Unified Builder Research

**Purpose:** Record what LEGO-style builders and existing furniture configurators do, and which of their mechanics fit a single panel-furniture builder for this studio.

**EX:** The closest verified product to the target editor builds shelving from columns, per-column compartments, and fronts clicked onto compartments [10]. LEGO-style tools rely on three mechanics that transfer to panels: a fixed grid of increments, placement only at valid connection points, and a deterministic validity check [1]-[3], [16]. The four furniture modes in this codebase already share one output format, and the three non-cabinet modes emit mis-oriented cut-list rows today (Section 4).

Companion documents: `docs/research/unified-builder-plan.md` (recommendation) and `docs/research/unified-builder-plan.svg` (one-page picture).

## 1. Method and limits

- Sources were read with web search and page fetches on 2026-12-09. No product was installed or operated.
- Each external claim carries a citation. A claim tagged **Inference** is my reading and is not stated by a source.
- Codebase claims cite file paths in this repository. One codebase claim was verified by execution (Section 4).
- Section 5 lists everything that could not be verified.

## 2. How LEGO-style and shape-building interfaces work

| Mechanic | What the source says | Transfer to panel furniture (**Inference**) |
|---|---|---|
| Stud grid with fixed increments | The LDraw standard measures every part in LDraw units: a brick is 20 units wide and 24 high, a plate is 8 high, and one unit is about 0.4 mm [3]. | Sizes move in fixed steps (for example 1 cm) through steppers. Free dragging to arbitrary sizes is unnecessary. |
| Snap to connection points | In BrickLink Studio, with Snap on, "selected parts will try to connect to the other parts, as with real bricks," and parts align to a grid on the ground [1]. Mecabricks has the same Snap function and a grid-size setting, runs in the browser, and works on touch screens [4]. | New blocks appear only at valid positions. The existing "+" affordances already do this. |
| Collision blocking | Studio's Collision feature prevents placing parts so that they overlap and draws colliding parts in wireframe [2]. | The grid makes overlap impossible by construction. Only size limits need checks. |
| Connectivity check | Studio can check whether a design is totally connected and colors each connected group [5]. | A deterministic rule can flag a board that nothing supports. |
| Insert and connect in one step | In Vention MachineBuilder a part follows the cursor as a transparent preview, and insertion and connection happen in a single step, in most cases with one click [17]. | One tap adds a block that is already joined to its neighbors. |
| Docking previews | Roomle Rubens pairs a parent and a child docking point. The user picks a child, previews appear at every valid location, and clicking a preview creates the connection. Docking ranges are arrays of points at fixed steps [16]. | Confirms "show only valid places, tap one." A general docking graph is more than a front-view grid needs (see plan, rejected alternative 2). |
| Grid building with algorithmic detail | In Townscaper the player only adds or removes blocks and picks colors. An algorithm then selects fitting tiles. The designer wants the user "in control of the large shapes" while the algorithm handles the small ones [6]. | The user toggles blocks and faces. Fixed rules decide which boards exist. The approved `active` rules in `CLAUDE.md` already work this way. |
| Box subdivision (split) | The CGA `split` operation cuts a shape along an axis into parts with absolute, relative (`'`), or floating (`~`) sizes, and can repeat a pattern (`*`) [7]. CGA shape was introduced as a shape grammar for buildings [8]. | Columns, cells, and `subgrid` are splits along x, y, and inside a cell. Floating sizes suggest a later "fit to total width" feature. |
| Volume, then divisions | In PolyBoard the user selects an inner volume and adds shelves or uprights to it. A position is proportional or a fixed distance from a panel [9]. | Same as "select a cell, then choose its interior." |
| Free part placement | Moblo assembles furniture from ready-made parts with "movement/deformation/rotation" on a touchscreen or mouse [15]. | Most flexible and slowest. **Inference:** every board costs several gestures, which conflicts with "few taps." |

## 3. Apps that build furniture from a 2D model or modular blocks

| App | Composing | Resizing | Voids and shapes | Doors and drawers | Mobile | Verified |
|---|---|---|---|---|---|---|
| Pickawood shelving configurator [10] | Slider sets the column count. Compartments are added per column. | Exterior to the centimeter. Each column and compartment is resized in the 3D view. | "Stair" shelves set each column height separately. Optional 7-15 cm base. | Click a compartment to add a door or drawer. Hold and select several vertical compartments to span one door. | Not stated | Page text fetched. Tool not operated. |
| PolyBoard [9], [11] | New cabinet as box, L shaped, corner, or free shape. Divisions added to a selected volume. | Parametric. Positions proportional or fixed. | Free divisions at any angle. Sloping tops and sides. | Doors are single, double, or sliding. Drawers set by quantity. | Not stated | Tutorial pages fetched. |
| IKEA PAX [12] | Five ordered steps: frames, then doors, then interior organizers, then lighting, then the planner. | Fixed catalog: three widths, two depths, two heights. | None stated | Hinged or sliding doors. | Not stated | How-to page fetched. Planner not operated. |
| IKEA KALLAX planner [13] | Start from a ready-made combination or from scratch in a 3D planner. | Not stated | Not stated | Not stated | Not stated | Landing page fetched. |
| Tylko [14] | Online configurator where users choose sizes, shapes, materials, finishes, and features. | Parametric models feed production files. | Not stated | Doors, drawers, and internal features are options. | AR app places the design through a phone camera. | Sponsored article fetched. Vendor pages refused (Section 5). |
| Moblo [15] | Ready-made basic shapes, legs, and handles placed in 3D. | Deform each part. | Any shape, part by part. | Built from parts. | iPhone, iPad, Vision. Touch or mouse. | Store listing fetched. |
| SketchList 3D [18] | 3D assemblies for cabinets and furniture from virtual boards with grain, thickness, and edging. | Dimensions adjust across the project. | Not stated | Not stated on the fetched page | Not stated | Vendor home page fetched. |
| Roomle Rubens [16] | Components dock at predefined points in a parent-child tree. | Per-component parameters. | Not stated | Not stated | Not stated | Documentation fetched. |
| Vention MachineBuilder [17] | Library parts auto-connect on insert. | Not stated | Not applicable | Not applicable (machine frames) | Not stated | Documentation fetched. |

Findings from the table:

1. Pickawood documents the same model as this studio: columns, cells per column, fronts tapped onto cells, and a door spanning stacked cells [10]. This matches `columns[].cells[]` and `globals.spanningFronts` in `lib/studio/document.ts`.
2. Catalog systems order the work as frame, then front, then interior [12]. **Inference:** a fixed order in the inspector keeps the flow learnable.
3. Parts list and cut list are the paid or headline feature in two tools [15], [18]. **Inference:** the automatic cut list is the asset to protect during unification.
4. None of the fetched pages documents a phone-first cabinet builder with a cut list. **Inference:** this is a gap in the sources read, and it is a possible differentiator. It is unproven as a market fact.
5. A touch target should measure at least 1 cm × 1 cm [19]. **Inference:** edge and face toggles on the 2D canvas need enlarged hit areas on phones.

## 4. Findings in this codebase

- All four modes already produce the same `Box3D[]` list, and `computeDespieceFromBoxes` turns any such list into the cut list (`lib/studio/despiece.ts`, `lib/studio/furnitureGeometry.ts`, `components/studio/cutlist/CutlistPane.tsx`).
- The cabinet grid already has voids (`active`), subdivision (`subgrid`), a frameless column (`noCarcass`), hidden backs (`hiddenBackPanels`), boards spanning columns (`mergedDecks`, `openJoints`), and doors spanning cells (`spanningFronts`) (`lib/studio/document.ts`, `lib/studio/geometry.ts`).
- `globals.overhang` is stored and has no reader in `lib/`, `components/`, or `store/` (text search).
- The store writes `furnitureMode` and all three configs into every saved document (`toRecord` in `store/studioStore.ts`). The mode value is the only signal of which design is live.
- The repository has no test runner (`package.json` scripts).
- **Verified by execution** on scratch copies of `furnitureGeometry.ts` and `despiece.ts` (application files untouched): the non-cabinet modes emit mis-oriented cut-list rows.

| Legacy piece | Cut-list row produced today | Expected board |
|---|---|---|
| Desk apron | 1.8 × 7 cm, thickness 136.4 cm | 136.4 × 7 cm, thickness 1.8 cm |
| Door casing leg ("tapa marco") | 1.2 × 203.7 cm, thickness 7 cm | 7 × 203.7 cm, thickness 1.2 cm |
| Column front and back cladding | 1.8 × 232 cm, thickness 30 cm | 30 × 232 cm, thickness 1.8 cm |
| Column plinth and cap | 33.6 × 33.6 cm slab, thickness 10 cm and 8 cm | Not a single melamine board |

**Inference:** the cause is that `rawFromBox` assumes a `side` box is thin along x and a `deck` box is thin along y, and the legacy generators reuse those roles for boards with another orientation. One geometry builder with one orientation rule removes this class of error.

## 5. Not verified

- Tylko vendor pages returned HTTP 403. Search-engine excerpts of the Tylko FAQ mention a row adjuster, a column adjuster, and fixed door and drawer positions. Those details are unverified and are excluded from the table.
- The original CGA shape paper PDF could not be fetched (HTTP 404 on one mirror, size limit on another). Reference [8] rests on a search-engine excerpt of the paper. The split semantics are cited from the vendor documentation [7] instead.
- USM Haller, LEGO Digital Designer, form.bar, Regalraum, Cubit, and the EKET planner were not fetched and are not described.
- The Google Play listing for Moblo returned only its title. The App Store listing was used [15].
- Shape grammars as defined by Stiny and Gips were not read in the original. No claim here depends on them.
- The reference app attached by the user was not available to this research and was not identified.

## 6. User feedback (Dec. 9, 2026)

The product owner relayed feedback from a first-hand user (their sister) and restated the product priority [20].

**Priority:** creative freedom. The builder must let people imagine and build as much "mobiliario creativo" as possible, without losing the easy management of the grid.

| # | Request (original wording) | What it asks for | Today |
|---|---|---|---|
| F1 | "Medidas personalizadas por módulo: permitir diseñar cada bloque de forma independiente, asignando medidas personalizadas de ancho, alto y profundidad." | Each block carries its own width, height, and depth. | Height is per block. Width is per column. Depth is one global value (`globals.depth`). |
| F2 | "Eliminar piezas adicionales: incorporar la opción de eliminar individualmente las piezas agregadas, sin afectar el resto del diseño." | Remove one added piece and leave everything else in place. | A "Pieza extra" row can be deleted in the cut list. Deleting a block removes it from its column, and the blocks above drop down. A single generated board (one shelf, one side) cannot be removed. |

**Inference:** F2 covers three cases, and the request does not say which one she hit: (a) a "Pieza extra", (b) a block, (c) one generated board. The plan handles all three.

**Inference:** F1 matches the LEGO finding in Section 2. A brick is a self-contained unit with its own size, and bricks of different sizes stack on one grid.

## 7. Production data check (Dec. 9, 2026)

A read-only count on the production database returned 16 saved projects [21]:

| `furnitureMode` | Projects | With grid columns | With "Pieza extra" rows |
|---|---|---|---|
| not set | 8 | 8 | 2 |
| `cabinet` | 8 | 8 | 6 |
| `desk`, `door`, `column` | 0 | 0 | 0 |

- No saved project uses the Desk, Door, or Column mode. Removing those modes loses no saved design.
- Half of the projects (8 of 16) contain "Pieza extra" rows. **Inference:** people already reach past the grid for boards it cannot express, which supports the creative-freedom priority.

## References

[1] BrickLink, "Snap," *Studio Help Center*. [Online]. Available: https://studiohelp.bricklink.com/hc/en-us/articles/5412087360919

[2] BrickLink, "Collision," *Studio Help Center*. [Online]. Available: https://studiohelp.bricklink.com/hc/en-us/articles/5412820155927

[3] LDraw.org Standards Board, "LDraw File Format Specification," rev. 1.0.2, LDraw.org, Apr. 29, 2012. [Online]. Available: https://library.ldraw.org/documentation/ldraw-file-format/ldraw-file-format-specification

[4] BrickJonas, "Let's build in Mecabricks!," *Brickset*, Jul. 5, 2020. [Online]. Available: https://brickset.com/article/52336/let-s-build-in-mecabricks

[5] BrickLink, "Connectivity check," *Studio Help Center*. [Online]. Available: https://studiohelp.bricklink.com/hc/en-us/articles/6501624386071

[6] T. Thompson, "How Townscaper Works: A Story Four Games in the Making," *Game Developer*, Apr. 6, 2022. [Online]. Available: https://www.gamedeveloper.com/game-platforms/how-townscaper-works-a-story-four-games-in-the-making

[7] Esri, "split operation," *ArcGIS CityEngine CGA Reference*. [Online]. Available: https://doc.arcgis.com/en/cityengine/latest/cga/cga-split.htm

[8] P. Müller, P. Wonka, S. Haegler, A. Ulmer, and L. Van Gool, "Procedural modeling of buildings," in *Proc. ACM SIGGRAPH*, 2006. [Online]. Available: https://course.khoury.northeastern.edu/cs5150f14/readings/muller_buildings.pdf (search excerpt only; direct fetch failed)

[9] Wood Designer Ltd., "PolyBoard basic design tutorial," *Wood Designer Help Centre*. [Online]. Available: https://wooddesigner.org/help-centre/polyboard-basic-design/

[10] Pickawood GmbH, "Design your own bookcase: Bespoke shelving configurator," *Pickawood*. [Online]. Available: https://www.pickawood.com/en/configurator/conf2

[11] Wood Designer Ltd., "PolyBoard design features tutorial," *Wood Designer Help Centre*. [Online]. Available: https://wooddesigner.org/help-centre/polyboard-additional-design-features/

[12] IKEA, "Five steps to your perfect PAX wardrobe," *IKEA US*. [Online]. Available: https://www.ikea.com/us/en/rooms/bedroom/how-to/how-to-design-your-perfect-pax-wardrobe-pub8b76dda0

[13] IKEA, "KALLAX planning," *IKEA Australia*. [Online]. Available: https://www.ikea.com/au/en/planners/kallax-planner/

[14] C. Prieto, "Exploring Cutting-Edge Technologies in Bespoke Furniture Design," *ArchDaily* (sponsored content), Nov. 15, 2023. [Online]. Available: https://www.archdaily.com/1009285/exploring-cutting-edge-technologies-in-bespoke-furniture-design

[15] F. Raymond, "Moblo - 3D Furniture Modeling," *Apple App Store*. [Online]. Available: https://apps.apple.com/us/app/id1549380017

[16] Roomle GmbH, "Basic Docking Topics," *Roomle Rubens Documentation*. [Online]. Available: https://docs.roomle.com/rubens/content-creation/scripting-course-and-resources/200_80_dockingbasics

[17] Vention, "Inserting and Connecting Parts," *Vention Documentation*, Mar. 19, 2025. [Online]. Available: https://docs.vention.com/docs/inserting-and-connecting-parts

[18] SketchList, "SketchList 3D: Design Software for Woodworkers," *SketchList*. [Online]. Available: https://sketchlist.com/

[19] A. Harley, "Touch Targets on Touchscreens," *Nielsen Norman Group*, May 5, 2019. [Online]. Available: https://www.nngroup.com/articles/touch-target-size/

[20] Product owner, user feedback relayed in the working session, Dec. 9, 2026.

[21] "Projects per furniture mode," read-only query on the production D1 database `cutlist-db`, Dec. 9, 2026.
