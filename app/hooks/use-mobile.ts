import * as React from "react"

const MOBILE_BREAKPOINT = 768

const query = `(max-width: ${MOBILE_BREAKPOINT - 1}px)`

function subscribe(callback: () => void) {
  const mql = window.matchMedia(query)
  mql.addEventListener("change", callback)
  return () => mql.removeEventListener("change", callback)
}

/**
 * True below the mobile breakpoint. Initialised synchronously from
 * `matchMedia` on the client so the first paint already has the right
 * layout — starting at `undefined`→`false` flashed the desktop layout for
 * one frame on every phone (30+ consumers). The server snapshot stays
 * `false` (desktop), matching the previous hydration behaviour.
 */
export function useIsMobile() {
  return React.useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false
  )
}
