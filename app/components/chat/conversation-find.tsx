import { Command, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { findMessages, OPEN_CONVERSATION_FIND } from "@/lib/conversation-find"
import { useChatLanguage } from "@/lib/user-preference-store/device-values"
import type { Message } from "@ai-sdk/react"
import { useEffect, useRef, useState } from "react"
import { useStickToBottomContext } from "use-stick-to-bottom"

export function ConversationFind({ messages }: { messages: Message[] }) {
  const { copy, language } = useChatLanguage()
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
      <DialogContent lang={language} closeLabel={copy.close} className="gap-0 overflow-hidden p-0" onCloseAutoFocus={jump} aria-describedby={undefined}>
        <DialogTitle className="min-h-14 px-5 pt-5 pr-16 pb-3">{copy.find}</DialogTitle>
        <Command shouldFilter={false} label={copy.find} loop>
          <CommandInput value={query} onValueChange={setQuery} placeholder={copy.findPlaceholder} />
          <p className="text-muted-foreground px-4 pt-3 text-xs tabular-nums" role="status">
            {query.trim() ? `${copy.matches}: ${hits.length.toLocaleString(language)}` : copy.outline}
          </p>
          <CommandList className="max-h-[min(45dvh,24rem)] p-2">
            {!hits.length && <p className="py-6 text-center text-sm">{copy.emptyFind}</p>}
            {hits.map(({ id, role, before, match, after }) => (
              <CommandItem key={id} value={id} className="flex-col items-start gap-1 px-3 py-2"
                onSelect={() => {
                  destination.current = id
                  setOpen(false)
                }}
              >
                <span className="text-muted-foreground text-xs">{role === "user" ? copy.you : "Orlon"}</span>
                <span dir="auto" className="line-clamp-2 w-full [overflow-wrap:anywhere]">{before}{match && <mark className="rounded bg-amber-300/40 text-inherit">{match}</mark>}{after}</span>
              </CommandItem>
            ))}
          </CommandList>
          <p className="text-muted-foreground hidden border-t px-4 py-3 text-xs md:block">
            {copy.shortcuts} <kbd className="ml-2 rounded border px-1">Ctrl/⌘ Alt F</kbd>
          </p>
        </Command>
      </DialogContent>
    </Dialog>
  )
}
