"use client"

import { useEffect, useState, type RefObject } from "react"

export function useCompactComposer(
  value: string,
  textarea: RefObject<HTMLTextAreaElement | null>,
  enabled: boolean
) {
  const [wrappedAt, setWrappedAt] = useState<number | null>(null)
  const shortEnough = wrappedAt === null || !value || value.length < wrappedAt - 4
  if (wrappedAt !== null && shortEnough) setWrappedAt(null)
  const compact = enabled && shortEnough && !value.includes("\n")

  useEffect(() => {
    const field = textarea.current
    if (!compact || !field || !value) return

    const observer = new ResizeObserver(() => {
      const { lineHeight, paddingTop, paddingBottom } = getComputedStyle(field)
      const singleLine = parseFloat(lineHeight) + parseFloat(paddingTop) + parseFloat(paddingBottom)
      if (field.scrollHeight > Math.ceil(singleLine) + 2) setWrappedAt(value.length)
    })
    observer.observe(field)
    return () => observer.disconnect()
  }, [compact, textarea, value])

  return compact
}
