// One shape for every message action, under answers and under the user's own
// messages: 32px with a fine pointer, 44px on coarse/touch, no border, a quiet hover wash.
export const MESSAGE_ACTION_BUTTON =
  "ease-standard text-muted-icon hover:text-foreground hover:bg-accent active:bg-accent focus-visible:ring-ring flex size-8 items-center justify-center rounded-lg bg-transparent outline-none transition-[color,background-color,scale] duration-(--duration-hover) focus-visible:ring-[3px] active:scale-[0.96] disabled:pointer-events-none disabled:opacity-50 pointer-coarse:size-11 max-sm:size-11 max-sm:rounded-xl"
