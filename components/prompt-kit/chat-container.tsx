"use client"

import { cn } from "@/lib/utils"
import { useEffect } from "react"
import { StickToBottom, useStickToBottomContext, type StickToBottomContext } from "use-stick-to-bottom"

export type ChatContainerRootProps = {
  children: React.ReactNode
  className?: string
  contextRef?: React.Ref<StickToBottomContext>
} & React.HTMLAttributes<HTMLDivElement>

export type ChatContainerContentProps = {
  children: React.ReactNode
  className?: string
} & React.HTMLAttributes<HTMLDivElement>

export type ChatContainerScrollAnchorProps = {
  className?: string
  ref?: React.RefObject<HTMLDivElement>
} & React.HTMLAttributes<HTMLDivElement>

/**
 * Keeps a streaming reply pinned in the same frame it grows.
 *
 * use-stick-to-bottom applies even its "instant" scroll inside
 * requestAnimationFrame, so when a large piece arrives at once (a table row,
 * a finished paragraph, a card) the new text paints for one frame below the
 * fold, under the composer, and then the view jumps. Measured on a phone:
 * single-frame overshoots of up to 234px while a reply streamed. A
 * ResizeObserver callback runs after layout and before paint, so correcting
 * there lands in the same frame. It only acts while the view is following
 * the bottom, and never while the person is selecting text.
 */
function SameFramePin() {
  const { contentRef, state } = useStickToBottomContext()
  useEffect(() => {
    const content = contentRef.current
    if (!content || typeof ResizeObserver === "undefined") return
    let last = content.getBoundingClientRect().height
    const observer = new ResizeObserver(([entry]) => {
      const height = entry.contentRect.height
      const grew = height > last
      last = height
      if (!grew || !state.isAtBottom || state.escapedFromLock) return
      const selection = window.getSelection()
      if (selection && !selection.isCollapsed) return
      // The library's own setter, so it knows this scroll was not the person's.
      state.scrollTop = state.calculatedTargetScrollTop
    })
    observer.observe(content)
    return () => observer.disconnect()
  }, [contentRef, state])
  return null
}

function ChatContainerRoot({
  children,
  className,
  ...props
}: ChatContainerRootProps) {
  return (
    <StickToBottom
      className={cn(
        "chat-scrollbar-hidden flex overflow-hidden [overflow-anchor:none]",
        className
      )}
      // Content that grows after a send (an optimistic bubble or a streaming
      // reply) must keep the view pinned to the bottom immediately. Animating
      // the resize makes the conversation drift up and then chase down again.
      resize="instant"
      damping={0.9}
      stiffness={0.1}
      mass={0.8}
      initial="instant"
      role="log"
      aria-live="off"
      aria-atomic="false"
      {...props}
    >
      <SameFramePin />
      {children}
    </StickToBottom>
  )
}

function ChatContainerContent({
  children,
  className,
  ...props
}: ChatContainerContentProps) {
  return (
    <StickToBottom.Content
      className={cn("flex w-full flex-col [overflow-anchor:none]", className)}
      {...props}
    >
      {children}
    </StickToBottom.Content>
  )
}

function ChatContainerScrollAnchor({
  className,
  ...props
}: ChatContainerScrollAnchorProps) {
  return (
    <div
      className={cn("h-px w-full shrink-0 scroll-mt-4", className)}
      aria-hidden="true"
      {...props}
    />
  )
}

export { ChatContainerRoot, ChatContainerContent, ChatContainerScrollAnchor }
