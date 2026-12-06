/**
 * Orlon's animated icons, ported from the original app's icon-motion.js.
 *
 * One delegated listener plays a short, purposeful motion on the icon inside
 * any button or link the person points at (mouse or pen), focuses with the
 * keyboard, or presses (touch gets press feedback, never sticky hover). The
 * motion moves the part of the glyph that "does" the thing (the pen tip, the
 * compass needle, the front photo) and returns it to rest. Icons are found by
 * their Lucide class or Orlon nav-icon class, or by data-icon-motion on the
 * control for icons from other sets. Unknown icons get a subtle stroke pulse.
 * Off entirely for reduced motion.
 */

type Frame = Record<string, string>
type Options = {
  /** Ends on a frame that looks like rest. */
  spin?: boolean
  /** Draws the stroke on from nothing. */
  draw?: boolean
  duration?: number
  delay?: number
  box?: "fill-box" | "view-box"
  origin?: string
}
/** [part, frames between rest and rest, options]. Part: child index, CSS selector, or "*" for the whole icon. */
type Motion = [number | string, Frame[] | null, Options?]

const EASE = "cubic-bezier(.3, 0, .2, 1)"

const pen = (part: number | string): Motion[] => [
  [
    part,
    [
      { translate: "-1.5px 1.5px", rotate: "-14deg" },
      { translate: "1.2px 0.2px", rotate: "6deg" },
    ],
    { duration: 400, origin: "0% 100%" },
  ],
  ["[data-part=line]", null, { draw: true, duration: 420, delay: 40 }],
]
const needle = (part: number | string): Motion[] => [
  [
    part,
    [{ rotate: "395deg" }, { rotate: "352deg" }, { rotate: "360deg" }],
    { spin: true, duration: 720 },
  ],
]
const stack = (back: number | string, front: (number | string)[]): Motion[] => [
  [back, [{ translate: "-1px 1px" }], { duration: 340 }],
  ...front.map(
    (f): Motion => [
      f,
      [{ translate: "1.5px -1.5px", rotate: "4deg" }],
      { duration: 340, box: "view-box", origin: "12px 12px" },
    ]
  ),
]
const lift: Frame[] = [{ translate: "0 -2.5px" }, { translate: "0 .5px" }]

export const MOTIONS: Record<string, Motion[]> = {
  // Navigation
  "square-pen": pen(1),
  "nav-icon-pen": pen("[data-part=pen]"),
  pencil: [
    [
      "*",
      [{ translate: "-1.5px 1.5px", rotate: "-10deg" }],
      { duration: 340, origin: "0% 100%" },
    ],
  ],
  compass: needle(0),
  "nav-icon-compass": needle("[data-part=needle]"),
  "nav-icon-shapes": [
    [
      "[data-part=triangle]",
      [{ translate: "0 -2.5px", scale: "1.06 .96" }],
      { duration: 420, origin: "50% 100%" },
    ],
    [
      "[data-part=square]",
      [{ translate: "0 -2px", rotate: "70deg" }, { rotate: "90deg" }],
      { spin: true, duration: 460, delay: 60 },
    ],
    [
      "[data-part=circle]",
      [{ translate: "0 -2.5px", scale: "1.06 .96" }],
      { duration: 420, delay: 120, origin: "50% 100%" },
    ],
  ],
  shapes: [
    [0, [{ translate: "0 -2.5px" }], { duration: 420 }],
    [
      1,
      [{ translate: "0 -2px", rotate: "70deg" }, { rotate: "90deg" }],
      { spin: true, duration: 460, delay: 60 },
    ],
    [2, [{ translate: "0 -2.5px" }], { duration: 420, delay: 120 }],
  ],
  image: [
    [1, [{ translate: "1px -1.5px", scale: "1.2" }], { duration: 340 }],
    [2, [{ translate: "0 1px" }], { duration: 340 }],
  ],
  "nav-icon-picture": [
    [
      "[data-part=sun]",
      [{ translate: "1px -1.5px", scale: "1.2" }],
      { duration: 360 },
    ],
  ],
  images: stack(0, [1, 2, 3]),
  "nav-icon-images": [
    ...stack("[data-part=back]", ["[data-part=front]"]),
    [
      "[data-part=sun]",
      [{ scale: "1.32" }, { scale: "0.95" }],
      { duration: 380, delay: 40 },
    ],
    ["[data-part=ridge]", [{ translate: "0.75px -0.5px" }], { duration: 340 }],
  ],
  "nav-icon-folder": [
    [
      "[data-part=front]",
      [{ translate: "0 0.8px", scale: "1 0.9" }],
      { duration: 360, origin: "50% 100%" },
    ],
    [
      "[data-part=sheet]",
      null,
      { draw: true, duration: 380, delay: 60 },
    ],
  ],
  "nav-icon-terminal": [
    [
      "[data-part=prompt]",
      [{ translate: "1.6px 0" }, { translate: "-0.4px 0" }],
      { duration: 320 },
    ],
    ["[data-part=cursor]", null, { draw: true, duration: 360, delay: 70 }],
  ],
  "nav-icon-chat": [
    [
      "[data-part=dot-1]",
      [{ translate: "0 -2px", scale: "1.25" }],
      { duration: 300, delay: 0 },
    ],
    [
      "[data-part=dot-2]",
      [{ translate: "0 -2px", scale: "1.25" }],
      { duration: 300, delay: 65 },
    ],
    [
      "[data-part=dot-3]",
      [{ translate: "0 -2px", scale: "1.25" }],
      { duration: 300, delay: 130 },
    ],
  ],
  "nav-icon-menu": [[1, [{ scale: "1 1" }], { duration: 280, origin: "0% 50%" }]],
  "folder-open": [
    [
      0,
      [{ rotate: "-6deg", translate: "0 -1px" }],
      { duration: 360, origin: "0% 100%" },
    ],
    [1, [{ translate: "0 0.6px" }], { duration: 360, delay: 40 }],
  ],
  bookmark: [
    [
      0,
      [{ translate: "0 2px", scale: "1 1.06" }, { translate: "0 -1px" }],
      { duration: 360, origin: "50% 0%" },
    ],
  ],
  settings: [
    [0, [{ rotate: "90deg" }], { spin: true, duration: 520 }],
    [1, [{ scale: "1.12" }], { duration: 300 }],
  ],
  search: [
    [0, [{ scale: "1.15" }], { duration: 300 }],
    [1, [{ translate: "1px 1px" }], { duration: 300 }],
  ],
  history: [
    ["*", [{ rotate: "-40deg" }, { rotate: "6deg" }], { duration: 420 }],
  ],
  "library-big": [
    ["*", [{ translate: "0 -2.5px", rotate: "-5deg" }], { duration: 340 }],
  ],

  // Composer
  send: [
    [0, [{ translate: "0 -2px" }], { duration: 280 }],
    [1, [{ translate: "0 -3px" }], { duration: 280, delay: 30 }],
  ],
  "arrow-up": [
    [0, [{ translate: "0 -2.5px" }], { duration: 280 }],
    [1, [{ translate: "0 -2px" }], { duration: 280, delay: 30 }],
  ],
  mic: [
    [0, [{ scale: "1.12", translate: "0 -1px" }], { duration: 320 }],
    [1, null, { draw: true, duration: 360 }],
  ],
  "square-terminal": [
    [0, [{ translate: "1.5px 0" }], { duration: 300 }],
    [1, null, { draw: true, duration: 340, delay: 50 }],
  ],
  "message-circle": [[0, null, { draw: true, duration: 420 }]],
  "arrow-up-right": [
    [0, null, { draw: true, duration: 280 }],
    [1, [{ translate: "1.5px -1.5px" }], { duration: 280, delay: 30 }],
  ],
  improve: [
    [
      "*",
      [{ rotate: "-16deg", scale: "1.06" }, { rotate: "6deg" }],
      { duration: 440 },
    ],
  ],
  "chevron-down": [["*", [{ translate: "0 2px" }], { duration: 280 }]],
  x: [["*", [{ scale: "1.08" }], { duration: 220 }]],

  // Phosphor icons (one shape each) move as a whole.
  "ph-copy": [
    [
      "*",
      [{ translate: "-1px -1px" }, { translate: ".5px .5px" }],
      { duration: 320 },
    ],
  ],
  speaker: [
    [
      "*",
      [{ scale: "1.12" }, { scale: ".97" }],
      { duration: 360, origin: "30% 50%" },
    ],
  ],
  stop: [["*", [{ scale: ".86" }], { duration: 240 }]],
  upload: [["*", [{ translate: "0 -2px" }], { duration: 300 }]],
  "image-ph": [
    ["*", [{ translate: "0 -1.5px", scale: "1.08" }], { duration: 320 }],
  ],
  camera: [["*", [{ scale: "1.12" }, { scale: ".96" }], { duration: 340 }]],
  "gear-ph": [["*", [{ rotate: "45deg" }], { spin: true, duration: 480 }]],
  upgrade: [
    [
      "*",
      [{ translate: "0 -2.5px" }, { translate: "0 .5px" }],
      { duration: 360 },
    ],
  ],
  "info-ph": [
    [
      "*",
      [{ translate: "0 -2px" }, { translate: "0 .5px" }],
      { duration: 360 },
    ],
  ],

  // Message actions
  copy: [
    [0, [{ translate: "1px 1px" }], { duration: 300 }],
    [1, [{ translate: "-1.5px -1px" }], { duration: 300 }],
  ],
  "refresh-cw": [["*", [{ rotate: "360deg" }], { spin: true, duration: 560 }]],
  "rotate-cw": [["*", [{ rotate: "360deg" }], { spin: true, duration: 560 }]],
  "rotate-ccw": [["*", [{ rotate: "-360deg" }], { spin: true, duration: 560 }]],
  retry: [["*", [{ rotate: "360deg" }], { spin: true, duration: 560 }]],
  download: [["*", [{ translate: "0 2.5px" }], { duration: 300 }]],
  "share-2": [
    [0, [{ scale: "1.35" }], { duration: 300 }],
    [2, [{ scale: "1.35" }], { duration: 300 }],
  ],
  share: [["*", [{ translate: "1px -1.5px" }], { duration: 300 }]],
  "maximize-2": [
    ["*", [{ scale: "1.16" }, { scale: ".97" }], { duration: 340 }],
  ],
  expand: [["*", [{ scale: "1.16" }, { scale: ".97" }], { duration: 340 }]],
  "minimize-2": [
    ["*", [{ scale: ".85" }, { scale: "1.03" }], { duration: 340 }],
  ],
  "external-link": [
    [1, [{ translate: "1.5px -1.5px" }], { duration: 300 }],
    [2, [{ translate: "1.5px -1.5px" }], { duration: 300 }],
  ],
  heart: [["*", [{ scale: "1.25" }, { scale: ".95" }], { duration: 380 }]],
  "trash-2": [
    ["*", [{ rotate: "-8deg" }, { rotate: "5deg" }], { duration: 380 }],
  ],

  // Discover
  "map-pin": [["*", lift, { duration: 380, origin: "50% 100%" }]],
  "locate-fixed": [[5, [{ scale: "1.6" }], { duration: 340 }]],
  sparkles: [
    [0, [{ scale: "1.12", rotate: "10deg" }], { duration: 380 }],
    [1, [{ scale: "1.3" }], { duration: 380 }],
    [3, [{ scale: "1.3" }], { duration: 380, delay: 60 }],
  ],
  "message-square-text": [
    [1, [{ translate: "1.5px 0" }], { duration: 300 }],
    [2, [{ translate: "-1.5px 0" }], { duration: 300 }],
  ],

  // Creative tools
  scan: [["*", [{ scale: "1.14" }, { scale: ".97" }], { duration: 340 }]],
  "zoom-in": [[0, [{ scale: "1.12" }], { duration: 300 }]],
  "zoom-out": [[0, [{ scale: ".9" }], { duration: 300 }]],
  "rotate-3d": [
    ["*", [{ rotate: "-24deg" }, { rotate: "8deg" }], { duration: 440 }],
  ],
  move: [
    [
      "*",
      [{ translate: "-1.5px 0" }, { translate: "1.5px 0" }],
      { duration: 400 },
    ],
  ],
  palette: [
    [1, [{ scale: "1.3" }], { duration: 300 }],
    [2, [{ scale: "1.3" }], { duration: 300, delay: 40 }],
    [3, [{ scale: "1.3" }], { duration: 300, delay: 80 }],
    [4, [{ scale: "1.3" }], { duration: 300, delay: 120 }],
  ],

  // Account and settings
  "settings-2": [
    [0, [{ translate: "2px 0" }], { duration: 360 }],
    [1, [{ translate: "-2px 0" }], { duration: 360, delay: 40 }],
    [2, [{ translate: "2px 0" }], { duration: 360 }],
    [3, [{ translate: "-2px 0" }], { duration: 360, delay: 40 }],
  ],
  brain: [
    [0, [{ translate: "-0.7px -0.5px", scale: "1.05" }], { duration: 360 }],
    [1, [{ translate: "0.7px -0.5px", scale: "1.05" }], { duration: 360, delay: 40 }],
    [2, null, { draw: true, duration: 380 }],
    [3, null, { draw: true, duration: 380, delay: 40 }],
  ],
  boxes: [
    [0, lift, { duration: 340 }],
    [1, lift, { duration: 340, delay: 50 }],
    [2, lift, { duration: 340, delay: 100 }],
  ],
  user: [
    [1, lift, { duration: 380 }],
    [0, [{ scale: "1.06 1" }], { duration: 380 }],
  ],
  "circle-user": [
    [1, [{ translate: "0 -1.5px" }], { duration: 340 }],
    [2, null, { draw: true, duration: 380, delay: 30 }],
  ],
  "circle-user-round": [
    [1, [{ translate: "0 -1.5px" }], { duration: 340 }],
    [2, null, { draw: true, duration: 380, delay: 30 }],
  ],
  "credit-card": [
    [0, [{ translate: "0 -1px" }], { duration: 340 }],
    [1, null, { draw: true, duration: 360, delay: 40 }],
  ],
  "chart-no-axes-column": [
    [
      0,
      [{ scale: "1 .5" }, { scale: "1 1.1" }],
      { duration: 460, origin: "50% 100%" },
    ],
    [
      1,
      [{ scale: "1 .5" }, { scale: "1 1.1" }],
      { duration: 460, delay: 50, origin: "50% 100%" },
    ],
    [
      2,
      [{ scale: "1 .5" }, { scale: "1 1.1" }],
      { duration: 460, delay: 100, origin: "50% 100%" },
    ],
  ],
  "chart-column": [
    [
      1,
      [{ scale: "1 .5" }, { scale: "1 1.1" }],
      { duration: 460, origin: "50% 100%" },
    ],
    [
      2,
      [{ scale: "1 .5" }, { scale: "1 1.1" }],
      { duration: 460, delay: 50, origin: "50% 100%" },
    ],
    [
      3,
      [{ scale: "1 .5" }, { scale: "1 1.1" }],
      { duration: 460, delay: 100, origin: "50% 100%" },
    ],
  ],
  info: [
    [1, lift, { duration: 380 }],
    [2, lift, { duration: 380 }],
  ],
  "log-out": [
    [1, [{ translate: "2.2px 0" }], { duration: 320 }],
    [2, [{ translate: "2.2px 0" }], { duration: 320 }],
  ],
  "log-in": [
    [1, [{ translate: "2.2px 0" }], { duration: 320 }],
    [2, [{ translate: "2.2px 0" }], { duration: 320 }],
  ],
  sun: [["*", [{ rotate: "90deg" }], { spin: true, duration: 520 }]],
  moon: [["*", [{ rotate: "-20deg" }, { rotate: "8deg" }], { duration: 440 }]],
}

/* ---------- Engine ---------- */

const reduced = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches ||
  document.documentElement.dataset.motion === "reduce"

const CONTROL =
  "button, a[href], [role='button'], [role='tab'], [role='menuitem'], [role='menuitemcheckbox'], [role='menuitemradio'], [role='switch'], [role='option']"

const playing = new WeakMap<Element, Animation[]>()

function motionNameFor(control: HTMLElement, icon: SVGSVGElement) {
  const named = control.dataset.iconMotion
  if (named) return named
  for (const cls of icon.classList) {
    if (cls.startsWith("nav-icon-")) return cls
  }
  for (const cls of icon.classList) {
    if (cls.startsWith("lucide-") && cls !== "lucide-icon") return cls.slice(7)
  }
  return ""
}

function partsOf(icon: SVGSVGElement, part: number | string): Element[] {
  if (part === "*") return [icon]
  if (typeof part === "number")
    return icon.children[part] ? [icon.children[part]] : []
  return [...icon.querySelectorAll(part)]
}

function keyframed(
  el: Element,
  frames: Frame[] | null,
  o: Options = {}
): Animation[] {
  const {
    spin = false,
    draw = false,
    duration = 340,
    delay = 0,
    box = "fill-box",
    origin = "center",
  } = o
  const node = el as SVGGraphicsElement & { style: CSSStyleDeclaration }
  if (draw && "getTotalLength" in node) {
    const length = (node as unknown as SVGGeometryElement).getTotalLength()
    if (!length) return []
    const dash = `${length} ${length}`
    return [
      node.animate(
        [
          { strokeDasharray: dash, strokeDashoffset: length },
          { strokeDasharray: dash, strokeDashoffset: 0 },
        ],
        { duration, delay, easing: EASE }
      ),
    ]
  }
  if (!frames?.length) return []
  if (node.tagName.toLowerCase() !== "svg") node.style.transformBox = box
  node.style.transformOrigin = origin
  const computed = getComputedStyle(node)
  const rest: Frame = {}
  for (const frame of frames)
    for (const key of Object.keys(frame))
      rest[key] ??=
        (computed as unknown as Record<string, string>)[key] ||
        (key === "scale" ? "1" : key === "rotate" ? "0deg" : "0px 0px")
  const list = spin ? [rest, ...frames] : [rest, ...frames, rest]
  const animation = node.animate(
    list.map((f) => ({ ...f, easing: EASE })),
    { duration, delay, easing: "linear", fill: "backwards" }
  )
  if (spin) animation.finished.then(() => animation.cancel()).catch(() => {})
  return [animation]
}

/** A subtle pulse for icons without a named motion. */
function emphasize(icon: SVGSVGElement): Animation[] {
  const parts = [
    ...icon.querySelectorAll(
      "path, line, polyline, polygon, circle, rect, ellipse"
    ),
  ]
  const detail = parts.reverse().find((p) => {
    const s = getComputedStyle(p)
    return (
      s.stroke !== "none" ||
      (s.fill !== "none" && s.fill !== "rgba(0, 0, 0, 0)")
    )
  })
  if (!detail) return []
  const s = getComputedStyle(detail)
  const stroke = parseFloat(s.strokeWidth)
  const frames =
    s.stroke !== "none" && stroke
      ? [
          { strokeWidth: `${stroke}px` },
          { strokeWidth: `${stroke + 0.35}px`, offset: 0.32 },
          { strokeWidth: `${stroke}px` },
        ]
      : [{ opacity: 1 }, { opacity: 0.65, offset: 0.35 }, { opacity: 1 }]
  return [detail.animate(frames, { duration: 220, easing: "ease-in-out" })]
}

/* The cube turns a quarter in perspective, redrawn as a line drawing each
   frame, so it stays the same flat icon (from the original app). */
const CORNERS = [
  [-1, -1, -1],
  [1, -1, -1],
  [1, -1, 1],
  [-1, -1, 1],
  [-1, 1, -1],
  [1, 1, -1],
  [1, 1, 1],
  [-1, 1, 1],
]
const FACES = [
  [4, 5, 6, 7],
  [0, 1, 5, 4],
  [1, 2, 6, 5],
  [2, 3, 7, 6],
  [3, 0, 4, 7],
]
const turning = new WeakSet<Element>()

function turnCube(icon: SVGSVGElement) {
  if (turning.has(icon)) return
  turning.add(icon)
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path")
  const original = [...icon.children]
  original.forEach((p) => p.setAttribute("visibility", "hidden"))
  path.setAttribute("fill", "none")
  path.setAttribute("stroke", "currentColor")
  path.setAttribute("stroke-width", icon.getAttribute("stroke-width") || "1.8")
  path.setAttribute("stroke-linecap", "round")
  path.setAttribute("stroke-linejoin", "round")
  icon.append(path)
  let start: number | undefined
  const draw = (now: number) => {
    start ??= now
    const t = Math.min((now - start) / 360, 1)
    if (t === 1 || !icon.isConnected || reduced()) {
      path.remove()
      original.forEach((p) => p.removeAttribute("visibility"))
      turning.delete(icon)
      return
    }
    const angle = (Math.PI / 2) * t * t * (3 - 2 * t)
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    const v = CORNERS.map(([x, y, z]) => {
      const right = x * cos - z * sin
      const forward = x * sin + z * cos
      return [
        12 + (right - forward) * 4.15,
        12 + (right + forward) * 2.35 - y * 4.55,
      ]
    })
    const sides = [sin - cos, cos + sin, cos - sin, -cos - sin]
    const edges = new Set<string>()
    FACES.forEach((face, i) => {
      if (i && sides[i - 1] <= 0) return
      face.forEach((from, k) => {
        const to = face[(k + 1) % face.length]
        edges.add(from < to ? `${from}:${to}` : `${to}:${from}`)
      })
    })
    path.setAttribute(
      "d",
      [...edges]
        .map((e) => {
          const [a, b] = e.split(":").map(Number)
          return `M${v[a].join(",")} L${v[b].join(",")}`
        })
        .join(" ")
    )
    requestAnimationFrame(draw)
  }
  requestAnimationFrame(draw)
}

const CUBES = new Set(["box", "nav-icon-box", "cube"])

export function play(control: HTMLElement | null) {
  if (!control || (control as HTMLButtonElement).disabled || reduced()) return
  if (control.dataset.iconMotion === "none") return
  // Some controls lead with a logo; data-icon-target="last" animates the
  // trailing glyph instead (the model picker's chevron).
  const icons = [...control.querySelectorAll<SVGSVGElement>("svg")].filter(
    (svg) => svg.closest(CONTROL) === control && svg.getClientRects().length > 0
  )
  const icon = control.dataset.iconTarget === "last" ? icons.at(-1) : icons[0]
  if (!icon || typeof icon.animate !== "function") return
  const name = motionNameFor(control, icon)
  if (name === "plus") return
  if (CUBES.has(name)) return turnCube(icon)
  const running = playing.get(icon) ?? []
  if (running.some((a) => a.playState === "running" || a.pending)) return

  const motions = MOTIONS[name]
  const animations: Animation[] = []
  if (motions) {
    icon.style.overflow = "visible"
    for (const [part, frames, options] of motions)
      for (const el of partsOf(icon, part))
        animations.push(...keyframed(el, frames, options))
  }
  if (!animations.length) animations.push(...emphasize(icon))
  playing.set(icon, animations)
}

/** Installs the listeners once; returns an uninstall function. */
export function installIconMotion() {
  const over = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" && e.pointerType !== "pen") return
    const control = (e.target as Element | null)?.closest?.(
      CONTROL
    ) as HTMLElement | null
    if (control && !control.contains(e.relatedTarget as Node | null))
      play(control)
  }
  // Touch uses press feedback in place of pointer hover.
  const down = (e: PointerEvent) => {
    if (e.pointerType !== "touch") return
    const control = (e.target as Element | null)?.closest?.(
      CONTROL
    ) as HTMLElement | null
    play(control)
  }
  const focus = (e: FocusEvent) => {
    const control = (e.target as Element | null)?.closest?.(
      CONTROL
    ) as HTMLElement | null
    if (control?.matches(":focus-visible")) play(control)
  }
  document.addEventListener("pointerover", over)
  document.addEventListener("pointerdown", down, true)
  document.addEventListener("focusin", focus)
  return () => {
    document.removeEventListener("pointerover", over)
    document.removeEventListener("pointerdown", down, true)
    document.removeEventListener("focusin", focus)
  }
}
