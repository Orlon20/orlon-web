import { useSyncExternalStore } from "react"

const query = "(prefers-reduced-motion: reduce)"

function subscribe(change: () => void) {
  const media = window.matchMedia(query)
  media.addEventListener("change", change)
  return () => media.removeEventListener("change", change)
}

// The sprite includes different SVG elements when animated. Start with the
// same still frame on the server and during hydration, then follow the OS.
export function useSystemReducedMotion() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => true)
}
