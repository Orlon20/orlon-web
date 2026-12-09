import { cn } from "@/lib/utils"

/**
 * Navigation glyphs drawn from Lucide's geometry, split into semantic
 * `[data-part]` groups so the icon engine (lib/icon-motion) animates the
 * actual inner elements — the pen draws an ink line, the folder flap opens
 * to peek a document, the terminal cursor draws, and chat dots wave.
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
      <path className="nav-part" data-part="line" d="M8 17h7" opacity="0.55" />
    </Svg>
  )
}

/** "New chat": the pen on its own with a subtle animated ink underline. */
export function PenIcon(props: NavIconProps) {
  return (
    <Svg name="pen" {...props}>
      <path
        className="nav-part"
        data-part="pen"
        transform="translate(11.1 12) scale(1.15) translate(-14.2 -8.95)"
        d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z"
      />
      <path
        className="nav-part"
        data-part="line"
        d="M5 19.5h11"
        opacity="0.45"
      />
    </Svg>
  )
}

/** Projects folder: back plate stays fixed, document peeks up, and flap opens. */
export function FolderNavIcon(props: NavIconProps) {
  return (
    <Svg name="folder" {...props}>
      <path
        className="nav-part"
        data-part="back"
        d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"
      />
      <path
        className="nav-part"
        data-part="sheet"
        d="M7.5 10.5h9"
        opacity="0.65"
      />
      <path
        className="nav-part"
        data-part="front"
        d="M2 10h20v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8Z"
      />
    </Svg>
  )
}

/** Chat bubble: outline stays grounded while inner typing dots bounce in wave. */
export function ChatNavIcon(props: NavIconProps) {
  return (
    <Svg name="chat" {...props}>
      <path
        className="nav-part"
        data-part="bubble"
        d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"
      />
      <circle
        className="nav-part"
        data-part="dot-1"
        cx="8.5"
        cy="12"
        r="0.85"
        fill="currentColor"
        stroke="none"
      />
      <circle
        className="nav-part"
        data-part="dot-2"
        cx="12"
        cy="12"
        r="0.85"
        fill="currentColor"
        stroke="none"
      />
      <circle
        className="nav-part"
        data-part="dot-3"
        cx="15.5"
        cy="12"
        r="0.85"
        fill="currentColor"
        stroke="none"
      />
    </Svg>
  )
}

/** Terminal: frame stays anchored while chevron punches and cursor draws. */
export function TerminalNavIcon(props: NavIconProps) {
  return (
    <Svg name="terminal" {...props}>
      <rect width="18" height="18" x="3" y="3" rx="2" />
      <path className="nav-part" data-part="prompt" d="m7 15 4-4-4-4" />
      <path className="nav-part" data-part="cursor" d="M12 16h5" />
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
        <path
          className="nav-part"
          data-part="ridge"
          d="m22 13-1.296-1.296a2.41 2.41 0 0 0-3.408 0L11 18"
        />
        <circle className="nav-part" data-part="sun" cx="12" cy="8" r="2" />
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

export function BrushIcon(props: NavIconProps) {
  return (
    <Svg name="brush" {...props}>
      <path
        className="nav-part"
        data-part="pen"
        d="m9.06 11.9 8.07-8.06a2.85 2.85 0 1 1 4.03 4.03l-8.06 8.08"
      />
      <path d="M7.07 14.94c-1.66 0-3 1.35-3 3.02 0 1.33-2.5 1.52-2 2.02 1.08 1.1 2.49 2.02 4 2.02 2.2 0 4-1.8 4-4.04a3.01 3.01 0 0 0-3-3.02z" />
    </Svg>
  )
}
