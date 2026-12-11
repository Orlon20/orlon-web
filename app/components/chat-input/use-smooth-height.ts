"use client"

import { useEffect, type RefObject } from "react"

const DURATION = 200
const EASING = "cubic-bezier(0.22, 1, 0.36, 1)"

/**
 * The composer grows and shrinks smoothly when a line is added or it changes
 * between one row and two, instead of snapping. Its controls fade in at their
 * new place, so nothing is seen sliding through the edge. Only with a mouse:
 * phones resize the page with the keyboard and keep that single movement.
 */
export function useSmoothHeight(surface: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = surface.current
    if (!element || typeof ResizeObserver === "undefined") return
    let height = element.offsetHeight
    let running: Animation | null = null
    const follow = () => {
      if (running) return
      const next = element.offsetHeight
      const from = height
      height = next
      if (
        Math.abs(next - from) < 4 ||
        document.documentElement.dataset.reduceMotion === "on" ||
        !window.matchMedia(
          "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)"
        ).matches
      )
        return
      running = element.animate(
        [{ height: `${from}px` }, { height: `${next}px` }],
        { duration: DURATION, easing: EASING }
      )
      element
        .querySelectorAll<HTMLElement>("[data-composer-control]")
        .forEach((control) =>
          control.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: DURATION,
            easing: "ease-out",
          })
        )
      // A first long line grows the field and then opens the second row; the
      // later change is picked up from where this one ends.
      running.onfinish = () => {
        running = null
        follow()
      }
    }
    const observer = new ResizeObserver(follow)
    observer.observe(element)
    return () => {
      observer.disconnect()
      if (running) running.onfinish = null
      running?.cancel()
    }
  }, [surface])
}
