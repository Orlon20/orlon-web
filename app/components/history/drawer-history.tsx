import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { useChats } from "@/lib/chat-store/chats/provider"
import { Chats } from "@/lib/chat-store/types"
import {
  Check,
  MagnifyingGlass,
  PencilSimple,
  PushPinIcon,
  PushPinSlashIcon,
  TrashSimple,
  X,
} from "@phosphor-icons/react"
import Link from "next/link"
import { useParams } from "next/navigation"
import React, { useCallback, useMemo, useState } from "react"
import { formatDate, groupChatsByDate } from "./utils"

type DrawerHistoryProps = {
  chatHistory: Chats[]
  onSaveEdit: (id: string, newTitle: string) => Promise<void>
  onConfirmDelete: (id: string) => Promise<void>
  trigger: React.ReactNode
  isOpen: boolean
  setIsOpen: (open: boolean) => void
}

export function DrawerHistory({
  chatHistory,
  onSaveEdit,
  onConfirmDelete,
  trigger,
  isOpen,
  setIsOpen,
}: DrawerHistoryProps) {
  const { pinnedChats, togglePinned } = useChats()
  const [searchQuery, setSearchQuery] = useState("")
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState("")
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const params = useParams<{ chatId: string }>()

  const handleOpenChange = useCallback(
    (open: boolean) => {
      setIsOpen(open)
      if (!open) {
        setSearchQuery("")
        setEditingId(null)
        setEditTitle("")
        setDeletingId(null)
      }
    },
    [setIsOpen]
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
    },
    [onConfirmDelete]
  )

  const handleCancelDelete = useCallback(() => {
    setDeletingId(null)
  }, [])

  // Memoize filtered chats to avoid recalculating on every render
  const filteredChat = useMemo(() => {
    const query = searchQuery.toLowerCase()
    return query
      ? chatHistory.filter((chat) =>
          (chat.title || "").toLowerCase().includes(query)
        )
      : chatHistory
  }, [chatHistory, searchQuery])

  // Group chats by time periods - memoized to avoid recalculation
  const groupedChats = useMemo(
    () => groupChatsByDate(chatHistory, searchQuery),
    [chatHistory, searchQuery]
  )

  // Render chat item
  const renderChatItem = useCallback(
    (chat: Chats) => (
      <div key={chat.id}>
        <div className="space-y-1.5">
          {editingId === chat.id ? (
            <div className="bg-accent flex items-center justify-between rounded-lg px-2 py-2.5">
              <form
                className="flex w-full items-center justify-between"
                onSubmit={(e) => {
                  e.preventDefault()
                  handleSaveEdit(chat.id)
                }}
              >
                <Input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="min-h-8 flex-1 text-base pointer-coarse:min-h-11 md:text-sm"
                  aria-label="Chat title"
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      handleSaveEdit(chat.id)
                    }
                  }}
                />
                <div className="ml-2 flex gap-1">
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-8 pointer-coarse:size-11"
                    type="submit"
                    aria-label="Save title"
                  >
                    <Check className="size-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-8 pointer-coarse:size-11"
                    type="button"
                    onClick={handleCancelEdit}
                    aria-label="Cancel rename"
                  >
                    <X className="size-4" />
                  </Button>
                </div>
              </form>
            </div>
          ) : deletingId === chat.id ? (
            <div className="bg-accent flex items-center justify-between rounded-lg px-2 py-2.5">
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  handleConfirmDelete(chat.id)
                }}
                className="flex w-full items-center justify-between"
              >
                <div className="flex flex-1 items-center">
                  <span className="text-base font-normal">{chat.title}</span>
                  <input
                    type="text"
                    className="sr-only"
                    aria-label="Confirm delete chat"
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        e.preventDefault()
                        handleCancelDelete()
                      } else if (e.key === "Enter") {
                        e.preventDefault()
                        handleConfirmDelete(chat.id)
                      }
                    }}
                  />
                </div>
                <div className="ml-2 flex gap-1">
                  <Button
                    size="icon"
                    variant="ghost"
                    className="text-muted-foreground hover:text-destructive size-8 pointer-coarse:size-11"
                    type="submit"
                    aria-label="Confirm delete"
                  >
                    <Check className="size-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="text-muted-foreground hover:text-destructive size-8 pointer-coarse:size-11"
                    onClick={handleCancelDelete}
                    type="button"
                    aria-label="Cancel delete"
                  >
                    <X className="size-4" />
                  </Button>
                </div>
              </form>
            </div>
          ) : (
            <div className="group flex items-center justify-between rounded-lg px-2 py-1.5">
              <Link
                href={`/c/${chat.id}`}
                key={chat.id}
                className="flex min-w-0 flex-1 flex-col items-start"
                prefetch
                aria-current={params.chatId === chat.id ? "page" : undefined}
                onNavigate={() => handleOpenChange(false)}
              >
                <span className="line-clamp-1 text-base font-normal">
                  {chat.title || "Untitled Chat"}
                </span>
                <span className="text-muted-foreground mr-2 text-xs font-normal">
                  {formatDate(chat?.updated_at || chat?.created_at)}
                </span>
              </Link>
              <div className="flex items-center">
                <div className="flex gap-1">
                  <Button
                    size="icon"
                    variant="ghost"
                    className="text-muted-foreground hover:text-foreground size-8 pointer-coarse:size-11"
                    onClick={(e) => {
                      e.preventDefault()
                      togglePinned(chat.id, !chat.pinned)
                    }}
                    type="button"
                    aria-label={chat.pinned ? "Unpin" : "Pin"}
                  >
                    {chat.pinned ? (
                      <PushPinSlashIcon className="size-4" />
                    ) : (
                      <PushPinIcon className="size-4" />
                    )}
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="text-muted-foreground hover:text-foreground size-8 pointer-coarse:size-11"
                    aria-label="Rename chat"
                    onClick={(e) => {
                      e.preventDefault()
                      handleEdit(chat)
                    }}
                    type="button"
                  >
                    <PencilSimple className="size-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="text-muted-foreground hover:text-destructive size-8 pointer-coarse:size-11"
                    aria-label="Delete chat"
                    onClick={(e) => {
                      e.preventDefault()
                      handleDelete(chat.id)
                    }}
                    type="button"
                  >
                    <TrashSimple className="size-4" />
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    ),
    [
      handleOpenChange,
      params.chatId,
      editingId,
      deletingId,
      editTitle,
      handleSaveEdit,
      handleCancelEdit,
      handleConfirmDelete,
      handleCancelDelete,
      handleEdit,
      handleDelete,
      togglePinned,
    ]
  )

  return (
    <Drawer open={isOpen} onOpenChange={handleOpenChange}>
      {trigger && (
        <Tooltip>
          <TooltipTrigger asChild>
            <DrawerTrigger asChild>{trigger}</DrawerTrigger>
          </TooltipTrigger>
          <TooltipContent>History</TooltipContent>
        </Tooltip>
      )}
      <DrawerContent>
        <div className="flex h-dvh max-h-[80dvh] flex-col">
          <div className="border-border shrink-0 border-b px-4 pb-4">
            <div className="mb-2 flex items-center justify-between">
              <DrawerTitle className="text-base font-medium">Search chats</DrawerTitle>
              <DrawerDescription className="sr-only">
                Find a conversation by title.
              </DrawerDescription>
              <DrawerClose asChild>
                <Button type="button" size="icon" variant="ghost" className="size-11 rounded-full" aria-label="Close chat search">
                  <X className="size-4" />
                </Button>
              </DrawerClose>
            </div>
            <div className="relative">
              <Input
                aria-label="Search by chat title"
                placeholder="Search by chat title"
                className="h-11 rounded-xl ps-10 text-base"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <MagnifyingGlass aria-hidden="true" className="text-muted-icon pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2" />
            </div>
          </div>

          <ScrollArea className="min-h-0 flex-1">
            <div className="flex flex-col space-y-6 px-4 pt-4 pb-8">
              {filteredChat.length === 0 ? (
                <div className="text-muted-foreground py-4 text-center text-sm">
                  {searchQuery ? "No matching chats" : "No chats yet"}
                </div>
              ) : searchQuery ? (
                // When searching, display a flat list without grouping
                <div className="space-y-2">
                  {filteredChat.map((chat) => renderChatItem(chat))}
                </div>
              ) : (
                <>
                  {pinnedChats.length > 0 && (
                    <div className="space-y-0.5">
                      <h3 className="text-muted-foreground flex items-center gap-1 pl-2 text-sm font-medium">
                        <PushPinIcon className="size-3" />
                        Pinned
                      </h3>
                      <div className="space-y-2">
                        {pinnedChats.map((chat) => renderChatItem(chat))}
                      </div>
                    </div>
                  )}
                  {groupedChats?.map((group) => (
                    <div key={group.name} className="space-y-0.5">
                      <h3 className="text-muted-foreground pl-2 text-sm font-medium">
                        {group.name}
                      </h3>
                      <div className="space-y-2">
                        {group.chats.map((chat) => renderChatItem(chat))}
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          </ScrollArea>
        </div>
      </DrawerContent>
    </Drawer>
  )
}
