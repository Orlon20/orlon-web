"use client"

import { quoteToComposer, submitToChat } from "@/lib/orlon-ui/actions"
import { Quote, Sparkles } from "lucide-react"
import { useEffect, useRef, useState } from "react"

type SelectionState = {
  text: string
  top: number
  left: number
  placeBelow: boolean
}

function formatQuote(text: string) {
  const normalized = text.replace(/\n{3,}/g, "\n\n").trim()
  const quoted = normalized
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n")
  return `${quoted}\n\n`
}

/**
 * Floating action pill when the user highlights text inside an assistant reply.
 * Offers "Ask about this" (quotes into composer) and "Explain" (sends directly).
 */
export function SelectionQuote() {
  const [selection, setSelection] = useState<SelectionState | null>(null)
  const pillRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const readSelection = () => {
      const sel = window.getSelection()
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
        setSelection(null)
        return
      }

      const text = sel.toString().trim()
      if (text.length < 3 || text.length > 600) {
        setSelection(null)
        return
      }

      const range = sel.getRangeAt(0)
      const container =
        range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
          ? (range.commonAncestorContainer as Element)
          : range.commonAncestorContainer.parentElement
      if (!container?.closest(".orlon-answer")) {
        setSelection(null)
        return
      }

      const rect = range.getBoundingClientRect()
      if (rect.width === 0 && rect.height === 0) {
        setSelection(null)
        return
      }

      const centerX = rect.left + rect.width / 2
      const clampedLeft = Math.max(
        110,
        Math.min(window.innerWidth - 110, centerX)
      )
      const placeBelow = rect.top < 72
      const top = placeBelow ? rect.bottom + 8 : rect.top - 8

      setSelection({ text, top, left: clampedLeft, placeBelow })
    }

    const onMouseUp = () => {
      requestAnimationFrame(readSelection)
    }

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.shiftKey) requestAnimationFrame(readSelection)
    }

    const onSelectionChange = () => {
      const sel = window.getSelection()
      if (!sel || sel.isCollapsed) setSelection(null)
    }

    const onMouseDown = (e: MouseEvent) => {
      if (pillRef.current?.contains(e.target as Node)) return
      const sel = window.getSelection()
      if (!sel || sel.isCollapsed) setSelection(null)
    }

    const onScroll = () => {
      setSelection(null)
    }

    document.addEventListener("mouseup", onMouseUp)
    document.addEventListener("keyup", onKeyUp)
    document.addEventListener("selectionchange", onSelectionChange)
    document.addEventListener("mousedown", onMouseDown)
    window.addEventListener("scroll", onScroll, true)
    return () => {
      document.removeEventListener("mouseup", onMouseUp)
      document.removeEventListener("keyup", onKeyUp)
      document.removeEventListener("selectionchange", onSelectionChange)
      document.removeEventListener("mousedown", onMouseDown)
      window.removeEventListener("scroll", onScroll, true)
    }
  }, [])

  if (!selection) return null

  const clear = () => {
    window.getSelection()?.removeAllRanges()
    setSelection(null)
  }

  return (
    <div
      ref={pillRef}
      role="toolbar"
      aria-label="Selection actions"
      onMouseDown={(e) => e.preventDefault()}
      style={{
        top: selection.top,
        left: selection.left,
        transform:
          selection.placeBelow
            ? "translate(-50%, 0)"
            : "translate(-50%, -100%)",
      }}
      className="border-border/70 bg-popover text-popover-foreground animate-in fade-in-0 zoom-in-95 fixed z-(--z-popover) flex items-center gap-0.5 rounded-full border p-1 shadow-[0_8px_24px_rgba(0,0,0,0.28)] duration-150"
    >
      <button
        type="button"
        onClick={() => {
          quoteToComposer(formatQuote(selection.text))
          clear()
        }}
        className="hover:bg-accent focus-visible:ring-ring inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition-colors outline-none focus-visible:ring-[2px] pointer-coarse:h-11"
      >
        <Quote className="text-muted-foreground size-3.5" strokeWidth={1.8} />
        Ask about this
      </button>
      <span aria-hidden className="bg-border/60 h-3.5 w-px" />
      <button
        type="button"
        onClick={() => {
          void submitToChat(
            `Explain this part clearly:\n\n${formatQuote(selection.text).trim()}`
          )
          clear()
        }}
        className="hover:bg-accent focus-visible:ring-ring inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition-colors outline-none focus-visible:ring-[2px] pointer-coarse:h-11"
      >
        <Sparkles className="text-muted-foreground size-3.5" strokeWidth={1.8} />
        Explain
      </button>
    </div>
  )
}
