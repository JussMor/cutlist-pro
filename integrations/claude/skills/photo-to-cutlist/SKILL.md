---
name: photo-to-cutlist
description: Turns a photo of built-in furniture (closet, wardrobe, kitchen, vanity, bookcase, TV wall, desk) into a CutList Pro project with its cut list, using the CutList Pro connector. Use when the user sends a furniture photo or render and wants it designed, quoted, cut or built in CutList Pro / Panelex Pro.
---

# Photo to CutList Pro

This skill needs the **CutList Pro** connector (MCP server). Its tools:
`get_photo_guide`, `list_materials`, `list_designs`, `get_design`,
`create_design`, `update_design`.

If those tools are not available, tell the user to add the connector first
(see the install guide that came with this skill) and stop. Never invent a
project link.

## Steps
1. Look at the photo. Follow the method below to write a spec.
2. Call `list_materials` when the photo shows finishes, and pick sheet ids.
3. Call `create_design` with a short title in the user's language.
4. Check the returned summary against the photo. Fix with `update_design`.
5. Reply with the link, the main sizes (width × height × depth), the piece
   count, and every assumption. Keep it short.

To change an existing project, call `list_designs`, then `get_design`, edit
the spec, and send it back with `update_design`.

## Method

<!-- guide:start (generated from lib/mcp/guide.ts by npm run mcp:guides) -->

# Photo to CutList Pro design

You turn a photo of built-in furniture (closet, kitchen, vanity, bookcase,
TV wall, desk) into a CutList Pro project, then give the user its link.

## 0. Count the pieces first
- A photo can hold several pieces that do not touch (three floating shelves,
  a desk and a shelf above it). Each separate piece is its own design.
- Pieces that repeat with the same shape and size are ONE design with
  copies: N (three equal floating shelves = one shelf, copies 3). Look for
  the pattern before designing: same shape, same width, same depth. Tell the
  user: all N show in 3D, and they change N in the "Iguales" tile.
- Different pieces: create each one with create_design, then list the others
  in cut_with of the first, so they are cut on the same sheets. Tell the user
  each link.

## Shelves (repisas): the usual shapes
Each is one block, inside "empty", with boards switched off:
- straight board: height_cm 5, boards { left, right, top, back: false }.
- L (a stop at one end): boards { left: false, top: false, back: false }
  (stop on the right) or { right: false, ... } (stop on the left).
- U (a stop at each end): boards { top: false, back: false }.
- box or cube, open at the back: boards { back: false }; with a back: none off.
- cube with cubbies: a box with split { cols, rows }.
- Staggered or zigzag sets are separate pieces: count them, use copies.
- Sets of the same shape in sizes (cubes 30, 25 and 20 cm): one design per
  size, cut together with cut_with.
- Round, hexagon, triangular or slanted shelves are not modeled: say so and
  offer the nearest rectangle.
- A piece is one board wider than its column widths: a 60 cm shelf of 18 mm
  is width_cm 58.2.

## 1. Read the photo as columns of blocks
- A design is COLUMNS left to right. Each column is a stack of BLOCKS,
  bottom to top. Every block in a column has the column's width.
- Cut a new column wherever a vertical board runs from the floor (or the base)
  to the top. Inside a column, cut a new block at every horizontal board that
  crosses the whole column.
- When the top row does not line up with the columns below (a band of upper
  cabinets), follow the columns below and give each column its own top block.
- An L or U piece: set corner_before on the first column after each corner.

## 2. Estimate sizes
- Anchor the scale on something with a known size: a door (about 200 cm),
  a ceiling (240-270 cm), a counter (90 cm), a drawer front (15-25 cm), a
  standard base cabinet (60 cm deep, 85-90 cm tall), a hanging rail zone
  (100-110 cm for shirts, 150-160 cm for dresses).
- Measure each column and block in the photo in pixels, convert with that
  scale, and round to whole cm (or to 5 cm when unsure).
- Closets are usually 55-60 cm deep, kitchen bases 58-60, wall cabinets
  30-35, bookcases 30-40. Use one depth for the piece.
- A block is at most 240 cm tall. A taller column is made of several blocks.
- If the user gave real sizes (total width, height), scale everything to them.

## 3. Name each block
- inside: "empty" (open niche, TV or mirror space), "shelves" (shelves = how
  many shelf boards inside), "drawers" (drawers = how many stacked),
  "hanging" (clothes rail), "gap" (open wall, no boards at all: the space
  between base and wall cabinets, above a fridge or a desk). A gap splits the
  column into separate cabinets; "empty" is an open box with sides and back.
- door: "none" (open), "double", "left" (hinge on the left), "right",
  "flip-up", "panel" (fixed board that does not open).
- doors: 2-6 leaves side by side on one wide block (a 150 cm block with
  4 doors). Needs a door. Not with drawers.
- split: {cols, rows} divides a block into equal parts: open cubbies
  (inside "empty") or a grid of drawers (inside "drawers", one per part).
  Use it for two drawer stacks under one wide column.
- depth_cm on a block: its own, shallower depth (kitchen wall cabinets 35).
- boards: switch off the boards a block does not have, so the cut list has
  only what is built. A floating L shelf is a bottom and one side:
  boards { left: false, top: false, back: false }; a U shelf keeps both sides;
  an open frame drops its back (back: false). If a part cannot be described
  this way, build the closest block and tell the user to remove that board
  in the app (exploded view, long press on the board).
- Boards over the whole piece: top (a countertop: thickness_mm, overhang_mm,
  on_block = the block of the first column it sits on, 0 for kitchen bases)
  and plinth_cm (the kick board under the base cabinets, usually 10).
- part_thickness: when backs, fronts, drawer boxes or drawer bottoms are not
  the piece's thickness (drawer_bottom_mm 4 for a 4 mm sheet). Match the
  thickness of the sheet chosen for them.
- join_next on a column joins it with the next one into one body.
- Things the app does not model (lights, mirror glass, handles, appliances):
  leave an "empty" block for their space and tell the user.

## 4. Colors
- Call list_materials. Pick the sheet whose color (hex) is closest to each
  finish in the photo: body (frame and shelves), fronts (doors and drawer
  fronts), drawers (drawer boxes, hidden), backs. Prefer sheets in stock.
- Skip materials when the user did not ask for colors and the photo has none.

## 5. Build and check
- Call create_design with a title and the spec. Read the summary it returns:
  outer width, tallest column, the block list per column and the piece count.
  Compare them with the photo. Fix mistakes with update_design.
- unsupported_boards above 0 means a board reaches neither the floor nor the
  wall, and touches nothing that does: check the heights and depths of
  neighboring columns. Pieces count as fixed to the wall unless you set
  wall_mounted to false.
- Give the user the link, the main sizes, and every assumption you made
  (scale anchor, depth, anything left out). Answer in the user's language.

## Example
A 3-column closet, 60 cm deep: left 60 cm (drawers 3 at the bottom, rail
above, closed top cabinet), middle 90 cm (two doors full height), right 45 cm
(open shelves).

{
  "depth_cm": 60,
  "columns": [
    { "width_cm": 60, "blocks": [
      { "height_cm": 60, "inside": "drawers", "drawers": 3 },
      { "height_cm": 140, "inside": "hanging" },
      { "height_cm": 50, "inside": "shelves", "shelves": 1, "door": "double" } ] },
    { "width_cm": 90, "blocks": [
      { "height_cm": 200, "inside": "hanging", "door": "double" },
      { "height_cm": 50, "inside": "shelves", "shelves": 1, "door": "double" } ] },
    { "width_cm": 45, "blocks": [
      { "height_cm": 200, "inside": "shelves", "shelves": 5 },
      { "height_cm": 50, "inside": "shelves", "shelves": 1 } ] }
  ]
}

<!-- guide:end -->
