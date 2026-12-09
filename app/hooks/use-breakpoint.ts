import * as React from "react"

/**
 * True when the viewport is below `breakpoint` px. Initialised synchronously
 * from `matchMedia` on the client so the first paint has the right layout —
 * starting at `undefined`→`false` flashed the desktop layout for one frame
 * on smaller viewports. The server snapshot stays `false`, matching the
 * previous hydration behaviour.
 */
export function useBreakpoint(breakpoint: number) {
  const query = `(max-width: ${breakpoint - 1}px)`

  const subscribe = React.useCallback(
    (callback: () => void) => {
      const mql = window.matchMedia(query)
      mql.addEventListener("change", callback)
      return () => mql.removeEventListener("change", callback)
    },
    [query]
  )

  const getSnapshot = React.useCallback(
    () => window.matchMedia(query).matches,
    [query]
  )

  return React.useSyncExternalStore(subscribe, getSnapshot, () => false)
}
