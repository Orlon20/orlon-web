"use client"

import { useBreakpoint } from "@/app/hooks/use-breakpoint"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { useChats } from "@/lib/chat-store/chats/provider"
import { useMessages } from "@/lib/chat-store/messages/provider"
import { useChatSession } from "@/lib/chat-store/session/provider"
import { deleteOrlonCopy } from "@/lib/orlon/delete-conversation"
import { cn } from "@/lib/utils"
import { ListMagnifyingGlass } from "@phosphor-icons/react"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { CommandHistory } from "./command-history"
import { DrawerHistory } from "./drawer-history"

type HistoryTriggerProps = {
  hasSidebar: boolean
  classNameTrigger?: string
  icon?: React.ReactNode
  label?: React.ReactNode | string
  ariaLabel?: string
  hasPopover?: boolean
  /** Registers ⌘K for this instance. */
  shortcut?: boolean
  shortcutOnly?: boolean
  /** Hover label; it closes instead of floating over the open dialog. */
  tooltip?: React.ReactNode
  tooltipSide?: "top" | "right" | "bottom" | "left"
  /** Control it from outside, for a trigger that lives elsewhere. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

export function HistoryTrigger({
  hasSidebar,
  classNameTrigger,
  icon,
  label,
  ariaLabel,
  hasPopover = true,
  shortcut = true,
  shortcutOnly = false,
  tooltip,
  tooltipSide,
  open,
  onOpenChange,
}: HistoryTriggerProps) {
  const isMobile = useBreakpoint(768)
  const router = useRouter()
  const { chats, updateTitle, deleteChat } = useChats()
  const { deleteMessages } = useMessages()
  const [ownOpen, setOwnOpen] = useState(false)
  const isOpen = open ?? ownOpen
  const setIsOpen = onOpenChange ?? setOwnOpen
  const { chatId } = useChatSession()

  const handleSaveEdit = async (id: string, newTitle: string) => {
    await updateTitle(id, newTitle)
  }

  const handleConfirmDelete = async (id: string) => {
    if (id === chatId) {
      setIsOpen(false)
    }
    await deleteOrlonCopy(id)
    await deleteMessages(id)
    await deleteChat(id, chatId!, () => router.push("/"))
  }

  const defaultTrigger = shortcutOnly ? null : (
    <button
      className={cn(
        "text-muted-icon hover:text-foreground hover:bg-muted bg-background focus-visible:ring-ring pointer-events-auto inline-flex min-h-11 min-w-11 items-center justify-center rounded-full p-1.5 transition-colors outline-none focus-visible:ring-[3px] md:min-h-0 md:min-w-0",
        hasSidebar ? "hidden" : "block",
        classNameTrigger
      )}
      type="button"
      onClick={() => setIsOpen(true)}
      aria-label={ariaLabel ?? (label ? "Search chats" : "Chat history")}
    >
      {icon || <ListMagnifyingGlass className="size-5" />}
      {label}
    </button>
  )

  // DrawerHistory supplies its own tooltip on phones.
  const trigger =
    tooltip && !isMobile ? (
      <Tooltip open={isOpen ? false : undefined}>
        <TooltipTrigger asChild>
          <span className="inline-flex">{defaultTrigger}</span>
        </TooltipTrigger>
        <TooltipContent side={tooltipSide} sideOffset={8}>
          {tooltip}
        </TooltipContent>
      </Tooltip>
    ) : (
      defaultTrigger
    )

  if (isMobile) {
    return (
      <DrawerHistory
        chatHistory={chats}
        onSaveEdit={handleSaveEdit}
        onConfirmDelete={handleConfirmDelete}
        trigger={trigger}
        isOpen={isOpen}
        setIsOpen={setIsOpen}
      />
    )
  }

  return (
    <CommandHistory
      chatHistory={chats}
      onSaveEdit={handleSaveEdit}
      onConfirmDelete={handleConfirmDelete}
      trigger={trigger}
      isOpen={isOpen}
      setIsOpen={setIsOpen}
      onOpenChange={setIsOpen}
      hasPopover={hasPopover}
      shortcut={shortcut}
    />
  )
}
