import { useCallback, useRef } from "react"

/**
 * Radix menus return focus to their trigger on close. That is right for
 * keyboard users, but after a mouse/touch interaction it paints the focus ring
 * and re-opens the trigger's tooltip. Spread `triggerProps` on the trigger and
 * pass `onCloseAutoFocus` to the menu content.
 */
export function useMenuFocusReturn() {
  const openedByPointer = useRef(false)

  const onPointerDown = useCallback(() => {
    openedByPointer.current = true
  }, [])

  const onKeyDown = useCallback((event: React.KeyboardEvent) => {
    if (
      event.key === "Enter" ||
      event.key === " " ||
      event.key === "ArrowDown"
    ) {
      openedByPointer.current = false
    }
  }, [])

  const onCloseAutoFocus = useCallback((event: Event) => {
    if (openedByPointer.current) event.preventDefault()
    openedByPointer.current = false
  }, [])

  return { triggerProps: { onPointerDown, onKeyDown }, onCloseAutoFocus }
}
