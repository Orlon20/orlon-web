/**
 * Copy text in both secure and plain-HTTP contexts. The async Clipboard API
 * is unavailable on http origins and in some embedded browsers, so a
 * same-gesture textarea fallback keeps copy buttons working there too.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard?.writeText &&
      (typeof window === "undefined" || window.isSecureContext)
    ) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Fall through to the legacy path.
  }

  if (typeof document === "undefined") return false
  const previous = document.activeElement as HTMLElement | null
  const area = document.createElement("textarea")
  area.value = text
  area.setAttribute("readonly", "")
  area.setAttribute("aria-hidden", "true")
  Object.assign(area.style, {
    position: "fixed",
    top: "0",
    left: "-9999px",
    opacity: "0",
    pointerEvents: "none",
  })

  try {
    document.body.appendChild(area)
    area.focus({ preventScroll: true })
    area.select()
    area.setSelectionRange(0, area.value.length)
    const copied = document.execCommand("copy")
    area.remove()
    previous?.focus?.({ preventScroll: true })
    return copied
  } catch {
    area.remove()
    previous?.focus?.({ preventScroll: true })
    return false
  }
}
