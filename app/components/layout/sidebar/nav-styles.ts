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

// Collapsed rail buttons: a 40px target, centred in the 54px rail. The glyph
// inset keeps it optically centred on the target, not pushed to one edge.
// The rail's 8px inset + this 12px inset put the glyph on the same column as
// the expanded rows, so opening and closing never shifts an icon.
export const RAIL_BUTTON = `text-foreground/85 hover:bg-accent/45 hover:text-foreground active:bg-accent/75 focus-visible:bg-accent/45 focus-visible:ring-ring/35 ${NAV_ICON_COLOR} flex h-10 w-10 items-center rounded-[10px] pl-3 outline-none focus-visible:ring-[3px] focus-visible:ring-inset ${NAV_TRANSITION}`

export const RAIL_BUTTON_ACTIVE = `bg-selected hover:bg-selected focus-visible:bg-selected text-foreground ${NAV_ICON_ACTIVE}`
