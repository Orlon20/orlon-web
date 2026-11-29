"use client"

import { useEffect, useRef } from "react"
import "./spotlight-card.css"

/**
 * A card with a soft light that follows the pointer.
 *
 * The light is one layer moved with `transform`, so following the pointer never
 * repaints anything: the compositor just moves a cached layer. That is the
 * whole effect. An earlier version rebuilt a radial gradient string every
 * animation frame, blended a noise texture into the card, and cut two rims out
 * with `mask-composite` — per card, on every card in a grid. On Android
 * Chromium that exhausted the GPU's tiles and the page showed duplicated,
 * stretched fragments.
 *
 * Two rules keep it cheap enough to render forty times:
 *
 * - No frame loop. A pointer move writes one transform; nothing runs when the
 *   pointer is still.
 * - No light at all without a fine pointer. A touch screen has no cursor to
 *   follow, so the layer is never shown there (see the media query in the
 *   stylesheet) and never costs anything.
 */

const THEMES = {
  dark: {
    surface: "var(--card)",
    border: "color-mix(in srgb, var(--foreground) 8%, transparent)",
    shadow: "none",
    light: "var(--foreground)",
  },
  light: {
    surface: "var(--card)",
    border: "color-mix(in srgb, var(--foreground) 10%, transparent)",
    shadow: "none",
    light: "var(--foreground)",
  },
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

/**
 * The light's gradient, built once.
 *
 * `softness` moves the solid core outward and rounds the shoulder, exactly as
 * before; the difference is that this string is computed on mount instead of on
 * every frame.
 */
const falloff = (color, softness) => {
  const soft = clamp(softness, 0, 1)
  const core = (1 - soft) ** 1.5 * 0.85
  const stop = (alpha, at) =>
    `color-mix(in srgb, ${color} ${(alpha * 100).toFixed(2)}%, transparent) ${(at * 100).toFixed(2)}%`
  const list = [stop(1, 0)]
  for (let i = 0; i <= 8; i++) {
    const t = core + ((1 - core) * i) / 8
    const g = (t - core) / (1 - core)
    const smooth = 1 - g * g * (3 - 2 * g)
    const glow = Math.exp(-4.6 * g * g) * (1 - g ** 6)
    list.push(stop(smooth + (glow - smooth) * soft, t))
  }
  return list.join(", ")
}

const SpotlightCard = ({
  children,
  className = "",
  style,
  spotlightColor,
  intensity = 0.15,
  spotlightSize = 240,
  softness = 0.7,
  // Accepted for compatibility with existing callers. A beam shape and a
  // proximity ring both needed extra masked layers; neither is used, and the
  // circle is what every card renders.
  shape: _shape,
  proximity: _proximity,
  borderGlow = 0.6,
  smoothing = 0.3,
  // Accepted and ignored: the grain was an SVG turbulence texture blended into
  // each card. At the opacity it was used at it was not visible, and it cost a
  // filtered layer per card.
  grain: _grain,
  ambient = false,
  flare = true,
  theme = "dark",
  as: Tag = "div",
  ...rest
}) => {
  const rootRef = useRef(null)
  const lightRef = useRef(null)
  const palette = THEMES[theme] ?? THEMES.dark
  const color = spotlightColor ?? palette.light
  const size = Math.max(20, spotlightSize)

  // The gradient never changes, so it is written once as an inline style and
  // the browser can cache the painted layer.
  const gradient = `radial-gradient(closest-side, ${falloff(color, softness)})`

  useEffect(() => {
    const root = rootRef.current
    const light = lightRef.current
    if (!root || !light) return undefined

    // A touch screen has no pointer to follow. Skip the listeners entirely
    // rather than reacting to taps and scrolls.
    const fine = window.matchMedia?.("(hover: hover) and (pointer: fine)")
    if (fine && !fine.matches) return undefined
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      return undefined
    }

    let lit = false

    const place = (event) => {
      const rect = root.getBoundingClientRect()
      const x = event.clientX - rect.left
      const y = event.clientY - rect.top
      light.style.setProperty("--spotlight-x", `${x.toFixed(1)}px`)
      light.style.setProperty("--spotlight-y", `${y.toFixed(1)}px`)
      if (lit) return
      lit = true
      root.dataset.lit = "true"
    }

    const off = () => {
      if (!lit) return
      lit = false
      delete root.dataset.lit
    }

    // Centre the light on the card for keyboard focus, which has no pointer.
    const onFocus = () => {
      const rect = root.getBoundingClientRect()
      light.style.setProperty("--spotlight-x", `${rect.width / 2}px`)
      light.style.setProperty("--spotlight-y", `${rect.height / 2}px`)
      lit = true
      root.dataset.lit = "true"
    }

    const onBlur = (event) => {
      if (root.contains(event.relatedTarget)) return
      off()
    }

    root.addEventListener("pointermove", place, { passive: true })
    root.addEventListener("pointerenter", place, { passive: true })
    root.addEventListener("pointerleave", off, { passive: true })
    root.addEventListener("focusin", onFocus)
    root.addEventListener("focusout", onBlur)

    return () => {
      root.removeEventListener("pointermove", place)
      root.removeEventListener("pointerenter", place)
      root.removeEventListener("pointerleave", off)
      root.removeEventListener("focusin", onFocus)
      root.removeEventListener("focusout", onBlur)
    }
  }, [])

  return (
    <Tag
      ref={rootRef}
      className={`spotlight-card${className ? ` ${className}` : ""}`}
      style={{
        "--spotlight-card-surface": palette.surface,
        "--spotlight-card-border": palette.border,
        // The rim brightens on hover by the amount the caller asked for.
        "--spotlight-card-border-hover": `color-mix(in srgb, ${color} ${(clamp(borderGlow, 0, 1) * 26).toFixed(0)}%, ${palette.border})`,
        "--spotlight-card-shadow": palette.shadow,
        "--spotlight-size": `${size * 2}px`,
        "--spotlight-opacity": String(clamp(intensity, 0, 1)),
        // `smoothing` used to be an exponential follow rate; it is now the
        // transition on the light's transform, which is close enough to the
        // same feel and costs nothing per frame.
        "--spotlight-follow": `${Math.round((0.015 + clamp(smoothing, 0, 1) * 0.22) * 1000)}ms`,
        ...style,
      }}
      {...rest}
    >
      <span
        ref={lightRef}
        className="spotlight-card__light"
        style={{ backgroundImage: gradient }}
        aria-hidden="true"
      />
      {children}
    </Tag>
  )
}

export default SpotlightCard
