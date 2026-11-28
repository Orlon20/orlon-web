import { cn } from "@/lib/utils"
import type { SVGProps } from "react"

type SidebarToggleIconProps = SVGProps<SVGSVGElement> & {
  /** Direction of the arrow revealed while the parent `group/toggle` is hovered. */
  direction: "open" | "close"
  size?: number
}

/**
 * Panel-left glyph (lucide geometry) with a small arrow that slides in while
 * the parent `.group/toggle` is hovered or keyboard-focused. Stroke widths are passed
 * by callers so the rendered weight matches the surrounding Phosphor icons.
 */
export function SidebarToggleIcon({
  direction,
  size = 24,
  strokeWidth = 1.5,
  className,
  ...props
}: SidebarToggleIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn("shrink-0", className)}
      {...props}
    >
      <rect width="18" height="18" x="3" y="3" rx="2" />
      <path d="M9 3v18" />
      <path
        d={direction === "open" ? "m14 9 3 3-3 3" : "m16 15-3-3 3-3"}
        className={cn(
          "ease-standard opacity-0 transition-[opacity,translate] duration-(--duration-select)",
          "group-hover/toggle:translate-x-0 group-hover/toggle:opacity-100 group-focus-visible/toggle:translate-x-0 group-focus-visible/toggle:opacity-100",
          direction === "open" ? "-translate-x-[1.5px]" : "translate-x-[1.5px]"
        )}
      />
    </svg>
  )
}

/**
 * Two-line menu glyph (17px top line, 11px bottom line in a 24px viewBox), left-aligned
 * with the New chat (SquarePen) glyph's left edge and vertically centered on y=12.
 */
export function MenuTwoLineIcon({
  size = 24,
  strokeWidth = 1.5,
  className,
  ...props
}: SVGProps<SVGSVGElement> & { size?: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      aria-hidden="true"
      className={cn("shrink-0", className)}
      {...props}
    >
      {/* Spans the same optical box as the header pen glyph beside it. */}
      <path d="M3 7.5h18" />
      {/* The short line reaches full width when its button is hovered. */}
      <path
        d="M3 16.5h18"
        className="ease-standard origin-left scale-x-[0.7] transition-transform duration-(--duration-hover) [transform-box:fill-box] group-hover/menu:scale-x-100 motion-reduce:transition-none"
      />
    </svg>
  )
}
