/** Shared control styles for the project list. 44px targets on touch, 40px with a pointer. */

export const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800]";

const button = `inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 md:min-h-10 ${focusRing}`;

export const primaryButton = `${button} bg-[#ffb800] text-[#1b1305] hover:bg-[#ffc933]`;
export const secondaryButton = `${button} border border-[#3d3a38] bg-transparent text-[#e7e4df] hover:bg-[#262423]`;
export const dangerButton = `${button} bg-[#c93a3a] text-white hover:bg-[#dc4a4a]`;

export const iconButton = `inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-[#a8a39d] transition-colors hover:bg-[#262423] hover:text-[#e7e4df] disabled:cursor-not-allowed disabled:opacity-50 md:size-10 ${focusRing}`;

// 16px text on phones keeps iOS from zooming the page when the field is focused.
export const textField = `h-11 w-full rounded-lg border border-[#3d3a38] bg-[#1a1918] px-3 text-base text-[#e7e4df] placeholder:text-[#7d7873] aria-[invalid=true]:border-[#ffb800] md:h-10 md:text-sm ${focusRing}`;
