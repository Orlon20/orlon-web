import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { findInChat, FIND_IN_CHAT_EVENT } from "@/lib/chat-store/messages/find"
import type { Message } from "@ai-sdk/react"
import { ArrowDown, Search } from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"

const PAGE_SIZE = 30

export function FindInChat({ messages, onJump }: {
  messages: Message[]
  onJump: (id: string) => boolean
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [limit, setLimit] = useState(PAGE_SIZE)
  const opener = useRef<HTMLElement | null>(null)
  const target = useRef<string | null>(null)
  const matches = useMemo(() => open ? findInChat(messages, query) : [], [messages, open, query])

  useEffect(() => {
    const show = () => {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      target.current = null
      setQuery("")
      setLimit(PAGE_SIZE)
      setOpen(true)
    }
    const shortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.isComposing ||
          !(event.ctrlKey || event.metaKey) || !event.shiftKey || event.altKey ||
          event.key.toLowerCase() !== "f" || document.querySelector('[role="dialog"], [role="menu"]')) return
      event.preventDefault()
      show()
    }
    window.addEventListener(FIND_IN_CHAT_EVENT, show)
    window.addEventListener("keydown", shortcut)
    return () => {
      window.removeEventListener(FIND_IN_CHAT_EVENT, show)
      window.removeEventListener("keydown", shortcut)
    }
  }, [])

  const choose = (id: string) => {
    target.current = id
    setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        className="flex max-h-[min(36rem,calc(var(--app-height,100dvh)-2rem))] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          const selected = target.current
          target.current = null
          if (selected === null || !onJump(selected)) {
            opener.current?.focus({ preventScroll: true })
          }
        }}
      >
        <DialogHeader className="px-5 pt-5 pr-16 text-left">
          <DialogTitle>Find in conversation</DialogTitle>
          <DialogDescription className="sr-only">
            Search your messages and replies in this conversation.
          </DialogDescription>
        </DialogHeader>
        <form
          className="px-5 pt-4 pb-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (matches[0]) choose(matches[0].id)
          }}
        >
          <div className="relative">
            <Search aria-hidden className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <Input
              type="search"
              aria-label="Search messages in this conversation"
              placeholder="Search messages…"
              maxLength={240}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setLimit(PAGE_SIZE)
              }}
              className="pl-9"
            />
          </div>
        </form>
        <p role="status" className="text-muted-foreground px-5 pt-1 pb-3 text-xs">
          {query.trim()
            ? matches.length === 0 ? "No matching messages" : `${matches.length} matching ${matches.length === 1 ? "message" : "messages"}`
            : "Type a word or phrase to find it in this chat."}
        </p>
        {matches.length > 0 && (
          <div className="border-border/70 min-h-0 overflow-y-auto overscroll-contain border-t px-2 py-2">
            <ul>
              {matches.slice(0, limit).map((result) => (
                <li key={result.id}>
                  <button
                    type="button"
                    onClick={() => choose(result.id)}
                    className="hover:bg-accent focus-visible:ring-ring flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="text-muted-foreground block text-xs font-medium">
                        {result.role === "user" ? "You" : "Assistant"}
                      </span>
                      <span className="text-foreground mt-0.5 block text-sm break-words">
                        {result.before}<mark className="bg-primary/15 text-foreground rounded-sm font-semibold">{result.match}</mark>{result.after}
                      </span>
                    </span>
                    <ArrowDown aria-hidden className="text-muted-foreground size-4 shrink-0" strokeWidth={1.7} />
                  </button>
                </li>
              ))}
            </ul>
            {matches.length > limit && (
              <button
                type="button"
                className="text-foreground focus-visible:ring-ring hover:bg-accent min-h-11 w-full rounded-xl px-3 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-inset"
                onClick={() => setLimit((value) => value + PAGE_SIZE)}
              >
                Show more matches
              </button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
