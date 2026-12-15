import { Button } from "@/components/ui/button"
import { Command, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { findMessages, OPEN_CONVERSATION_FIND } from "@/lib/conversation-find"
import { useChatLanguage } from "@/lib/user-preference-store/device-values"
import type { Message } from "@ai-sdk/react"
import { CornerDownLeft, File, MessageSquare, Search, X } from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"
import { useStickToBottomContext } from "use-stick-to-bottom"

export function ConversationFind({ messages }: { messages: Message[] }) {
  const { copy, language } = useChatLanguage()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const destination = useRef<string | null>(null)
  const previousFocus = useRef<HTMLElement | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const { contentRef, stopScroll } = useStickToBottomContext()

  useEffect(() => {
    const show = () => {
      if (document.querySelector('[role="dialog"][data-state="open"]')) return
      previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      setQuery("")
      setOpen(true)
    }
    function shortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || !event.altKey ||
          !(event.ctrlKey || event.metaKey) || event.code !== "KeyF" ||
          document.querySelector('[role="dialog"][data-state="open"]')) return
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

  function restoreFocus(event: Event) {
    const id = destination.current
    destination.current = null
    const trigger = previousFocus.current
    previousFocus.current = null
    const node = id ? contentRef.current?.querySelector<HTMLElement>(
      `[data-chat-message="${CSS.escape(id)}"]`
    ) : null
    const target = node ?? trigger
    if (!target?.isConnected) return
    event.preventDefault()
    if (node) stopScroll()
    target.focus({ preventScroll: true })
    if (node) node.scrollIntoView({ block: "start", inline: "nearest", behavior: "instant" })
  }

  const hits = useMemo(() => open ? findMessages(messages, query) : [], [messages, open, query])
  const searching = Boolean(query.trim())
  const EmptyIcon = searching ? Search : MessageSquare
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        lang={language}
        closeLabel={copy.close}
        className="grid-rows-[auto_minmax(0,1fr)] gap-0 overflow-hidden p-0"
        onCloseAutoFocus={restoreFocus}
        aria-describedby={undefined}
      >
        <DialogTitle className="min-h-14 px-5 pt-5 pr-16 pb-3 text-base leading-6">{copy.find}</DialogTitle>
        <Command className="min-h-0 rounded-none bg-transparent" shouldFilter={false} label={copy.find} loop>
          <div className="relative mx-4 shrink-0 rounded-xl border border-input bg-background focus-within:border-ring [&_[data-slot=command-input-wrapper]]:h-11 [&_[data-slot=command-input-wrapper]]:border-0">
            <CommandInput
              ref={inputRef}
              className="pr-9 text-base focus-visible:ring-0 md:text-sm"
              value={query}
              onValueChange={setQuery}
              placeholder={copy.findPlaceholder}
              inputMode="search"
            />
            {query && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={copy.clearFind}
                className="absolute inset-y-0 right-1 my-auto size-9 rounded-lg text-muted-foreground"
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.stopPropagation()
                }}
                onClick={() => {
                  setQuery("")
                  inputRef.current?.focus()
                }}
              >
                <X />
              </Button>
            )}
          </div>
          <p className="text-muted-foreground shrink-0 px-5 pt-4 pb-1 text-xs font-medium tabular-nums" role="status">
            {searching ? `${copy.matches}: ${hits.length.toLocaleString(language)}` : copy.outline}
          </p>
          {!hits.length && (
            <div className="text-muted-foreground flex flex-col items-center gap-2 px-4 pt-5 pb-6 text-center text-sm">
              <EmptyIcon aria-hidden="true" className="size-5" />
              <p>{searching ? copy.emptyFind : copy.emptyOutline}</p>
            </div>
          )}
          <CommandList className="min-h-0 max-h-[min(45dvh,24rem)] overscroll-contain px-2 pb-2">
            {hits.map(({ id, role, source, before, match, after }) => (
              <CommandItem
                key={id}
                value={id}
                className="group/result min-h-12 cursor-pointer justify-between gap-3 px-3 py-2.5"
                onSelect={() => {
                  destination.current = id
                  setOpen(false)
                }}
              >
                <span className="min-w-0 space-y-1">
                  <span className="text-muted-foreground flex flex-wrap items-center gap-1.5 text-xs">
                    {role === "user" ? copy.you : "Orlon"}
                    {source === "attachment" && (
                      <span className="inline-flex items-center gap-1">
                        <span aria-hidden="true">·</span>
                        <File aria-hidden="true" className="size-3" />
                        {copy.attachment}
                      </span>
                    )}
                  </span>
                  <span dir="auto" className="line-clamp-2 [overflow-wrap:anywhere]">
                    {before}{match && <mark className="rounded-sm bg-amber-400/25 text-inherit">{match}</mark>}{after}
                  </span>
                </span>
                <CornerDownLeft aria-hidden="true" className="size-3.5 opacity-0 group-data-[selected=true]/result:opacity-100 max-md:hidden" />
              </CommandItem>
            ))}
          </CommandList>
          {hits.length > 0 && <p className="text-muted-foreground hidden shrink-0 border-t px-5 py-3 text-xs md:block">{copy.shortcuts}</p>}
        </Command>
      </DialogContent>
    </Dialog>
  )
}
