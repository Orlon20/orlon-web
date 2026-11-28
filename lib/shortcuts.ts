/**
 * Keyboard shortcut labels in the reader's platform convention:
 * "⌘⇧U" on Apple devices, "Ctrl+Shift+U" elsewhere.
 * Only call from client-rendered UI (tooltips mount after hydration).
 */
export function isApplePlatform(): boolean {
  if (typeof navigator === "undefined") return false
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } })
      .userAgentData?.platform ||
    navigator.platform ||
    navigator.userAgent
  return /mac|iphone|ipad|ipod/i.test(platform)
}

type Key = "mod" | "shift" | string

export function shortcutLabel(keys: Key[]): string {
  const apple = isApplePlatform()
  const parts = keys.map((key) => {
    if (key === "mod") return apple ? "⌘" : "Ctrl"
    if (key === "shift") return apple ? "⇧" : "Shift"
    return key.toUpperCase()
  })
  return apple ? parts.join("") : parts.join("+")
}
