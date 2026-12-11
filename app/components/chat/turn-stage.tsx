"use client"

import { useCallback, useEffect, useLayoutEffect, useRef } from "react"
import { useStickToBottomContext } from "use-stick-to-bottom"

const GLIDE_MS = 460
const MAX_STEP_MS = 34
/** A long message keeps at most this share of the view; the reply gets the rest. */
const MESSAGE_SHARE = 0.4

const prefersStill = () =>
  document.hidden ||
  document.documentElement.dataset.reduceMotion === "on" ||
  window.matchMedia("(prefers-reduced-motion: reduce)").matches

const easeOut = (t: number) => 1 - (1 - t) ** 4

/**
 * Gives each new turn a clear stage: the sent message glides to the top and
 * the reply is written into the open space below it. Nothing scrolls while it
 * is being read, until the reply is longer than the view; from there the
 * conversation follows it as before.
 *
 * The space is the content's own minimum height, so no message is wrapped or
 * remounted for it, and it is never added to a chat that was only opened.
 */
export function TurnStage({
  turn,
  onGlide,
}: {
  /** How many messages the person has sent here; null for a chat just opened. */
  turn: number | null
  onGlide: (gliding: boolean) => void
}) {
  const { contentRef, scrollRef, state, scrollToBottom, stopScroll } =
    useStickToBottomContext()
  const shown = useRef(turn)
  const stop = useRef<(() => void) | null>(null)

  const setStage = useCallback(() => {
    const content = contentRef.current
    const scroller = scrollRef.current
    if (!content || !scroller) return
    const sent = content.querySelectorAll<HTMLElement>("[data-sent-message]")
    const last = sent[sent.length - 1]
    if (turn === null || !last) {
      content.style.minHeight = ""
      return
    }
    const view = scroller.clientHeight
    const inset = parseFloat(getComputedStyle(content).paddingTop) || 0
    const top =
      last.getBoundingClientRect().top - content.getBoundingClientRect().top
    const hidden = Math.max(0, last.offsetHeight - view * MESSAGE_SHARE)
    content.style.minHeight = `${Math.round(top - inset + hidden + view)}px`
  }, [contentRef, scrollRef, turn])

  useLayoutEffect(() => {
    const scroller = scrollRef.current
    const before = shown.current
    shown.current = turn
    const from = scroller?.scrollTop ?? 0
    setStage()
    if (!scroller || turn === null || before === turn) return
    const to = scroller.scrollHeight - scroller.clientHeight
    if (to - from < 2 || prefersStill()) {
      void scrollToBottom("instant")
      return
    }

    // The library would jump to the end in the next frame, so it is let go
    // for the length of the glide and takes over again when it lands.
    stopScroll()
    onGlide(true)
    let frame = 0
    // Moved on by frames drawn, not by the clock: sending keeps the page busy
    // for a moment, and a late frame should pause the glide, not skip it.
    let played = 0
    let last = 0
    const land = (follow: boolean) => {
      cancelAnimationFrame(frame)
      scroller.removeEventListener("wheel", leave)
      scroller.removeEventListener("touchstart", leave)
      stop.current = null
      onGlide(false)
      if (follow) void scrollToBottom("instant")
    }
    // Anyone who scrolls during the glide is in charge.
    const leave = () => land(false)
    const step = (now: number) => {
      played += last ? Math.min(MAX_STEP_MS, now - last) : 0
      last = now
      const t = Math.min(1, played / GLIDE_MS)
      const end = scroller.scrollHeight - scroller.clientHeight
      state.scrollTop = from + (end - from) * easeOut(t)
      if (t < 1) frame = requestAnimationFrame(step)
      else land(true)
    }
    scroller.addEventListener("wheel", leave, { passive: true })
    scroller.addEventListener("touchstart", leave, { passive: true })
    frame = requestAnimationFrame(step)
    stop.current = leave
  }, [onGlide, scrollRef, scrollToBottom, setStage, state, stopScroll, turn])

  useEffect(() => () => stop.current?.(), [])

  // The view changes size with the window, the keyboard and the composer.
  useEffect(() => {
    const scroller = scrollRef.current
    if (!scroller || typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(setStage)
    observer.observe(scroller)
    return () => observer.disconnect()
  }, [scrollRef, setStage])

  return null
}
