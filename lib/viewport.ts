/**
 * One place that knows how much screen the app really has.
 *
 * - `--app-height` / `--app-top` on <html>: the visible viewport (Visual
 *   Viewport API). The app shell is pinned to them, so the composer sits
 *   directly above the on-screen keyboard. Android Chromium browsers (Chrome,
 *   Brave, Samsung Internet) also resize the layout because of the
 *   `interactive-widget=resizes-content` viewport setting; iOS Safari does not,
 *   and pans instead, which `--app-top` follows. Nothing adds a keyboard
 *   offset on top of this, so compensation never happens twice.
 * - `data-keyboard="open"` on <html> while a touch keyboard is (about to be)
 *   up. It is set on focus, before the keyboard animates, so layouts can
 *   react in the same frame instead of jumping, and cleared when the keyboard
 *   goes away, including Android's back gesture, which hides the keyboard
 *   without blurring the field.
 *
 * No timers and no device-specific heights: keyboard presence is "a text
 * field is focused on a touch screen and the viewport shrank noticeably
 * from its full height for this width".
 */

const EDITABLE =
  'textarea, [contenteditable=""], [contenteditable="true"], input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="range"]):not([type="color"]):not([type="file"]):not([type="image"])'

/** The viewport has to lose this much height before it counts as a keyboard. */
export const KEYBOARD_MIN_PX = 120

export function isEditable(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement) || !el.matches(EDITABLE)) return false
  return (
    !(el as HTMLInputElement).readOnly && !(el as HTMLInputElement).disabled
  )
}

export const isTouchUI = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(hover: none) and (pointer: coarse)").matches

/** Blurs a focused text field so the touch keyboard closes. */
export function dismissKeyboard(except?: Element | null) {
  const active = document.activeElement
  if (isEditable(active) && !(except && except.contains(active))) active.blur()
}

/** Blurs only the composer (or another explicit field), never a menu search. */
export function dismissKeyboardWithin(target?: Element | null) {
  const active = document.activeElement
  if (!isEditable(active)) return
  if (target && target !== active && !target.contains(active)) return
  active.blur()
}

export type KeyboardState = "closed" | "opening" | "open" | "closing"

/**
 * The pure part of the state machine, so it can be tested without a browser.
 * `shrunk` is whether the viewport is currently well below its full height.
 */
export function nextKeyboardState(
  state: KeyboardState,
  event:
    | { type: "focus"; editable: boolean; touch: boolean }
    | { type: "tap-focused"; touch: boolean }
    | { type: "blur"; shrunk: boolean; editableFocused: boolean }
    | { type: "resize"; shrunk: boolean; editableFocused: boolean; settled?: boolean }
): KeyboardState {
  switch (event.type) {
    case "focus":
      if (!event.editable) return "closed"
      if (!event.touch) return "closed"
      return state === "open" ? "open" : "opening"
    case "tap-focused":
      if (!event.touch) return state
      if (state === "closed" || state === "closing") return "opening"
      return state
    case "blur":
      if (event.editableFocused) return state
      // Wait until the visual viewport has actually grown back so menus and
      // composer chrome cannot flash while the native keyboard is leaving.
      return (state === "open" || state === "opening") && event.shrunk
        ? "closing"
        : "closed"
    case "resize":
      if (event.shrunk) {
        if (event.editableFocused) return "open"
        // A closing keyboard still occupies space for a few frames. Keep
        // the open phase until it has actually gone.
        return state === "closing"
          ? "closing"
          : state === "opening"
            ? "open"
            : state === "open"
              ? "open"
              : "closed"
      }
      // Growing back while still focused: the keyboard was dismissed
      // (Android back gesture). While still "opening" the keyboard simply
      // hasn't arrived yet, so wait for it.
      if (state === "closing") return event.settled === false ? "closing" : "closed"
      if (!event.editableFocused) return "closed"
      return state === "open" ? "closed" : state
  }
}

export function installViewport() {
  if (typeof window === "undefined") return () => {}
  const root = document.documentElement
  const vv = window.visualViewport
  let state: KeyboardState = "closed"
  let full = 0
  let fullWidth = 0
  let frame = 0

  const apply = (next: KeyboardState) => {
    state = next
    root.dataset.keyboardPhase = next
    if (next === "closed") delete root.dataset.keyboard
    else root.dataset.keyboard = "open"
  }
  const shrunkNow = () => {
    const height = vv ? vv.height : window.innerHeight
    return full > 0 && full - height > KEYBOARD_MIN_PX
  }

  const measure = () => {
    frame = 0
    // Pinch-zoom also shrinks the visual viewport; it is not a keyboard and
    // should never resize the app.
    if (vv && vv.scale > 1.01) return
    const height = vv ? vv.height : window.innerHeight
    const width = vv ? vv.width : window.innerWidth
    const top = vv ? vv.offsetTop : 0
    // A new width (rotation, window resize) starts a new full height.
    if (Math.abs(width - fullWidth) > 1) {
      fullWidth = width
      full = height
    }
    full = Math.max(full, height)
    root.style.setProperty("--app-height", `${Math.round(height)}px`)
    root.style.setProperty("--app-top", `${Math.round(top)}px`)
    apply(
      nextKeyboardState(state, {
        type: "resize",
        shrunk: full - height > KEYBOARD_MIN_PX,
        settled: full - height <= 24,
        editableFocused: isTouchUI() && isEditable(document.activeElement),
      })
    )
  }
  const schedule = () => {
    // Coalesce resize/scroll storms (keyboard animation, pinch zoom) into one
    // measure per frame instead of a synchronous layout read per event.
    if (frame) return
    frame = requestAnimationFrame(measure)
  }

  const onFocusIn = (e: FocusEvent) =>
    apply(
      nextKeyboardState(state, {
        type: "focus",
        editable: isEditable(e.target as Element),
        touch: isTouchUI(),
      })
    )
  const onFocusOut = (e: FocusEvent) => {
    if (isEditable(e.relatedTarget as Element | null)) return
    apply(
      nextKeyboardState(state, {
        type: "blur",
        shrunk: shrunkNow(),
        editableFocused: false,
      })
    )
  }
  // Tapping a field that is still focused re-opens a dismissed keyboard,
  // and no focus event fires for it.
  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType !== "touch") return
    const target = e.target as Element
    if (
      isEditable(document.activeElement) &&
      document.activeElement.contains(target)
    )
      apply(nextKeyboardState(state, { type: "tap-focused", touch: true }))
  }

  measure()
  vv?.addEventListener("resize", schedule)
  vv?.addEventListener("scroll", schedule)
  window.addEventListener("resize", schedule)
  document.addEventListener("focusin", onFocusIn)
  document.addEventListener("focusout", onFocusOut)
  document.addEventListener("pointerdown", onPointerDown, { capture: true })
  return () => {
    cancelAnimationFrame(frame)
    vv?.removeEventListener("resize", schedule)
    vv?.removeEventListener("scroll", schedule)
    window.removeEventListener("resize", schedule)
    document.removeEventListener("focusin", onFocusIn)
    document.removeEventListener("focusout", onFocusOut)
    document.removeEventListener("pointerdown", onPointerDown, {
      capture: true,
    })
    root.style.removeProperty("--app-height")
    root.style.removeProperty("--app-top")
    delete root.dataset.keyboard
    delete root.dataset.keyboardPhase
  }
}
