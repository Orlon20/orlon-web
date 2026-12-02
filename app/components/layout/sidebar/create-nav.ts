import type { ComponentType } from "react"
import { BoxIcon, ImagesIcon } from "./nav-icons"

// Create destinations, in order. The expanded submenu and the collapsed
// flyout both render from this list so they can never drift apart. Icons are
// the part-animated nav glyphs (see nav-icons.tsx).
export const CREATE_NAV: readonly {
  href: string
  label: string
  Icon: ComponentType<{ className?: string; strokeWidth?: number }>
}[] = [
  { href: "/create/3d", label: "3D Creator", Icon: BoxIcon },
  { href: "/create/community", label: "Community images", Icon: ImagesIcon },
]
