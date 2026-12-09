import { MoveToProjectDialog } from "@/app/components/projects/move-to-project"
import { useBreakpoint } from "@/app/hooks/use-breakpoint"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useChats } from "@/lib/chat-store/chats/provider"
import { useMessages } from "@/lib/chat-store/messages/provider"
import { useChatSession } from "@/lib/chat-store/session/provider"
import { Chat } from "@/lib/chat-store/types"
import { deleteOrlonCopy } from "@/lib/orlon/delete-conversation"
import {
  DotsThree,
  FolderSimple,
  PencilSimple,
  PushPinIcon,
  PushPinSlashIcon,
  Trash,
} from "@phosphor-icons/react"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { DialogDeleteChat } from "./dialog-delete-chat"

type SidebarItemMenuProps = {
  chat: Chat
  onStartEditing: () => void
  onMenuOpenChange?: (open: boolean) => void
}

export function SidebarItemMenu({
  chat,
  onStartEditing,
  onMenuOpenChange,
}: SidebarItemMenuProps) {
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  const [isMoveOpen, setIsMoveOpen] = useState(false)
  // Controlled, so an item that opens a dialog or starts an edit closes the
  // menu first. The items cancel their click (it must not reach the row), and
  // that also cancels the menu's own close: on a phone the menu stayed open on
  // top of the delete confirmation.
  const [menuOpen, setMenuOpen] = useState(false)
  const changeMenu = (open: boolean) => {
    setMenuOpen(open)
    onMenuOpenChange?.(open)
  }
  const router = useRouter()
  const { deleteMessages } = useMessages()
  const { deleteChat, togglePinned } = useChats()
  const { chatId } = useChatSession()
  const isMobile = useBreakpoint(768)

  const handleConfirmDelete = async () => {
    await deleteOrlonCopy(chat.id)
    await deleteMessages(chat.id)
    await deleteChat(chat.id, chatId!, () => router.push("/"))
  }

  return (
    <>
      <DropdownMenu
        // shadcn/ui / radix pointer-events-none issue
        modal={isMobile ? true : false}
        open={menuOpen}
        onOpenChange={changeMenu}
      >
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="text-muted-icon hover:text-foreground focus-visible:text-foreground flex size-8 items-center justify-center rounded-md p-1 ease-standard transition-colors duration-(--duration-hover) outline-none max-md:size-11 pointer-coarse:size-11"
            onClick={(e) => e.stopPropagation()}
            aria-label={`Options for ${chat.title || "this chat"}`}
          >
            <DotsThree className="size-4" weight="bold" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" collisionPadding={8} className="w-48">
          <DropdownMenuItem
            className="cursor-pointer"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              togglePinned(chat.id, !chat.pinned)
            }}
          >
            {chat.pinned ? (
              <PushPinSlashIcon className="size-4" />
            ) : (
              <PushPinIcon className="size-4" />
            )}
            {chat.pinned ? "Unpin" : "Pin"}
          </DropdownMenuItem>
          <DropdownMenuItem
            className="cursor-pointer"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              changeMenu(false)
              onStartEditing()
            }}
          >
            <PencilSimple className="size-4" />
            Rename
          </DropdownMenuItem>
          <DropdownMenuItem
            className="cursor-pointer"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              changeMenu(false)
              setIsMoveOpen(true)
            }}
          >
            <FolderSimple className="size-4" />
            {chat.project_id ? "Move or remove…" : "Move to project"}
          </DropdownMenuItem>
          <DropdownMenuItem
            className="text-destructive"
            variant="destructive"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              changeMenu(false)
              setIsDeleteDialogOpen(true)
            }}
          >
            <Trash className="size-4" />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <MoveToProjectDialog
        chat={chat}
        open={isMoveOpen}
        onOpenChange={setIsMoveOpen}
      />
      <DialogDeleteChat
        isOpen={isDeleteDialogOpen}
        setIsOpen={setIsDeleteDialogOpen}
        chatTitle={chat.title || "Untitled chat"}
        onConfirmDelete={handleConfirmDelete}
      />
    </>
  )
}
