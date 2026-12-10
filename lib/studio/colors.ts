/**
 * lib/studio/colors.ts
 * Role -> color map shared by the 3D viewer and the cutlist thumbnails so both
 * surfaces render the cabinet with the same palette (green decks, blue sides).
 */
import type { BoxRole } from "./geometry";

export const ROLE_COLORS: Record<BoxRole, string> = {
  deck: "#2fd06a", // green
  shelf: "#2fd06a",
  side: "#2f88ff", // blue
  back: "#9a958f", // muted gray
  door: "#ffb800", // accent yellow
  "drawer-front": "#ffb800",
  "drawer-side": "#d8dde2",
  "drawer-back": "#c6ccd3",
  "drawer-bottom": "#eceff2",
  "drawer-inner-front": "#bfc6cf",
  "hanging-rail": "#2f88ff", // same as structural side
  "hanging-bar": "#9ab4cc",  // lighter — metal rod
  "divider-panel": "#2f88ff", // structural vertical panel
  "fixed-panel": "#ffb800",   // fixed front / casing / kick: reads as a front
  "door-stop": "#ff5fa8",     // stop strip of a door frame: pink, apart from the blue frame it sits on
  top: "#2fd06a",             // board laid over columns: reads as a deck
};

/**
 * The casing of a door ("tapa marco"). It lies over the frame and beside the
 * leaf, so it has a color of its own: not the blue of the frame, not the
 * yellow of the leaf, and not the red that marks a board without support.
 */
export const CASING_COLOR = "#b08cff"; // violet
