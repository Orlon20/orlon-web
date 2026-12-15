import { Command, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { findMessages, OPEN_CONVERSATION_FIND } from "@/lib/conversation-find"
import type { Message } from "@ai-sdk/react"
import { useEffect, useRef, useState } from "react"
import { useStickToBottomContext } from "use-stick-to-bottom"

export function ConversationFind({ messages }: { messages: Message[] }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const destination = useRef<string | null>(null)
  const { contentRef, stopScroll } = useStickToBottomContext()

  useEffect(() => {
    const show = () => {
      setQuery("")
      setOpen(true)
    }
    function shortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || !event.altKey ||
          !(event.ctrlKey || event.metaKey) || event.code !== "KeyF" ||
          document.querySelector('[role="dialog"]')) return
      event.preventDefault()
      show()
    }
    window.addEventListener(OPEN_CONVERSATION_FIND, show)
    window.addEventListener("keydown", shortcut)
    return () => {
      window.removeEventListener(OPEN_CONVERSATION_FIND, show)
      window.removeEventListener("keydown", shortcut)
    }
  }, [])

  function jump(event: Event) {
    const id = destination.current
    destination.current = null
    if (!id) return
    const node = contentRef.current?.querySelector<HTMLElement>(
      `[data-chat-message="${CSS.escape(id)}"]`
    )
    if (!node) return
    event.preventDefault()
    stopScroll()
    node.focus({ preventScroll: true })
    node.scrollIntoView({ block: "start", behavior: "instant" })
  }

  const hits = open ? findMessages(messages, query) : []
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="gap-0 overflow-hidden p-0" onCloseAutoFocus={jump} aria-describedby={undefined}>
        <DialogTitle className="px-5 pt-5 pb-3">Find in chat</DialogTitle>
        <Command shouldFilter={false} label="Find in chat" loop>
          <CommandInput value={query} onValueChange={setQuery} placeholder="Search your prompts and Orlon’s replies" />
          <p className="text-muted-foreground px-4 pt-3 text-xs" role="status">
            {query.trim() ? `${hits.length} matching ${hits.length === 1 ? "message" : "messages"}` : "Your prompts"}
          </p>
          <CommandList className="max-h-[min(45dvh,24rem)] p-2">
            {!hits.length && <p className="py-6 text-center text-sm">No matches in this chat.</p>}
            {hits.map(({ id, role, before, match, after }) => (
              <CommandItem key={id} value={id} className="flex-col items-start gap-1 px-3 py-2"
                onSelect={() => {
                  destination.current = id
                  setOpen(false)
                }}
              >
                <span className="text-muted-foreground text-xs">{role === "user" ? "You" : "Orlon"}</span>
                <span className="line-clamp-2 break-all">{before}{match && <mark className="rounded bg-amber-300/40 text-inherit">{match}</mark>}{after}</span>
              </CommandItem>
            ))}
          </CommandList>
          <p className="text-muted-foreground hidden border-t px-4 py-3 text-xs md:block">
            ↑ ↓ Navigate · Enter to jump · Esc to close · Ctrl/⌘ Alt F to open
          </p>
        </Command>
      </DialogContent>
    </Dialog>
  )
}
