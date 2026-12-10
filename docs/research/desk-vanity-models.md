# Desks and vanities in melamine: 100 models against the builder

**Purpose:** Record which real desks and vanities the builder can make, and which parts it still lacks.

**EX:** Of 50 desks, 41 are fully buildable, 8 partly, 1 not. Of 50 vanities, 34 are fully buildable and 16 partly. Two builder parts added on Dec. 9, 2026 account for most of that: a top that keeps its height with blocks standing on it, and pieces hung on the wall.

## Method

- Source: Google Images, 13 searches in Spanish, on Dec. 9, 2026 [1]–[13]. The owner asked for image results in place of seller pages.
- Each model was read from its thumbnail in the results page. The source pages were not opened.
- Sizes are not recorded: a thumbnail does not give them.
- "Seen at" is the site named under the thumbnail. "No caption read" marks a thumbnail whose caption was outside the screenshot.
- "Buildable" is a judgment from the picture against the builder's parts. Seven tests in `tests/desk.test.ts` rebuild typical configurations and check them board by board.
- "Vanity" was read as the makeup vanity ("tocador"). Four bathroom vanities are included because the word covers both.

**Buildable:** *Yes* = every melamine board of the piece can be made. *Partly* = the piece can be made, one part cannot. *No* = the main idea cannot be made.
A mirror, a glass sheet, a stone top, LED and metal legs are not boards. They do not lower a "Yes".

## What the 100 models are made of

| Part of the piece | Desks (of 50) | Vanities (of 50) |
|---|---|---|
| Hung on the wall | 17 | 17 |
| Blocks standing on the top (shelves, mirror panel, organizer, riser) | 13 | 22 |
| Drawer pedestal under the top | 19 | 18 |
| Drawers hung under the top | 8 | 4 |
| Tower or wardrobe beside it | 12 | 12 |
| Upper cabinets over an open zone | 8 | 6 |
| Corner or L | 11 | 4 |
| A part that is not a board (mirror, glass, metal, stone) | 3 | 44 |
| Curve, diagonal or moving top | 9 | 9 |

Reading of the table:

1. A desk or a vanity is a top with things under it and things on it. 13 desks and 22 vanities have blocks standing on the top.
2. One piece in three hangs on the wall: 17 desks and 17 vanities.
3. 44 vanities carry a mirror or glass. The builder has no part for them yet.
4. Curves, diagonals and moving tops are the main reason for "Partly".

## How each part is made in the builder

| Part | How | State |
|---|---|---|
| Top over legs | Escritorio starter | Existing |
| Drawer pedestal under the top | "+" beside the desk adds a 40 cm column of 3 drawers as tall as the top | New, Dec. 9, 2026 |
| Shelves, mirror panel, organizer, riser on the top | "+" above adds an open block 40 cm high and 25 cm deep that stands on the top | New, Dec. 9, 2026 |
| Top at another block | Tapa panel, "Altura" arrows move it block by block | New, Dec. 9, 2026 |
| Drawers hung under the top | Block above the legs, then "Altura" up one block; legs block set to "Hueco" for knee space | New flow, Dec. 9, 2026 |
| Hung on the wall | "Hueco" on the blocks that touch the floor, then "Va colgado en la pared" in the support warning | New, Dec. 9, 2026 |
| Tower or wardrobe beside it | A taller column; its blocks above the top stand on it | Existing + new |
| Upper cabinets over an open zone | Blocks with "Hueco" between; own depth per block | Existing |
| Back panel behind the work zone | A block that keeps only its back board (Caja chips) | Existing |
| Floating shelf | A block that keeps only its bottom board, own depth | Existing |
| Corner or L | Planta: L or U | Existing |
| Narrow box on a wide column | Block with its own width, aligned left, center or right | Existing |

## Gaps that remain

| Gap | Models it blocks | Note |
|---|---|---|
| Parts that are not boards: mirror, glass top, glass shelf, metal legs, LED | 47 carry one | Needs an "extras" list that reaches the quote, outside the cut list |
| Second top at another height (reception counter, raised monitor top) | 2 desks | One top per piece today |
| Columns above the top that differ from those below | Vanities with narrow towers beside the mirror | Today: a block with its own width inside the column |
| Curves, arches, diagonal corner tops, slanted legs | 18 models marked | Outside a rectangular cut list |
| Fold-down, lift-up and sliding parts | 5 models | Hardware-driven |

Closed on Dec. 9, 2026 (commit `ca4edc6`): the top's columns are chosen with the "Cubre" chips of the Tapa panel; drawers go under the top in one step (Inside → Drawers on the knee block); a split block holds drawers side by side; a double door on a block split in three or more parts is one leaf per part. The study nook of the owner's photo is rebuilt in `tests/desk.test.ts`.

## Desks

| # | Seen at | Structure | Buildable | Missing |
|---|---|---|---|---|
| 1 | sillasmodulares.com (R7) [1] | Top between a panel leg and a tall shelf tower | Yes | — |
| 2 | mublex.com.ec [1] | L top on slanted panel legs, 3-drawer pedestal | Partly | slanted legs |
| 3 | melamina.net.pe (juveniles) [1] | Corner built-in: L top, drawer base, L upper cabinets, lit shelf | Yes | — |
| 4 | mercadolibre.com.ec [1] | Melamine top, metal loop leg, 3-drawer pedestal | Yes | metal leg is hardware |
| 5 | sillasmodulares.com (R6) [1] | Top over a panel leg and a 3-drawer pedestal | Yes | — |
| 6 | instagram.com (reel) [1] | Two-level desk: raised top offset over a box base with drawers | Partly | second top at another height |
| 7 | construex.com.ec [1] | Waterfall desk, hanging cubby and drawer box, floating shelf | Yes | — |
| 8 | insumos First Pro [1] | 1.2 m top, 3-drawer pedestal, CPU bay | Yes | — |
| 9 | inmarsac.com (Quintara) [1] | Desk with hanging drawers, full-height slat back panel, bridge shelf | Yes | slats are a finish |
| 10 | mercadolibre.com.ec (188 cm) [1] | Executive L with slatted modesty front | Yes | — |
| 11 | image result, no caption read [1] | PC desk: keyboard tray, drawers, lower shelf | Partly | pull-out tray |
| 12 | image result, no caption read [1] | Desk with a pedestal of one drawer and open shelves | Yes | — |
| 13 | image result, no caption read [1] | Wall-to-wall study nook: upper cabinets, lit shelf, floating top with 2 drawers, tower | Yes | — |
| 14 | image result, no caption read [1] | Kids desk with shelves standing on the top | Yes | — |
| 15 | pinterest.com (escritorios flotantes) [2] | Floating hollow-box top that turns a corner, floating shelves | Yes | — |
| 16 | instagram.com [2] | Floating desk and lit floating shelves along a bedroom wall | Yes | LED is hardware |
| 17 | tiktok.com (DIY 3 piezas) [2] | Desk with pull-out tray and a shelf tower on the top | Partly | pull-out tray |
| 18 | instagram.com [2] | Floating two-tone slab, two floating shelves | Yes | — |
| 19 | promart.pe (Herrera) [2] | Floating drawer desk, floating wall cabinet with cubby and doors | Yes | — |
| 20 | falabella.com.co [7] | Fold-down wall top on brackets | No | hinged top |
| 21 | instagram.com (reel) [2] | Low floating long drawer unit, floating shelves | Yes | — |
| 22 | tiktok.com [2] | Small floating shelf used as a desk, small shelves above | Yes | — |
| 23 | tiktok.com (como hice) [2] | Top between two walls, two long shelves above | Yes | — |
| 24 | melaminedecoracion.com.pe (CADY) [2] | Two wall-hung boards on metal side frames | Yes | metal frame is hardware |
| 25 | tiktok.com [3] | Built-in: floating drawer desk, wood back panel, lit shelf, flip-up upper cabinets | Yes | — |
| 26 | mueblescrisostomo.com [3] | PC desk: shelf tower to the floor, door and drawer pedestal, hutch with a small door cabinet | Yes | — |
| 27 | tiktok.com (juvenil) [3] | Desk with a tall bookcase tower with staggered shelves, drawers in its base | Yes | — |
| 28 | sodimac.com.pe (Ensueno) [3] | Desk with pedestal and a bookcase standing on one end of the top | Yes | — |
| 29 | falabella.com.pe [3] | Kids desk with hutch shelf and a 2-drawer pedestal | Yes | — |
| 30 | sodimac.com.pe [3] | Tall cabinet tower, desk beside it, hutch shelves over the desk | Yes | — |
| 31 | pinterest.com [3] | Bookcase wall with the desk built into it | Yes | — |
| 32 | image result, no caption read [3] | Cube-grid hutch over a desk | Yes | — |
| 33 | carrefour.es / mercadolibre.com.co [7] | Wall cabinet whose flap door folds down as the desk | Partly | flap that opens downward |
| 34 | mercadolibre.com.co (gamer L) [4] | Gamer L: 5-drawer pedestal, hutch with lit cubbies, CPU shelf | Yes | pegboard is a finish |
| 35 | tiktok.com [4] | White L with a rounded inner corner, 3-drawer pedestal | Partly | rounded top |
| 36 | instagram.com [4] | L desk with floating wall cubes | Yes | — |
| 37 | melamina.net.pe (gamer) [4] | Gamer desk with monitor riser and drawers | Yes | — |
| 38 | promart.pe [4] | White gamer L with riser shelf and two pedestals | Yes | — |
| 39 | innovacioneslumik.com [4] | Wood L top on black drawer pedestals | Yes | — |
| 40 | leroymerlin.es [4] | Gaming L on a metal frame with shelves | Yes | metal frame is hardware |
| 41 | simple.ripley.com.pe (counter) [7] | Reception counter with a raised front top | Partly | second top at another height |
| 42 | instagram.com (reel) [5] | Wardrobe with a desk, drawers and an arched lit niche | Partly | arch |
| 43 | pinterest.com [5] | Wardrobes on both sides, desk in the middle, bridge cabinets | Yes | — |
| 44 | tecnimuebles.com (ALBOR) [5] | Closet with an L desk under the window, bridge cabinets | Yes | — |
| 45 | pinterest.com [5] | Closet with a niche: floating desk and lit shelves | Yes | — |
| 46 | tiktok.com [5] | Tall cabinet, desk with 2 hanging drawers, shelves above | Yes | — |
| 47 | instagram.com [5] | Desk between a wall and a tower, slat panel, shelf | Yes | — |
| 48 | instagram.com (Pilar) [6] | Two-person desk with one shared center pedestal | Yes | — |
| 49 | construex.com.pe [6] | Two-person floating desk with drawers, grid of upper cabinets with doors and open boxes | Yes | — |
| 50 | pinterest.com [6] | Double desk with a staggered shelf wall above | Yes | — |

## Vanities

| # | Seen at | Structure | Buildable | Missing |
|---|---|---|---|---|
| 1 | falabella.com.pe [8] | Small table with a flip-up mirror box, one drawer, stool | Partly | lift-up lid |
| 2 | tiktok.com [8] | Floating glass-top drawer slab, round backlit mirror on a slat panel, arched lit niche | Partly | glass top, arch |
| 3 | pinterest.com (tocadores) [8] | Floating 2-drawer box, hollywood mirror, column of floating shelves | Yes | — |
| 4 | instagram.com (Celine) [8] | Two 5-drawer pedestals, knee space, arched LED mirror, organizer drawers on the top | Yes | — |
| 5 | oppoliahome.com [8] | Bathroom: floating box with stone top, round mirror | Yes | — |
| 6 | amazon.com (Roadoor) [8] | Vanity with sliding mirror cabinet, drawers on one side, hutch shelves | Partly | sliding mirror door |
| 7 | instagram.com (Madersur) [8] | Hollywood mirror panel, shelf tower on the top, open cubby under the top | Yes | — |
| 8 | instagram.com [8] | Hollywood mirror, two drawer pedestals | Yes | — |
| 9 | image result, no caption read [8] | Stepped drawer pedestal, lit mirror, organizer hutch | Yes | — |
| 10 | tiktok.com [8] | Slat wall, half-moon backlit mirror, lit floating shelves, floating drawer | Yes | — |
| 11 | instagram.com (reel) [9] | Glass top over display drawers, two 5-drawer pedestals, large hollywood mirror | Partly | glass top |
| 12 | amazon.com (Furnivado) [9] | Nine-drawer pedestals, wide lit mirror | Yes | — |
| 13 | instagram.com [9] | Mirror framed by shelf cubbies on both sides, drawers at right, leg at left | Yes | — |
| 14 | amazon.com (HOMCOM) [9] | Hutch with sliding barn mirror, shelves, drawer and door cabinet | Partly | sliding door |
| 15 | amazon.com (Advwin) [9] | Mirror, shelf tower at right, drawer pedestal | Yes | — |
| 16 | instagram.com [9] | Mirror tower with side shelves, pedestals on both sides | Yes | — |
| 17 | image result, no caption read [9] | Full hutch with shelves, glass-door cabinets, LED | Partly | glass doors |
| 18 | mercadolibre.com.mx (Vanity L) [9] | L vanity with mirror, shelves and a door cabinet | Yes | — |
| 19 | amazon.com (VANITII) [9] | Glass top with lights, open organizer cubbies at the pedestal ends | Partly | glass top |
| 20 | instagram.com [9] | Mirror with a shelf tower beside it | Yes | — |
| 21 | instagram.com [10] | Floating drawer box, mirror, separate tall floating shelf towers | Yes | — |
| 22 | instagram.com (tactil) [10] | Floating drawer with divided tray, mirror on a back board, rounded side shelves | Partly | rounded shelves |
| 23 | tiktok.com [10] | Floating fluted-front drawer, round mirror | Yes | fluting is a finish |
| 24 | tiktok.com [10] | Full-height slat back panel, round backlit mirror, floating box | Yes | — |
| 25 | amazon.com [10] | Floating 2 drawers, wide mirror | Yes | — |
| 26 | instagram.com [10] | Floating 3 drawers, mirror frame with glass side shelves | Partly | glass shelves |
| 27 | image result, video [10] | Floating glass-top display drawer with compartments, LED mirror, slat wall | Partly | glass top |
| 28 | image result with dimensions [10] | Floating drawer at 85 cm, 45 cm deep, LED mirror, inside a closet | Yes | — |
| 29 | facebook.com [10] | Floating 2 x 2 drawers, round mirror, side shelf | Yes | — |
| 30 | image result, no caption read [10] | Floating long drawer, oval mirror | Yes | — |
| 31 | tiktok.com [11] | Closet with a vanity niche: upper cabinets, cubbies, mirror back, floating drawer | Yes | — |
| 32 | tiktok.com [11] | Closet with a lit slat niche, round mirror, floating drawer | Yes | — |
| 33 | melamina.net.pe (ropero con tocador) [11] | Wardrobe wall with a vanity and a TV panel | Yes | — |
| 34 | tiktok.com [11] | Corner closet with a vanity niche: hollywood mirror, shelves above, drawer pedestal | Yes | — |
| 35 | instagram.com [11] | Wardrobe with a vanity niche: cubbies, mirror, drawers | Yes | — |
| 36 | image result, no caption read [11] | Niche between wardrobe doors: hollywood mirror, glass-top organizer drawer | Partly | glass top |
| 37 | image result, video [11] | Vanity at the end of a closet: side shelves, round mirror, slat panel | Yes | — |
| 38 | image result, no caption read [11] | LED-frame mirror niche with a floating drawer in a wardrobe wall | Yes | — |
| 39 | instagram.com (closet tocador) [11] | Closet and vanity with arched niches and fluted doors | Partly | arches |
| 40 | threads.com [12] | Vanity, full-length mirror, shelf tower, upper glass cabinets | Partly | glass doors |
| 41 | tiktok.com [12] | L vanity with bridge upper cabinets and mirrored drawer fronts | Yes | — |
| 42 | tiktok.com [12] | Hollywood mirror with shelf towers on two 5-drawer pedestals | Yes | — |
| 43 | amazon.com (Likein) [12] | Corner vanity with a diagonal front, side drawers | Partly | diagonal top |
| 44 | tiktok.com [12] | Full-length LED mirror tower with shelves, drawer chest | Yes | — |
| 45 | instagram.com [12] | Full-length mirror column, round-mirror vanity, upper cabinets, drawers | Yes | — |
| 46 | mercadolibre.cl [12] | Corner vanity with LED mirror and a drawer pedestal | Partly | diagonal top |
| 47 | homedepot.com.mx [13] | Bathroom: floating cabinet with a door and open side shelves | Yes | — |
| 48 | instagram.com (reel) [13] | Bathroom: floating long drawers with quartz top, mirror cabinet with lit open shelves | Yes | — |
| 49 | instagram.com (reel) [13] | Bathroom: floating wood box with vessel sink, mirror cabinet with side shelves | Yes | — |
| 50 | mercadolibre.com.co (Pascuale) [13] | Bathroom: floor cabinet around a pedestal sink, open shelves | Partly | notch for the pedestal |

## References

[1] Google, "escritorio de melamina moderno," Google Images search results. Accessed: Dec. 9, 2026. [Online]. Available: https://www.google.com/search?udm=2&q=escritorio+de+melamina+moderno
[2] Google, "escritorio flotante melamina con repisas," Google Images search results. Accessed: Dec. 9, 2026. [Online]. Available: https://www.google.com/search?udm=2&q=escritorio+flotante+melamina+con+repisas
[3] Google, "centro de estudio melamina escritorio con librero y repisas," Google Images search results. Accessed: Dec. 9, 2026. [Online]. Available: https://www.google.com/search?udm=2&q=centro+de+estudio+melamina+escritorio+con+librero+y+repisas
[4] Google, "escritorio en L melamina gamer con repisas y cajonera," Google Images search results. Accessed: Dec. 9, 2026. [Online]. Available: https://www.google.com/search?udm=2&q=escritorio+en+L+melamina+gamer+con+repisas+y+cajonera
[5] Google, "closet con escritorio integrado melamina dormitorio," Google Images search results. Accessed: Dec. 9, 2026. [Online]. Available: https://www.google.com/search?udm=2&q=closet+con+escritorio+integrado+melamina+dormitorio
[6] Google, "escritorio doble para dos personas melamina con repisas," Google Images search results. Accessed: Dec. 9, 2026. [Online]. Available: https://www.google.com/search?udm=2&q=escritorio+doble+para+dos+personas+melamina+con+repisas
[7] Google, "escritorio plegable de pared melamina | counter recepcion melamina," Google Images search results. Accessed: Dec. 9, 2026. [Online]. Available: https://www.google.com/search?udm=2&q=escritorio+plegable+de+pared+melamina+%7C+counter+recepcion+melamina
[8] Google, "tocador de melamina moderno con espejo," Google Images search results. Accessed: Dec. 9, 2026. [Online]. Available: https://www.google.com/search?udm=2&q=tocador+de+melamina+moderno+con+espejo
[9] Google, "vanity maquillaje melamina espejo luces led cajones vidrio," Google Images search results. Accessed: Dec. 9, 2026. [Online]. Available: https://www.google.com/search?udm=2&q=vanity+maquillaje+melamina+espejo+luces+led+cajones+vidrio
[10] Google, "tocador flotante melamina con repisas," Google Images search results. Accessed: Dec. 9, 2026. [Online]. Available: https://www.google.com/search?udm=2&q=tocador+flotante+melamina+con+repisas
[11] Google, "tocador empotrado en closet melamina integrado," Google Images search results. Accessed: Dec. 9, 2026. [Online]. Available: https://www.google.com/search?udm=2&q=tocador+empotrado+en+closet+melamina+integrado
[12] Google, "tocador esquinero melamina | tocador con espejo cuerpo entero y cajonera," Google Images search results. Accessed: Dec. 9, 2026. [Online]. Available: https://www.google.com/search?udm=2&q=tocador+esquinero+melamina+%7C+tocador+con+espejo+cuerpo+entero+y+cajonera
[13] Google, "mueble de baño melamina flotante lavamanos con torre," Google Images search results. Accessed: Dec. 9, 2026. [Online]. Available: https://www.google.com/search?udm=2&q=mueble+de+ba%C3%B1o+melamina+flotante+lavamanos+con+torre
