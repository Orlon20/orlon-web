// Shared by the expanded sidebar and the collapsed rail so every navigation
// glyph has the same size, stroke, colour and state treatment in both.

// Lucide outlines at 18px with a 1.8 stroke, so they read clearly on the surface.
export const NAV_ICON = {
  className: "size-[18px] shrink-0",
  strokeWidth: 1.8,
} as const

// The row or button sets the glyph colour, so hover and focus only change the
// surface. Glyphs never brighten or dim on hover.
export const NAV_ICON_COLOR = "[&>svg]:text-foreground/85"
export const NAV_ICON_ACTIVE = "[&>svg]:text-foreground"

// One surface timing for every nav row, header button and conversation item.
export const NAV_TRANSITION =
  "transition-colors duration-(--duration-hover) ease-standard"

// Collapsed rail buttons: a 40px target, centred in the rail so the glyph
// reads as one column when the wider sidebar is closed.
export const RAIL_BUTTON = `text-foreground/85 hover:bg-accent hover:text-foreground active:bg-selected focus-visible:bg-accent focus-visible:ring-ring ${NAV_ICON_COLOR} flex h-10 w-10 items-center justify-center rounded-[10px] p-0 outline-none focus-visible:ring-[3px] focus-visible:ring-inset pointer-coarse:h-11 pointer-coarse:w-11 ${NAV_TRANSITION}`

export const RAIL_BUTTON_ACTIVE = `bg-selected hover:bg-selected focus-visible:bg-selected text-foreground ring-1 ring-foreground/12 ring-inset ${NAV_ICON_ACTIVE}`

// The icon-only New chat action appears in the rail and the mobile header.
export const NEW_CHAT_ACCENT =
  "bg-sidebar-accent hover:bg-selected ring-foreground/10 ring-1 ring-inset [&>svg]:text-sidebar-accent-foreground"
