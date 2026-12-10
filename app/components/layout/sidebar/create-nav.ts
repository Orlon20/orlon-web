import { Blocks } from "lucide-react"
import type { ComponentType } from "react"
import { BoxIcon, BrushIcon, ImagesIcon, TerminalNavIcon } from "./nav-icons"

type NavEntry = {
  href: string
  label: string
  Icon: ComponentType<{ className?: string; strokeWidth?: number }>
  /** Opens in a new tab, so the chat stays where it is. */
  external?: boolean
}

// Create destinations, in order. The expanded sidebar and the collapsed rail
// both render from this list so they can never drift apart. Icons are
// the part-animated nav glyphs (see nav-icons.tsx).
export const CREATE_NAV: readonly NavEntry[] = [
  { href: "/create/art", label: "Sketch", Icon: BrushIcon },
  { href: "/create/3d", label: "3D Studio", Icon: BoxIcon },
]

// Visited now and then rather than daily: one "More" row holds them, which
// leaves the height to the chat list.
export const MORE_NAV: readonly NavEntry[] = [
  { href: "/create/community", label: "Gallery", Icon: ImagesIcon },
  { href: "/apps", label: "Apps", Icon: Blocks },
  {
    href: "/landing#orlon-code",
    label: "Orlon Code",
    Icon: TerminalNavIcon,
    external: true,
  },
]
