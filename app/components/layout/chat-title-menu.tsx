"use client"

import { DialogDeleteChat } from "@/app/components/layout/sidebar/dialog-delete-chat"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { useChats } from "@/lib/chat-store/chats/provider"
import { useMessages } from "@/lib/chat-store/messages/provider"
import { useChatSession } from "@/lib/chat-store/session/provider"
import { deleteOrlonCopy } from "@/lib/orlon/delete-conversation"
import { cn } from "@/lib/utils"
import { OPEN_CONVERSATION_FIND } from "@/lib/conversation-find"
import { useChatLanguage } from "@/lib/user-preference-store/device-values"
import { ChevronDown, Pencil, Pin, PinOff, Search, Trash2 } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import { useRouter } from "next/navigation"
import { useRef, useState } from "react"

/**
 * The open conversation's title, centred in the header, with the actions a
 * person reaches for on the chat they're in: rename, pin, delete. Chats in a
 * project show the project pill there instead.
 */
export function ChatTitleMenu({ className }: { className?: string }) {
  const { copy, controls, language } = useChatLanguage()
  const router = useRouter()
  const { chatId } = useChatSession()
  const { getChatById, updateTitle, togglePinned, deleteChat } = useChats()
  const { deleteMessages } = useMessages()
  const chat = chatId ? getChatById(chatId) : undefined
  const [renaming, setRenaming] = useState(false)
  const [draft, setDraft] = useState("")
  const [deleting, setDeleting] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const openingFind = useRef(false)

  const title = chat?.title?.trim() || copy.newChat

  const saveTitle = async () => {
    const next = draft.trim()
    setRenaming(false)
    if (chat && next && next !== chat.title) await updateTitle(chat.id, next)
  }

  return (
    <>
      <AnimatePresence initial={false} mode="wait">
        {chat && !chat.project_id && (
          <motion.div
            key={chat.id}
            initial={{ opacity: 0, y: -3 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className={cn("pointer-events-auto min-w-0", className)}
          >
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  ref={triggerRef}
                  type="button"
                  lang={language}
                  aria-label={`${copy.chatOptions}: ${title}`}
                  className="text-foreground/90 hover:bg-accent data-[state=open]:bg-accent focus-visible:ring-ring flex h-9 max-w-full min-w-0 items-center gap-1.5 rounded-full pr-2.5 pl-3.5 text-[14px] font-medium transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] pointer-coarse:h-11"
                >
                  <span className="truncate">{title}</span>
                  <ChevronDown className="text-muted-foreground size-3.5 shrink-0" strokeWidth={2} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                lang={language}
                align="center"
                sideOffset={6}
                className="w-60"
                onCloseAutoFocus={(event) => {
                  if (!openingFind.current) return
                  openingFind.current = false
                  event.preventDefault()
                  triggerRef.current?.focus({ preventScroll: true })
                  window.dispatchEvent(new Event(OPEN_CONVERSATION_FIND))
                }}
              >
                <DropdownMenuItem
                  lang={language}
                  onSelect={() => { openingFind.current = true }}
                >
                  <Search className="size-4" />
                  {copy.find}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    setDraft(chat.title ?? "")
                    setRenaming(true)
                  }}
                >
                  <Pencil className="size-4" strokeWidth={1.8} />
                  {controls.rename}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void togglePinned(chat.id, !chat.pinned)}>
                  {chat.pinned ? (
                    <PinOff className="size-4" strokeWidth={1.8} />
                  ) : (
                    <Pin className="size-4" strokeWidth={1.8} />
                  )}
                  {chat.pinned ? controls.unpin : controls.pin}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(true)}>
                  <Trash2 className="size-4" strokeWidth={1.8} />
                  {controls.delete}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </motion.div>
        )}
      </AnimatePresence>

      <Dialog open={renaming} onOpenChange={setRenaming}>
        <DialogContent lang={language} closeLabel={copy.close} aria-describedby={undefined} className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{controls.renameChat}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void saveTitle()
            }}
            className="flex flex-col gap-4"
          >
            <Input
              autoFocus
              value={draft}
              maxLength={120}
              onChange={(e) => setDraft(e.target.value)}
              aria-label={controls.chatTitle}
            />
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setRenaming(false)}>
                {controls.cancel}
              </Button>
              <Button type="submit" disabled={!draft.trim()}>
                {controls.save}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {chat && (
        <DialogDeleteChat
          isOpen={deleting}
          setIsOpen={setDeleting}
          chatTitle={title}
          onConfirmDelete={async () => {
            await deleteOrlonCopy(chat.id)
            await deleteMessages(chat.id)
            await deleteChat(chat.id, chatId ?? undefined, () => router.push("/"))
          }}
        />
      )}
    </>
  )
}
