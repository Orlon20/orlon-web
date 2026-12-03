import { cn } from "@/lib/utils"

/**
 * Navigation glyphs drawn from Lucide's geometry, split into parts so the
 * icon engine (lib/icon-motion) moves the piece that acts — the pen writes,
 * the needle swings — while the rest stays put.
 * Same props as a Lucide icon, so they drop into the existing rows.
 */
type NavIconProps = { className?: string; strokeWidth?: number }

function Svg({
  name,
  className,
  strokeWidth = 1.8,
  children,
}: NavIconProps & { name: string; children: React.ReactNode }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn("nav-icon", `nav-icon-${name}`, className)}
    >
      {children}
    </svg>
  )
}

export function SquarePenIcon(props: NavIconProps) {
  return (
    <Svg name="pen" {...props}>
      <path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path
        className="nav-part"
        data-part="pen"
        d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z"
      />
    </Svg>
  )
}

/** "New chat": the pen on its own. Inside a filled navigation row the square
 *  version drew a square within a square; the pen alone stays a line glyph. */
export function PenIcon(props: NavIconProps) {
  return (
    <Svg name="pen" {...props}>
      <path
        className="nav-part"
        data-part="pen"
        transform="translate(11.1 12) scale(1.15) translate(-14.2 -8.95)"
        d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z"
      />
    </Svg>
  )
}

export function CompassIcon(props: NavIconProps) {
  return (
    <Svg name="compass" {...props}>
      <circle cx="12" cy="12" r="10" />
      <path
        className="nav-part"
        data-part="needle"
        d="m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z"
      />
    </Svg>
  )
}

export function ImagesIcon(props: NavIconProps) {
  return (
    <Svg name="images" {...props}>
      <path
        className="nav-part"
        data-part="back"
        d="M18 22H4a2 2 0 0 1-2-2V6"
      />
      <g className="nav-part" data-part="front">
        <rect width="16" height="16" x="6" y="2" rx="2" />
        <path d="m22 13-1.296-1.296a2.41 2.41 0 0 0-3.408 0L11 18" />
        <circle cx="12" cy="8" r="2" />
      </g>
    </Svg>
  )
}

export function ShapesIcon(props: NavIconProps) {
  return (
    <Svg name="shapes" {...props}>
      <path
        className="nav-part"
        data-part="triangle"
        d="M8.3 10a.7.7 0 0 1-.626-1.079L11.4 3a.7.7 0 0 1 1.198-.043L16.3 8.9a.7.7 0 0 1-.572 1.1Z"
      />
      <rect
        className="nav-part"
        data-part="square"
        x="3"
        y="14"
        width="7"
        height="7"
        rx="1"
      />
      <circle
        className="nav-part"
        data-part="circle"
        cx="17.5"
        cy="17.5"
        r="3.5"
      />
    </Svg>
  )
}

/**
 * Lucide's box, drawn as is. On hover the icon engine turns it a quarter in
 * perspective (redrawn as lines each frame), so it stays this flat icon.
 */
export function BoxIcon(props: NavIconProps) {
  return (
    <Svg name="box" {...props}>
      <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
      <path d="m3.3 7 8.7 5 8.7-5" />
      <path d="M12 22V12" />
    </Svg>
  )
}
