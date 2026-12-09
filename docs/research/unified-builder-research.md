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

## 8. User feedback, round 2 (Dec. 9, 2026): depth and control placement

The product owner tested the deployed phases 1 to 5 and raised four points [22].

| # | Point (original wording) | Reading |
|---|---|---|
| G1 | "cual es la funcion de dejar hueco que hace" | The purpose of "Dejar hueco" is unclear. |
| G2 | "la de shape que es una matriz creo que podria ser mas facil de usar" | The "Shape" control works and is hard to use. |
| G3 | "lo de tapa zocalo y marco no me cuadran en como lo ubicaste" | The placement of Tapa, Zócalo, and Marco feels wrong. |
| G4 | "el escritorio no cumple con las espectativas de figuras complejas desde el 2d ... se puede a lo alto y ancho pero no en profundidad" | Shapes can be built in width and height. Depth has no equal tool. L and U shapes were promised and are hard to reach. |

**Assumption:** G3 is about where the three buttons sit on screen. It could also mean where the boards land on the piece. The owner has to confirm.

### 8.1 What the code does today

Read from the source at commit `8a301b6` [29].

| Topic | Behavior today | Problem |
|---|---|---|
| "Dejar hueco" | Removes the block and keeps its space empty. Every other block holds its position. "Rellenar hueco" puts the block back. | It sits next to "Eliminar", which removes the block and closes the space. The two labels do not show the difference. |
| "Shape" | Two small number fields, columns × rows, from 1 to 9. They split the selected block into an inner grid. A tap on an inner cell in the drawing then empties it. | Two steps in two places. Number fields break the rule of big tiles and no form rows. Nothing explains the second step. |
| Tapa, Zócalo, Marco | Three chips at the bottom of the control bar. Each adds one board set to the whole piece. Their sizes appear as extra tiles below. | The chips sit far from the place the board appears. The 2D drawing shows the top board only. The plinth and the frame have no 2D drawing. |
| Depth | One depth for the piece. A selected block has its own Depth tile. A block with its own depth stays flush with the back. | The 2D drawing is a front view. A depth change is invisible in 2D. No top view exists. |
| Corners (L, U) | A small button between two columns. Each side of the corner is a complete carcass. | The desk starter has one column, so it shows no corner button. An L desk gets two separate tops and two extra side boards at the corner. |

**Finding:** the editor has one drawing, the front view. A front view carries width and height. Depth has no drawing, so depth has no direct control. This is the root of G4.

### 8.2 How other tools handle depth and plan shapes

| Tool | Method | Source |
|---|---|---|
| PolyBoard | Plan shape picked from presets: rectangle, L, corner. Each preset resizes by numbers. A free shape is drawn in plan with straight lines, and each line is then typed as front, back, or side. | [23] |
| form.bar | A corner-shelf configurator. The left leg and the right leg are configured independently. | [24] |
| Pickawood | A "depth offset" shelf is several elements of different depths, combined or stacked. It is planned as two separate configurations. The page routes the customer to an inquiry form. | [25] |
| UPLIFT Desk | An L desk is a main side and a return side. The customer picks a width for each and the side of the return. Depths are fixed. | [26] |
| Tylko | One depth per piece. | [28], unverified |

Three patterns come out of the table:

- **P1. Plan presets.** The shape in plan is a choice (straight, L, corner), sized by a few numbers [23], [26].
- **P2. Parts with their own depth.** A complex piece is a set of simple parts, each with one depth [24], [25], [26].
- **P3. Free plan outline.** Only the professional tool offers it, and it needs a second step to type each edge [23].

Direct manipulation adds a fourth point. Users act on the visible object and see the result at once [27]. The same source lists a limit: users can act only on objects that are visible [27]. **Inference:** a board with no drawing (plinth, frame) and a dimension with no drawing (depth) cannot be manipulated directly.

### 8.3 Options

**Depth (G4)**

| Option | What the user sees | Cost |
|---|---|---|
| A. "Planta" strip | A small top view under the front view. Each column is a rectangle. Its length is the depth. Tap a rectangle to set its depth with one big tile. The corner button moves here, where a corner is visible. | New 2D component. The model already stores depth per block. A depth per column is one new optional field. |
| B. Shape chips | "Recta", "L", "U" chips on the Planta strip. One tap builds the columns and corners. Tiles: main width, return length, depth of each side. | Small. It reuses phase 5 corners. The desk starter gains a second column for the return. |
| C. Free outline | Draw the plan with points and lines, as PolyBoard does [23]. | Large. It breaks the grid model and the minimal-controls rule. |

**Recommendation:** A and B together. A gives depth a drawing. B makes L and U one tap. C is excluded.

**Open design question:** an L-shaped top is two rectangles in the cut list. The joint can run along the main side or along the return. A PolyBoard forum thread reports the same split for L-shaped shelves (search excerpt, unverified).

**Controls (G1 to G3)**

| Point | Proposal |
|---|---|
| G1 | Keep both actions. Rename by result: "Vaciar" (the space stays) and "Eliminar" (the space closes). Each button carries a two-box icon of the result. |
| G2 | Replace the number fields with two split buttons on the selected block: split with a vertical board, split with a shelf line. Each tap adds one division. A tap on an inner cell still empties it. A one-line hint appears after the first split. |
| G3 | Move the chips onto the drawing. "+ Tapa" sits above the piece, "+ Zócalo" below it, "+ Marco" on its outline. The plinth and the frame get a 2D drawing. A tap on the drawn board opens its size tiles. |

**Inference:** G2 follows the split operation in Section 2 [7]. G3 follows the direct-manipulation definition [27].

**Status, Dec. 9, 2026:** G1, G2, and G3 are deployed to production. The plan document lists them under "Control fixes after phase 5". The depth options A and B are built and tested locally as "Phase 6" in the plan document, with one difference: a side of the piece carries the depth, not a single column.

### 8.4 Not verified in this round

- The Tylko FAQ returned HTTP 403. The one-depth claim rests on a search-engine excerpt [28].
- The IKEA kitchen planner was not fetched. No claim here depends on it.
- The Pickawood page does not state that the online configurator excludes depth offsets. A search-engine excerpt of another Pickawood page says so. The table reports only the inquiry route [25].
- The form.bar page lists overall height, length, and width. It does not list the dimensions per leg [24].
- The UPLIFT page does not state whether the top is one board or two [26].
- No option in Section 8.3 was built or tested with a user.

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

[22] Product owner, feedback on the deployed builder relayed in the working session, Dec. 9, 2026.

[23] Wood Designer Ltd., "Design Furniture with free form shapes," *Wood Designer*. [Online]. Available: https://wooddesigner.org/design-furniture-with-free-form-shapes/

[24] Okinlab GmbH, "Custom-made corner shelves," *form.bar*. [Online]. Available: https://www.form.bar/en-GB/corner-shelves/custom-made-corner-shelves

[25] Pickawood GmbH, "Designing shelves with depth offset at Pickawood," *Pickawood*. [Online]. Available: https://www.pickawood.com/eu/shelving/depth-offset-shelving

[26] UPLIFT Desk, "L-Shaped Custom Laminate Standing Desk, 3-Leg," *UPLIFT Desk*. [Online]. Available: https://www.upliftdesk.com/l-shaped-custom-laminate-standing-desk/

[27] S. Sherugar and R. Budiu, "Direct Manipulation: Definition," *Nielsen Norman Group*, Aug. 21, 2016. [Online]. Available: https://www.nngroup.com/articles/direct-manipulation/

[28] Tylko, "Can I mix and match colours or depths?," *Tylko FAQ*. [Online]. Available: https://tylko.com/faq/articles/popular/can-i-mix-and-match-colours-or-depths (not fetched: HTTP 403; search-engine excerpt only).

[29] "CutList Pro source code," files `lib/studio/document.ts`, `lib/studio/geometry.ts`, `lib/studio/starters.ts`, `components/studio/design/SelectionInspector.tsx`, `components/studio/design/GlobalControlsBar.tsx`, commit `8a301b6`, Dec. 9, 2026.
