// Shared by the expanded sidebar and the collapsed rail so every navigation
// glyph has the same size, stroke, colour and state treatment in both.

// Lucide outlines at 18px with a 1.8 stroke, so they read clearly on the surface.
export const NAV_ICON = {
  className: "size-[18px] shrink-0",
  strokeWidth: 1.8,
} as const

// The row or button sets the glyph colour, so hover and focus only change the
// surface. Glyphs never brighten or dim on hover.
export const NAV_ICON_COLOR = "[&>svg]:text-foreground/80"
export const NAV_ICON_ACTIVE = "[&>svg]:text-foreground"

// One surface timing for every nav row, header button and conversation item.
export const NAV_TRANSITION =
  "transition-colors duration-(--duration-hover) ease-standard"

// Collapsed rail buttons: a 42px target, centred in the 54px rail. The glyph
// inset keeps it optically centred on the target, not pushed to one edge.
export const RAIL_BUTTON = `text-foreground hover:bg-accent/50 active:bg-accent/80 focus-visible:bg-accent/50 ${NAV_ICON_COLOR} flex h-[42px] w-[42px] items-center rounded-lg pl-3 outline-none ${NAV_TRANSITION}`

// New chat keeps a faint surface, but no permanent outline: the filled
// surface is reserved for the page you are actually on.
export const RAIL_BUTTON_PRIMARY =
  "bg-accent/40 hover:bg-accent/60 active:bg-accent/80"

export const RAIL_BUTTON_ACTIVE = `bg-selected hover:bg-selected focus-visible:bg-selected ${NAV_ICON_ACTIVE}`
