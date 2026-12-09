"use client"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { Loader2 } from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"
import {
  buildFrameDocument,
  FRAME_MESSAGES,
  FRAME_LIMITS,
  readFrameMessage,
  readThemeVars,
} from "./frame"

/**
 * An Adaptive UI answer: generated HTML, CSS and JavaScript, sealed in an
 * iframe.
 *
 * The frame is `sandbox="allow-scripts"` and nothing else. Without
 * `allow-same-origin` the document gets an opaque origin, so it cannot read
 * this page's cookies, storage, or DOM, and it cannot navigate the app. It also
 * carries a Content-Security-Policy with no network access, so generated code
 * cannot phone home.
 *
 * The only channel out is `postMessage`, and every message is validated before
 * the app acts on it: the frame can ask to be taller, and it can offer a
 * follow-up question the person may send.
 */
export function AdaptiveFrame({
  html,
  css,
  js,
  streaming = false,
  onPrompt,
  className,
  label,
  framed = false,
  fill = false,
}: {
  html: string
  css?: string
  js?: string
  /** While the answer is still arriving, the frame is not mounted yet. */
  streaming?: boolean
  /** Called when the person sends a follow-up from inside the frame. */
  onPrompt?: (text: string) => void
  className?: string
  label?: string
  /** Whether the frame draws its own outer card border. */
  framed?: boolean
  /** A whole page: fill the container like a browser window (Canvas pane). */
  fill?: boolean
}) {
  const host = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState<number>(FRAME_LIMITS.minHeight)
  const [ready, setReady] = useState(false)
  const [pending, setPending] = useState<{ document: string; text: string } | null>(null)

  // Read initial theme tokens and keep them in sync when the user switches
  // themes without reloading the iframe.
  const [initialThemeVars] = useState(() => readThemeVars(null))

  useEffect(() => {
    if (streaming) return
    const syncTheme = () => {
      const updated = readThemeVars(host.current)
      if (!updated) return
      frame.current?.contentWindow?.postMessage(
        { type: "adaptive-ui:theme", themeVars: updated },
        "*"
      )
    }
    syncTheme()
    const observer = new MutationObserver(syncTheme)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme", "style"],
    })
    if (document.body) {
      observer.observe(document.body, {
        attributes: true,
        attributeFilter: ["class", "data-theme", "style"],
      })
    }
    return () => observer.disconnect()
  }, [streaming, ready])

  // Too large a document is refused before it reaches the frame.
  const tooLarge =
    html.length + (css?.length ?? 0) + (js?.length ?? 0) >
    FRAME_LIMITS.maxDocumentChars
  const documentSrc = useMemo(
    () => streaming || tooLarge ? "" : buildFrameDocument({ html, css, js, themeVars: initialThemeVars, fill }),
    [html, css, js, initialThemeVars, streaming, tooLarge, fill]
  )
  const pendingText = onPrompt && pending?.document === documentSrc ? pending.text : null

  useEffect(() => {
    if (streaming || tooLarge) return
    const onMessage = (event: MessageEvent) => {
      // Only the frame in this component may talk to us.
      const source = frame.current?.contentWindow
      if (!source || event.source !== source) return
      const message = readFrameMessage(event.data, event.origin)
      if (!message) return
      if (message.type === FRAME_MESSAGES.resize) setHeight(message.height)
      else if (message.type === FRAME_MESSAGES.ready) setReady(true)
      else if (message.type === FRAME_MESSAGES.prompt && onPrompt) {
        setPending((current) =>
          current?.document === documentSrc
            ? current
            : { document: documentSrc, text: message.text }
        )
      }
    }
    window.addEventListener("message", onMessage)
    return () => window.removeEventListener("message", onMessage)
  }, [documentSrc, onPrompt, streaming, tooLarge])

  if (streaming) {
    return (
      <div
        className={cn(
          "bg-card/40 text-muted-foreground my-3 flex h-24 items-center justify-center gap-2 rounded-2xl text-sm",
          className
        )}
        aria-busy="true"
      >
        <Loader2 className="size-4 animate-spin" strokeWidth={2} />
        <span className="shimmer-text">Building interactive answer</span>
      </div>
    )
  }

  if (tooLarge) {
    return (
      <p className="text-muted-foreground text-[13px] leading-6">
        This interactive answer was too large to show. Ask again and I’ll keep
        it simpler.
      </p>
    )
  }

  return (
    <div ref={host} className={cn("relative w-full overflow-hidden", fill && "h-full", className)}>
      <iframe
        ref={frame}
        title={label ?? "Interactive answer"}
        // allow-scripts only: no same-origin, so the frame has an opaque origin
        // and cannot reach this document, its cookies or its storage.
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        loading="lazy"
        srcDoc={documentSrc}
        onLoad={() => setReady(true)}
        style={{
          height: fill ? "100%" : `${height}px`,
          colorScheme: "normal",
          backgroundColor: "transparent",
        }}
        className={cn(
          "block w-full bg-transparent transition-opacity duration-200",
          framed && "border-border/65 rounded-xl border",
          // Until the frame reports its height there is a placeholder the same
          // size, so the conversation never jumps.
          !ready && "opacity-0"
        )}
      />
      {pendingText && (
        <div className="bg-card border-border/65 mt-3 space-y-2 rounded-xl border p-3">
          <p className="text-sm font-medium">Send this follow-up?</p>
          <p className="text-muted-foreground max-h-28 overflow-y-auto text-sm break-words whitespace-pre-wrap">{pendingText}</p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" size="sm" variant="ghost" onClick={() => setPending(null)}>
              Dismiss
            </Button>
            <Button type="button" size="sm" onClick={() => {
              setPending(null)
              onPrompt?.(pendingText)
            }}>
              Send to Chat
            </Button>
          </div>
        </div>
      )}
      {!ready && (
        <div
          aria-hidden
          // Never takes a click: the frame underneath must be usable the moment
          // it paints, not after the placeholder is removed.
          className={cn(
            "bg-card/30 pointer-events-none absolute inset-x-0 top-0 flex items-center justify-center gap-2 rounded-xl text-xs text-muted-foreground",
            framed && "border-border/65 border"
          )}
          style={{ height: fill ? "100%" : `${height}px` }}
        >
          <Loader2 className="size-3.5 animate-spin opacity-60" strokeWidth={2} />
        </div>
      )}
    </div>
  )
}
