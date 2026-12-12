import { useEffect } from "react"

/** True when the event target is a place the user is typing. Global
 *  shortcuts must not fire there: ⌘B in a rich editor is bold, ⌘/ in a
 *  form field is often a comment toggle, ⌘⇧U inserts a unicode value. */
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  const tag = target.tagName
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT"
}

export function useKeyShortcut(
  keyCombo: (e: KeyboardEvent) => boolean,
  action: () => void
) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return
      if (keyCombo(e)) {
        e.preventDefault()
        action()
      }
    }

    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [keyCombo, action])
}
