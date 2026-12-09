/**
 * Whether a keystroke made outside any text field should be redirected to
 * the composer, so typing after clicking into a reply is never lost. Only
 * plain printable characters qualify: shortcuts, navigation keys, space and
 * Enter (which activate buttons) are left to whatever has focus, and nothing
 * is taken while a dialog or menu is open.
 */
export function shouldRedirectToComposer(event: {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
  isComposing?: boolean
  defaultPrevented?: boolean
  target: EventTarget | null
}): boolean {
  if (event.defaultPrevented || event.isComposing) return false
  if (event.ctrlKey || event.metaKey || event.altKey) return false
  if (event.key.length !== 1 || event.key === " ") return false
  const target = event.target as Element | null
  if (
    target &&
    typeof target.closest === "function" &&
    target.closest(
      "input, textarea, select, [contenteditable=''], [contenteditable='true'], [role='dialog'], [role='menu'], [role='listbox'], [role='combobox'], [data-no-type-anywhere]"
    )
  )
    return false
  return true
}
