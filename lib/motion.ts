// Mirrors the CSS motion tokens in app/globals.css.
export const EASE_STANDARD = [0.22, 1, 0.36, 1] as const

export const TRANSITION_SUGGESTIONS = {
  duration: 0.18,
  ease: EASE_STANDARD,
}

/** A control taking another's place: small, quick, no bounce. */
export const TRANSITION_POP = {
  duration: 0.14,
  ease: EASE_STANDARD,
}

// Mirrors --ease-exit and --duration-hover: dismissals leave quickly.
export const TRANSITION_EXIT = {
  duration: 0.12,
  ease: [0.4, 0, 1, 1] as const,
}
