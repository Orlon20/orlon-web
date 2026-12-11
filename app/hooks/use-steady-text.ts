"use client"

import { nextLength, wordEnd } from "@/lib/chat/steady-text"
import { useEffect, useRef, useState } from "react"

/** Thirty small steps a second read as flowing and leave time to draw them. */
const STEP_MS = 30

const still = () =>
  document.hidden ||
  document.documentElement.dataset.reduceMotion === "on" ||
  window.matchMedia("(prefers-reduced-motion: reduce)").matches

/**
 * The part of a reply to show right now. While `streaming`, text is written
 * out at an even pace; a finished or reopened reply is shown whole. `writing`
 * stays true until the last word is on screen.
 */
export function useSteadyText(text: string, streaming: boolean) {
  const [length, setLength] = useState(() => (streaming ? 0 : text.length))
  const [paced, setPaced] = useState(streaming)
  if (streaming && !paced) {
    // A retry writes into the same message: start again from its beginning.
    setPaced(true)
    setLength(0)
  }
  const latest = useRef({ text, streaming, length })
  useEffect(() => {
    latest.current = { text, streaming, length }
  })

  const behind = paced && length < text.length
  useEffect(() => {
    if (!behind) return
    let frame = 0
    let last = performance.now()
    const step = (now: number) => {
      // It runs until everything is shown *and* React has drawn that (then
      // `behind` ends it). Stopping here instead could miss text that arrived
      // in the same moment, and leave the reply frozen.
      frame = requestAnimationFrame(step)
      if (now - last < STEP_MS) return
      const { text, streaming, length } = latest.current
      const next = still()
        ? text.length
        : nextLength(text, length, Math.max(0, now - last), !streaming)
      if (next > length) {
        last = now
        latest.current.length = next
        setLength(next)
      }
    }
    // Frames stop in a background tab; finish there instead of freezing.
    const onHide = () => {
      if (document.hidden) setLength(latest.current.text.length)
    }
    frame = requestAnimationFrame(step)
    document.addEventListener("visibilitychange", onHide)
    if (document.hidden) onHide()
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener("visibilitychange", onHide)
    }
  }, [behind])

  const writing = paced && (streaming || length < text.length)
  // The first word never waits for a frame.
  const shown = paced
    ? text.slice(0, Math.max(length, wordEnd(text, 0)))
    : text
  return { shown, writing }
}
