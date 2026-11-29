/**
 * Adaptive UI: the block format.
 *
 * A reply may carry one adaptive block, fenced as ```adaptive-ui. It holds the
 * three parts of a generated interface — markup, styles and a small script —
 * each of which is untrusted and is rendered only inside the sandbox.
 *
 * The block is deliberately strict. A malformed one is dropped and the reply
 * falls back to the text around it, so a model that gets the shape wrong costs
 * a visualization rather than the whole answer.
 */

import { FRAME_LIMITS } from "./sandbox/frame"

export const ADAPTIVE_LANGUAGE = "adaptive-ui"

export type AdaptiveSpec = {
  /** What the interface is, for the screen-reader label and the log. */
  title: string
  /** One line on what the person can do with it. */
  hint?: string
  html: string
  css?: string
  js?: string
}

/** The most a single generated part may be, before the whole block is refused. */
const MAX_HTML = 120_000
const MAX_CSS = 40_000
const MAX_JS = 40_000

const text = (value: unknown, limit: number) =>
  typeof value === "string" ? value.slice(0, limit) : ""

/**
 * A generated part, or null when it is over its limit.
 *
 * A part that is too large is refused rather than truncated: half a script is
 * a broken interface, which is worse than falling back to the prose.
 */
const part = (value: unknown, limit: number): string | null => {
  if (value === undefined || value === null) return ""
  if (typeof value !== "string") return null
  return value.length > limit ? null : value
}

/**
 * Validates one parsed adaptive block.
 *
 * Returns null for anything that is not a usable interface, including a block
 * with no markup at all. It never throws: the caller renders the reply either
 * way.
 */
export function validateAdaptive(raw: unknown): AdaptiveSpec | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null
  const value = raw as Record<string, unknown>

  const html = part(value.html, MAX_HTML)
  const css = part(value.css, MAX_CSS)
  const js = part(value.js, MAX_JS)
  if (html === null || css === null || js === null) return null
  if (!html.trim()) return null

  if (html.length + css.length + js.length > FRAME_LIMITS.maxDocumentChars) {
    return null
  }

  return {
    title: text(value.title, 80).trim() || "Interactive answer",
    hint: text(value.hint, 160).trim() || undefined,
    html,
    css: css.trim() ? css : undefined,
    js: js.trim() ? js : undefined,
  }
}

/** Parses an adaptive block's text: null while incomplete or invalid. */
export function parseAdaptive(source: string): AdaptiveSpec | null {
  if (source.length > FRAME_LIMITS.maxDocumentChars + 2000) return null
  try {
    return validateAdaptive(JSON.parse(source))
  } catch {
    return null
  }
}

/** Whether a fenced block is an adaptive interface. */
export function isAdaptiveBlock(language: string | undefined): boolean {
  const lang = (language ?? "").toLowerCase()
  return (
    lang === ADAPTIVE_LANGUAGE ||
    lang === "adaptive_ui" ||
    lang === "adaptiveui" ||
    lang === "adaptive" ||
    lang === "interactive-ui" ||
    lang === "interactive_ui"
  )
}
