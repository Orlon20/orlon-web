"use client"

import { useKeyShortcut } from "@/app/hooks/use-key-shortcut"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { useChats } from "@/lib/chat-store/chats/provider"
import { useChatSession } from "@/lib/chat-store/session/provider"
import type { Chats } from "@/lib/chat-store/types"
import { useChatPreview } from "@/lib/hooks/use-chat-preview"
import { useUserPreferences } from "@/lib/user-preference-store/provider"
import { cn } from "@/lib/utils"
import {
  Check,
  PencilSimple,
  PushPinIcon,
  PushPinSlashIcon,
  TrashSimple,
  X,
} from "@phosphor-icons/react"
import { useRouter } from "next/navigation"
import { useCallback, useMemo, useRef, useState } from "react"
import { ChatPreviewPanel } from "./chat-preview-panel"
import { CommandFooter } from "./command-footer"
import { formatDate, groupChatsByDate } from "./utils"

type CommandHistoryProps = {
  chatHistory: Chats[]
  onSaveEdit: (id: string, newTitle: string) => Promise<void>
  onConfirmDelete: (id: string) => Promise<void>
  trigger: React.ReactNode
  isOpen: boolean
  setIsOpen: (open: boolean) => void
  onOpenChange?: (open: boolean) => void
  hasPopover?: boolean
  /** Both sidebar variants can be mounted; only one owns ⌘K at a time. */
  shortcut?: boolean
}

type CommandItemEditProps = {
  chat: Chats
  editTitle: string
  setEditTitle: (title: string) => void
  onSave: (id: string) => void
  onCancel: () => void
}

type CommandItemDeleteProps = {
  chat: Chats
  onConfirm: (id: string) => void
  onCancel: () => void
}

type CommandItemRowProps = {
  chat: Chats
  onEdit: (chat: Chats) => void
  onDelete: (id: string) => void
  editingId: string | null
  deletingId: string | null
}

// Component for editing a chat item
function CommandItemEdit({
  chat,
  editTitle,
  setEditTitle,
  onSave,
  onCancel,
}: CommandItemEditProps) {
  return (
    <form
      className="flex w-full items-center justify-between"
      onSubmit={(e) => {
        e.preventDefault()
        onSave(chat.id)
      }}
    >
      <Input
        value={editTitle}
        onChange={(e) => setEditTitle(e.target.value)}
        className="border-input min-h-8 flex-1 rounded border bg-transparent px-3 py-1 text-base pointer-coarse:min-h-11 md:text-sm" aria-label={`Rename: ${chat.title || "Untitled Chat"}`}
        autoFocus
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault()
            onSave(chat.id)
          }
        }}
      />
      <div className="ml-2 flex gap-1">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              size="icon"
              variant="ghost"
              className="group/edit-confirm text-muted-foreground hover:bg-primary/10 size-8 ease-standard transition-colors duration-(--duration-hover) pointer-coarse:size-11"
              type="submit"
              aria-label="Confirm"
            >
              <Check className="group-hover/edit-confirm:text-primary size-4 ease-standard transition-colors duration-(--duration-hover)" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Confirm</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              size="icon"
              variant="ghost"
              className="group/edit-cancel text-muted-foreground hover:bg-primary/10 size-8 ease-standard transition-colors duration-(--duration-hover) pointer-coarse:size-11"
              type="button"
              onClick={onCancel}
              aria-label="Cancel"
            >
              <X className="group-hover/edit-cancel:text-primary size-4 ease-standard transition-colors duration-(--duration-hover)" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Cancel</TooltipContent>
        </Tooltip>
      </div>
    </form>
  )
}

// Component for deleting a chat item
function CommandItemDelete({
  chat,
  onConfirm,
  onCancel,
}: CommandItemDeleteProps) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onConfirm(chat.id)
      }}
      className="flex w-full items-center justify-between"
    >
      <div className="flex flex-1 items-center">
        <span className="line-clamp-1 text-base font-normal">{chat.title}</span>
        <input
          type="text"
          className="sr-only"
          autoFocus
          readOnly
          aria-label={`Confirm deleting ${chat.title || "chat"}`}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault()
              onCancel()
            } else if (e.key === "Enter") {
              e.preventDefault()
              onConfirm(chat.id)
            }
          }}
        />
      </div>
      <div className="ml-2 flex gap-1">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              size="icon"
              variant="ghost"
              className="group/delete-confirm text-muted-foreground hover:text-destructive-foreground hover:bg-primary/10 size-8 ease-standard transition-colors duration-(--duration-hover) pointer-coarse:size-11"
              type="submit"
              aria-label="Confirm"
            >
              <Check className="group-hover/delete-confirm:text-primary size-4 ease-standard transition-colors duration-(--duration-hover)" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Confirm</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              size="icon"
              variant="ghost"
              className="group/delete-cancel text-muted-foreground hover:text-foreground hover:bg-primary/10 size-8 ease-standard transition-colors duration-(--duration-hover) pointer-coarse:size-11"
              onClick={onCancel}
              type="button"
              aria-label="Cancel"
            >
              <X className="group-hover/delete-cancel:text-primary size-4 ease-standard transition-colors duration-(--duration-hover)" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Cancel</TooltipContent>
        </Tooltip>
      </div>
    </form>
  )
}

// Component for displaying a normal chat row
function CommandItemRow({
  chat,
  onEdit,
  onDelete,
  editingId,
  deletingId,
}: CommandItemRowProps) {
  const { chatId } = useChatSession()
  const isCurrentChat = chat.id === chatId
  const { togglePinned } = useChats()

  return (
    <>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="line-clamp-1 text-base font-normal">
          {chat?.title || "Untitled Chat"}
        </span>
        {isCurrentChat && <Badge variant="outline">current</Badge>}
      </div>

      <div className="relative flex min-w-[140px] flex-shrink-0 items-center justify-end">
        <div className="text-muted-foreground ease-standard mr-2 text-xs transition-opacity duration-(--duration-hover) [@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-0">
          {formatDate(chat.updated_at || chat.created_at)}
        </div>

        <div className="ease-standard absolute right-0 flex translate-x-1 gap-1 opacity-100 transition-[opacity,transform] duration-(--duration-select) [@media(hover:hover)_and_(pointer:fine)]:translate-x-1 [@media(hover:hover)_and_(pointer:fine)]:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:group-hover:translate-x-0 [@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:group-focus-within:translate-x-0 [@media(hover:hover)_and_(pointer:fine)]:group-focus-within:opacity-100">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="icon"
                variant="ghost"
                className="group/edit text-muted-foreground hover:bg-primary/10 size-8 ease-standard transition-colors duration-(--duration-hover) pointer-coarse:size-11"
                onClick={(e) => {
                  e.stopPropagation()
                  togglePinned(chat.id, !chat.pinned)
                }}
                disabled={!!editingId || !!deletingId}
                aria-label={chat.pinned ? "Unpin" : "Pin"}
              >
                {chat.pinned ? (
                  <PushPinSlashIcon className="group-hover/edit:text-primary size-3 transition-colors" />
                ) : (
                  <PushPinIcon className="group-hover/edit:text-primary size-3 transition-colors" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent>{chat.pinned ? "Unpin" : "Pin"}</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="icon"
                variant="ghost"
                className="group/edit text-muted-foreground hover:bg-primary/10 size-8 ease-standard transition-colors duration-(--duration-hover) pointer-coarse:size-11"
                onClick={(e) => {
                  e.stopPropagation()
                  onEdit(chat)
                }}
                disabled={!!editingId || !!deletingId}
                aria-label="Edit"
              >
                <PencilSimple className="group-hover/edit:text-primary size-4 ease-standard transition-colors duration-(--duration-hover)" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Edit</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="icon"
                variant="ghost"
                className="group/delete text-muted-foreground hover:text-destructive-foreground hover:bg-primary/10 size-8 ease-standard transition-colors duration-(--duration-hover) pointer-coarse:size-11"
                onClick={(e) => {
                  e.stopPropagation()
                  onDelete(chat.id)
                }}
                disabled={!!editingId || !!deletingId}
                aria-label="Delete"
              >
                <TrashSimple className="group-hover/delete:text-primary size-4 ease-standard transition-colors duration-(--duration-hover)" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Delete</TooltipContent>
          </Tooltip>
        </div>
      </div>
    </>
  )
}

type CustomCommandDialogProps = React.ComponentProps<typeof Dialog> & {
  title?: string
  description?: string
  className?: string
  onOpenChange?: (open: boolean) => void
}

// Custom CommandDialog with className support
function CustomCommandDialog({
  title = "Command Palette",
  description = "Search for a command to run...",
  children,
  className,
  onOpenChange,
  open,
  ...props
}: CustomCommandDialogProps) {
  const opener = useRef<HTMLElement | null>(null)
  return (
    <Dialog {...props} onOpenChange={onOpenChange} open={open}>
      <DialogContent
        onOpenAutoFocus={() => {
          opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
        }}
        onCloseAutoFocus={(event) => {
          // This palette also opens from external controls and a shortcut;
          // Radix has no DialogTrigger to return keyboard focus to.
          if (opener.current?.isConnected) {
            event.preventDefault()
            opener.current.focus({ preventScroll: true })
          }
        }}
        className={cn("max-h-[calc(100dvh-2rem)] overflow-hidden border-none p-0", className)}
      >
        <DialogHeader className="sr-only">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <Command
          shouldFilter={false}
          className="[&_[cmdk-group-heading]]:text-muted-foreground border-none **:data-[slot=command-input-wrapper]:h-12 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group]]:px-2 [&_[cmdk-group]:not([hidden])_~[cmdk-group]]:pt-0 [&_[cmdk-input-wrapper]_svg]:h-5 [&_[cmdk-input-wrapper]_svg]:w-5 [&_[cmdk-input]]:h-12 [&_[cmdk-item]]:px-2 [&_[cmdk-item]]:py-3 [&_[cmdk-item]_svg]:h-5 [&_[cmdk-item]_svg]:w-5 [&_[cmdk-item]_svg]:border-none"
        >
          {children}
        </Command>
      </DialogContent>
    </Dialog>
  )
}

export function CommandHistory({
  chatHistory,
  onSaveEdit,
  onConfirmDelete,
  trigger,
  isOpen,
  setIsOpen,
  onOpenChange,
  hasPopover = true,
  shortcut = true,
}: CommandHistoryProps) {
  const { chatId } = useChatSession()
  const router = useRouter()
  const { preferences } = useUserPreferences()
  const hasPrefetchedRef = useRef(false)

  const [searchQuery, setSearchQuery] = useState("")
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState("")
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null)
  const [hoveredChatId, setHoveredChatId] = useState<string | null>(null)
  const [isPreviewPanelHovered, setIsPreviewPanelHovered] = useState(false)
  const { messages, isLoading, error, fetchPreview, clearPreview } =
    useChatPreview()

  if (isOpen && !hasPrefetchedRef.current) {
    const recentChats = chatHistory.slice(0, 10)
    recentChats.forEach((chat) => {
      router.prefetch(`/c/${chat.id}`)
    })
    hasPrefetchedRef.current = true
  }

  const handleOpenChange = (open: boolean) => {
    setIsOpen(open)
    onOpenChange?.(open)

    if (!open) {
      setSearchQuery("")
      setEditingId(null)
      setEditTitle("")
      setDeletingId(null)
      setSelectedChatId(null)
      setHoveredChatId(null)
      setIsPreviewPanelHovered(false)
      clearPreview()
      hasPrefetchedRef.current = false
    }
  }

  useKeyShortcut(
    (e: KeyboardEvent) => shortcut && e.key === "k" && (e.metaKey || e.ctrlKey),
    () => handleOpenChange(!isOpen)
  )

  const handleChatHover = useCallback(
    (chatId: string | null) => {
      if (!preferences.showConversationPreviews) return

      setHoveredChatId(chatId)

      // Fetch preview when hovering over a chat
      if (chatId) {
        fetchPreview(chatId)
      }
    },
    [preferences.showConversationPreviews, fetchPreview]
  )

  const handlePreviewHover = useCallback(
    (isHovering: boolean) => {
      if (!preferences.showConversationPreviews) return

      setIsPreviewPanelHovered(isHovering)

      // Only clear the hovered chat if we're not hovering the preview panel
      // and there are already loaded messages
      if (!isHovering && !hoveredChatId) {
        setHoveredChatId(null)
      }
    },
    [preferences.showConversationPreviews, hoveredChatId]
  )

  const handleEdit = useCallback((chat: Chats) => {
    setEditingId(chat.id)
    setEditTitle(chat.title || "")
  }, [])

  const handleSaveEdit = useCallback(
    async (id: string) => {
      setEditingId(null)
      await onSaveEdit(id, editTitle)
    },
    [editTitle, onSaveEdit]
  )

  const handleCancelEdit = useCallback(() => {
    setEditingId(null)
    setEditTitle("")
  }, [])

  const handleDelete = useCallback((id: string) => {
    setDeletingId(id)
  }, [])

  const handleConfirmDelete = useCallback(
    async (id: string) => {
      setDeletingId(null)
      await onConfirmDelete(id)

      // Clear preview and selection if the deleted chat was being previewed
      if (hoveredChatId === id || selectedChatId === id) {
        setHoveredChatId(null)
        setSelectedChatId(null)
        clearPreview()
      }
    },
    [onConfirmDelete, hoveredChatId, selectedChatId, clearPreview]
  )

  const handleCancelDelete = useCallback(() => {
    setDeletingId(null)
  }, [])

  const filteredChat = useMemo(() => {
    const query = searchQuery.toLowerCase()
    return query
      ? chatHistory.filter((chat) =>
          (chat.title || "").toLowerCase().includes(query)
        )
      : chatHistory
  }, [chatHistory, searchQuery])

  const groupedChats = useMemo(
    () => groupChatsByDate(chatHistory, searchQuery),
    [chatHistory, searchQuery]
  )

  const { pinnedChats } = useChats()

  const activePreviewChatId =
    hoveredChatId || (isPreviewPanelHovered ? hoveredChatId : null)

  const renderChatItem = useCallback(
    (chat: Chats) => {
      const isCurrentChatSession = chat.id === chatId
      const isCurrentChatEditOrDelete =
        chat.id === editingId || chat.id === deletingId
      const isEditOrDeleteMode = editingId || deletingId
      const isSelected = chat.id === selectedChatId

      return (
        <CommandItem
          key={chat.id}
          onSelect={() => {
            if (preferences.showConversationPreviews) {
              setSelectedChatId(chat.id)
            }

            if (isCurrentChatSession) {
              setIsOpen(false)
              return
            }
            if (!editingId && !deletingId) {
              setIsOpen(false)
              router.push(`/c/${chat.id}`)
            }
          }}
          className={cn(
            "group group data-[selected=true]:bg-accent flex w-full items-center justify-between rounded-xl",
            isCurrentChatEditOrDelete ? "!py-2" : "py-2",
            isCurrentChatEditOrDelete &&
              "bg-accent data-[selected=true]:bg-accent",
            !isCurrentChatEditOrDelete &&
              isEditOrDeleteMode &&
              "data-[selected=true]:bg-transparent",
            isSelected && preferences.showConversationPreviews && "bg-selected"
          )}
          value={chat.id}
          onMouseEnter={() => {
            handleChatHover(chat.id)
          }}
        >
          {editingId === chat.id ? (
            <CommandItemEdit
              chat={chat}
              editTitle={editTitle}
              setEditTitle={setEditTitle}
              onSave={handleSaveEdit}
              onCancel={handleCancelEdit}
            />
          ) : deletingId === chat.id ? (
            <CommandItemDelete
              chat={chat}
              onConfirm={handleConfirmDelete}
              onCancel={handleCancelDelete}
            />
          ) : (
            <CommandItemRow
              chat={chat}
              onEdit={handleEdit}
              onDelete={handleDelete}
              editingId={editingId}
              deletingId={deletingId}
            />
          )}
        </CommandItem>
      )
    },
    [
      chatId,
      router,
      setIsOpen,
      editingId,
      deletingId,
      editTitle,
      selectedChatId,
      preferences.showConversationPreviews,
      handleSaveEdit,
      handleCancelEdit,
      handleConfirmDelete,
      handleCancelDelete,
      handleEdit,
      handleDelete,
      handleChatHover,
    ]
  )

  return (
    <>
      {hasPopover ? (
        <Tooltip>
          <TooltipTrigger asChild>{trigger}</TooltipTrigger>
          <TooltipContent>History</TooltipContent>
        </Tooltip>
      ) : (
        trigger
      )}

      <CustomCommandDialog
        onOpenChange={handleOpenChange}
        open={isOpen}
        title="Chat History"
        description="Search through your past conversations"
        className={cn(
          filteredChat.length === 0
            ? "sm:max-w-xl"
            : preferences.showConversationPreviews
              ? "sm:max-w-[900px]"
              : "sm:max-w-3xl"
        )}
      >
        <CommandInput
          placeholder="Search chats"
          value={searchQuery}
          onValueChange={(value) => setSearchQuery(value)}
        />

        <div className="grid grid-cols-5">
          <div
            className={cn(
              filteredChat.length > 0 && preferences.showConversationPreviews
                ? "col-span-2"
                : "col-span-5"
            )}
          >
            <CommandList
              className={cn(
                "flex-1 [&>[cmdk-list-sizer]]:space-y-6 [&>[cmdk-list-sizer]]:py-2",
                filteredChat.length === 0
                  ? "max-h-[260px] min-h-[260px]"
                  : "max-h-[min(480px,calc(100dvh-3rem))] min-h-[min(480px,calc(100dvh-3rem))]"
              )}
            >
              {filteredChat.length === 0 && (
                <CommandEmpty className="flex h-[240px] flex-col items-center justify-center gap-1.5 py-0">
                  <span className="text-foreground/85 text-sm font-medium">
                    {searchQuery.trim()
                      ? "No matching chats"
                      : "No chat history yet"}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {searchQuery.trim()
                      ? "Try a different search term."
                      : "Your conversations will appear here."}
                  </span>
                </CommandEmpty>
              )}

              {!searchQuery && pinnedChats.length > 0 && (
                <CommandGroup
                  heading={
                    <div className="flex items-center gap-1 font-semibold break-all">
                      <PushPinIcon className="size-3" />
                      Pinned
                    </div>
                  }
                >
                  {pinnedChats.map((chat) => renderChatItem(chat))}
                </CommandGroup>
              )}
              {searchQuery ? (
                <CommandGroup className="p-1.5">
                  {filteredChat.map((chat) => renderChatItem(chat))}
                </CommandGroup>
              ) : (
                groupedChats?.map((group) => (
                  <CommandGroup
                    key={group.name}
                    heading={group.name}
                    className="space-y-0 px-1.5"
                  >
                    {group.chats.map((chat) => renderChatItem(chat))}
                  </CommandGroup>
                ))
              )}
            </CommandList>
          </div>

          {filteredChat.length > 0 && preferences.showConversationPreviews && (
            <ChatPreviewPanel
              chatId={activePreviewChatId}
              onHover={handlePreviewHover}
              messages={messages}
              isLoading={isLoading}
              error={error}
              onFetchPreview={fetchPreview}
            />
          )}
        </div>
        <CommandFooter />
      </CustomCommandDialog>
    </>
  )
}
