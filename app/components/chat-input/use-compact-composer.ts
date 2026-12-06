"use client"

import { useEffect, useState, type RefObject } from "react"

/**
 * Whether the composer can rest as one row.
 *
 * The field grows with its content, so its rendered height is the signal: a
 * single line is the floor (line height plus padding, or the min height),
 * and anything taller means the text wrapped. Measuring here instead of
 * latching on a value length means the composer also returns to one row when
 * the text is shortened or the panel gets wider.
 */
export function useCompactComposer(
  value: string,
  textarea: RefObject<HTMLTextAreaElement | null>,
  enabled: boolean
) {
  const [wrapped, setWrapped] = useState(false)

  useEffect(() => {
    if (!enabled) return
    const field = textarea.current
    if (!field) return

    const measure = () => {
      if (value.includes("\n")) {
        setWrapped(true)
        return
      }
      const styles = getComputedStyle(field)
      const lineHeight = parseFloat(styles.lineHeight) || 0
      const padding =
        (parseFloat(styles.paddingTop) || 0) +
        (parseFloat(styles.paddingBottom) || 0)
      const minHeight = parseFloat(styles.minHeight) || 0
      const singleLine = Math.max(minHeight, lineHeight + padding)
      setWrapped(
        value.trim().length > 0 && field.clientHeight > Math.ceil(singleLine) + 2
      )
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(field)
    return () => observer.disconnect()
  }, [enabled, textarea, value])

  return enabled && !wrapped
}
