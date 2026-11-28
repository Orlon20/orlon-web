"use client"

import { useEffect, useState, type RefObject } from "react"

/**
 * Which ends of a horizontal scroller still have content past them, so an
 * edge fade appears only where there is more to see.
 */
export function useScrollEdges(
  ref: RefObject<HTMLElement | null>,
  deps: readonly unknown[] = []
) {
  const [edges, setEdges] = useState({ start: false, end: false })

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => {
      const start = el.scrollLeft > 2
      const end = el.scrollLeft + el.clientWidth < el.scrollWidth - 2
      setEdges((prev) =>
        prev.start === start && prev.end === end ? prev : { start, end }
      )
    }
    update()
    el.addEventListener("scroll", update, { passive: true })
    // The row keeps its size while its content changes (fonts loading,
    // pills swapping), so the children are watched as well.
    const observer = new ResizeObserver(update)
    const watch = () => {
      observer.disconnect()
      observer.observe(el)
      for (const child of Array.from(el.children)) observer.observe(child)
    }
    watch()
    const mutations = new MutationObserver(() => {
      watch()
      update()
    })
    mutations.observe(el, { childList: true })
    void document.fonts?.ready.then(update)
    return () => {
      el.removeEventListener("scroll", update)
      observer.disconnect()
      mutations.disconnect()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- caller-provided
  }, deps)

  return edges
}

/** Mask for the edges that have more content; `size` is the fade length. */
export function edgeMask(
  edges: { start: boolean; end: boolean },
  size = "2.5rem"
) {
  const from = edges.start ? `transparent, #000 ${size}` : "#000"
  const to = edges.end ? `#000 calc(100% - ${size}), transparent` : "#000"
  if (!edges.start && !edges.end) return undefined
  return `linear-gradient(to right, ${from}, ${to})`
}
