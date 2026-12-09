"use client"

import { useEffect, useRef, useState, type RefObject } from "react"

let measureCtx: CanvasRenderingContext2D | null | undefined

function measureSingleLineWidth(text: string, font: string): number | null {
  if (typeof document === "undefined") return null
  if (measureCtx === undefined) {
    measureCtx = document.createElement("canvas").getContext("2d")
  }
  if (!measureCtx) return null
  measureCtx.font = font
  return measureCtx.measureText(text).width
}

/**
 * Whether the composer can rest as one row.
 *
 * The field grows with its content, so its rendered height is the signal: a
 * single line is the floor (line height plus padding, or the min height),
 * and anything taller means the text wrapped.
 *
 * Once the text wraps in the narrower compact grid column and expands into
 * the full-width two-row composer, the field widens — so the same text may fit
 * on one line there. Without hysteresis, ResizeObserver would shrink back to
 * compact, re-wrap, and oscillate endlessly. Track the compact inner width
 * before expanding and only return to compact when the text fits comfortably
 * inside that narrower width again.
 */
export function useCompactComposer(
  value: string,
  textarea: RefObject<HTMLTextAreaElement | null>,
  enabled: boolean
) {
  const [wrapped, setWrapped] = useState(false)
  const wrappedRef = useRef(false)
  const compactInnerWidthRef = useRef<number | null>(null)
  const wideClientWidthRef = useRef<number | null>(null)

  useEffect(() => {
    if (!enabled) return
    const field = textarea.current
    if (!field) return

    const measure = () => {
      if (value.includes("\n")) {
        if (!wrappedRef.current) {
          wrappedRef.current = true
          setWrapped(true)
        }
        return
      }
      if (value.trim().length === 0) {
        wideClientWidthRef.current = null
        if (wrappedRef.current) {
          wrappedRef.current = false
          setWrapped(false)
        }
        return
      }

      const styles = getComputedStyle(field)
      const hPad =
        (parseFloat(styles.paddingLeft) || 0) +
        (parseFloat(styles.paddingRight) || 0)

      if (!wrappedRef.current) {
        compactInnerWidthRef.current = Math.max(0, field.clientWidth - hPad)
        const lineHeight = parseFloat(styles.lineHeight) || 0
        const padding =
          (parseFloat(styles.paddingTop) || 0) +
          (parseFloat(styles.paddingBottom) || 0)
        const minHeight = parseFloat(styles.minHeight) || 0
        const singleLine = Math.max(minHeight, lineHeight + padding)
        if (field.clientHeight > Math.ceil(singleLine) + 2) {
          wrappedRef.current = true
          wideClientWidthRef.current = null
          setWrapped(true)
        }
        return
      }

      if (wideClientWidthRef.current === null) {
        wideClientWidthRef.current = field.clientWidth
      }
      const compactInner = compactInnerWidthRef.current
      if (compactInner === null) return

      const panelDelta = field.clientWidth - wideClientWidthRef.current
      const adjustedCompactInner = Math.max(0, compactInner + panelDelta)
      const textWidth = measureSingleLineWidth(value, styles.font)
      // Leave a 12px hysteresis buffer so boundary words never flap.
      if (textWidth !== null && textWidth < adjustedCompactInner - 12) {
        wrappedRef.current = false
        wideClientWidthRef.current = null
        setWrapped(false)
      }
    }

    const frame = requestAnimationFrame(measure)
    const observer = new ResizeObserver(measure)
    observer.observe(field)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [enabled, textarea, value])

  return enabled && !wrapped
}
