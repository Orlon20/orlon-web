import useClickOutside from "@/app/hooks/use-click-outside"
import { useChats } from "@/lib/chat-store/chats/provider"
import { Chat } from "@/lib/chat-store/types"
import { cn } from "@/lib/utils"
import { Check, X } from "@phosphor-icons/react"
import Link from "next/link"
import { useCallback, useMemo, useRef, useState } from "react"
import { NAV_TRANSITION } from "./nav-styles"
import { SidebarItemMenu } from "./sidebar-item-menu"

type SidebarItemProps = {
  chat: Chat
  currentChatId: string
}

export function SidebarItem({ chat, currentChatId }: SidebarItemProps) {
  const [isEditing, setIsEditing] = useState(false)
  const [editTitle, setEditTitle] = useState(chat.title || "")
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const lastChatTitleRef = useRef(chat.title)
  const { updateTitle } = useChats()
  const containerRef = useRef<HTMLDivElement | null>(null)

  if (!isEditing && lastChatTitleRef.current !== chat.title) {
    lastChatTitleRef.current = chat.title
    setEditTitle(chat.title || "")
  }

  const handleStartEditing = useCallback(() => {
    setIsEditing(true)
    setEditTitle(chat.title || "")

    requestAnimationFrame(() => {
      if (inputRef.current) {
        inputRef.current.focus()
        inputRef.current.select()
      }
    })
  }, [chat.title])

  const handleSave = useCallback(async () => {
    setIsEditing(false)
    setIsMenuOpen(false)
    await updateTitle(chat.id, editTitle)
  }, [chat.id, editTitle, updateTitle])

  const handleCancel = useCallback(() => {
    setEditTitle(chat.title || "")
    setIsEditing(false)
    setIsMenuOpen(false)
  }, [chat.title])

  const handleMenuOpenChange = useCallback((open: boolean) => {
    setIsMenuOpen(open)
  }, [])

  const handleClickOutside = useCallback(() => {
    if (isEditing) {
      handleSave()
    }
  }, [isEditing, handleSave])

  useClickOutside(containerRef, handleClickOutside)

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setEditTitle(e.target.value)
    },
    []
  )

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") {
        e.preventDefault()
        handleSave()
      } else if (e.key === "Escape") {
        e.preventDefault()
        handleCancel()
      }
    },
    [handleSave, handleCancel]
  )

  const handleContainerClick = useCallback(
    (e: React.MouseEvent) => {
      if (isEditing) {
        e.stopPropagation()
      }
    },
    [isEditing]
  )

  const handleSaveClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      handleSave()
    },
    [handleSave]
  )

  const handleCancelClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      handleCancel()
    },
    [handleCancel]
  )

  const handleLinkClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation()
  }, [])

  // Memoize computed values
  const isActive = useMemo(
    () => chat.id === currentChatId || isEditing || isMenuOpen,
    [chat.id, currentChatId, isEditing, isMenuOpen]
  )

  const displayTitle = useMemo(
    () => chat.title || "Untitled Chat",
    [chat.title]
  )

  const containerClassName = useMemo(
    () =>
      cn(
        "hover:bg-accent/50 focus-within:bg-accent/45 focus-within:ring-ring/35 group/chat relative w-full rounded-[10px] outline-none focus-within:ring-[3px] focus-within:ring-inset max-md:rounded-xl",
        NAV_TRANSITION,
        isActive && "bg-selected hover:bg-selected focus-within:bg-selected"
      ),
    [isActive]
  )

  const menuClassName = useMemo(
    () =>
      cn(
        "absolute top-0 right-0 flex h-full w-10 items-center justify-center opacity-0 transition-opacity group-focus-within/chat:opacity-100 group-hover/chat:opacity-100",
        // Touch has no hover: the open chat keeps its menu visible; other
        // rows reveal theirs on focus, so the list stays a clean column.
        isActive && "opacity-100"
      ),
    [isActive]
  )

  return (
    <div
      className={containerClassName}
      onClick={handleContainerClick}
      ref={containerRef}
    >
      {isEditing ? (
        <div className="bg-selected flex h-10 items-center rounded-[10px] pr-1 pl-3 max-md:h-11 max-md:rounded-xl">
          <input
            ref={inputRef}
            value={editTitle}
            onChange={handleInputChange}
            aria-label="Chat title"
            className="text-foreground max-h-full w-full min-w-0 bg-transparent text-[0.9375rem] focus:outline-none max-md:text-[1rem]"
            onKeyDown={handleKeyDown}
            autoFocus
          />
          <div className="flex gap-0.5">
            <button
              onClick={handleSaveClick}
              className="text-muted-icon hover:text-foreground hover:bg-accent/50 ease-standard flex size-7 items-center justify-center rounded-md p-1 transition-colors duration-(--duration-hover) max-md:size-9"
              type="button"
              aria-label="Save title"
            >
              <Check size={16} weight="bold" />
            </button>
            <button
              onClick={handleCancelClick}
              className="text-muted-icon hover:text-foreground hover:bg-accent/50 ease-standard flex size-7 items-center justify-center rounded-md p-1 transition-colors duration-(--duration-hover) max-md:size-9"
              type="button"
              aria-label="Cancel rename"
            >
              <X size={16} weight="bold" />
            </button>
          </div>
        </div>
      ) : (
        <>
          <Link
            href={`/c/${chat.id}`}
            className="block w-full rounded-[10px] outline-none max-md:rounded-xl"
            prefetch
            onClick={handleLinkClick}
            aria-current={chat.id === currentChatId ? "page" : undefined}
          >
            <div
              className={cn(
                // A fixed gutter for the action button: titles end in a clean
                // ellipsis before it and never shift when it appears.
                "text-foreground/90 truncate py-2.5 pr-10 pl-3 text-[0.9375rem] leading-5 max-md:py-2.5 max-md:pr-12 max-md:text-[1rem] max-md:leading-6",
                isActive && "text-foreground"
              )}
              title={displayTitle}
            >
              {displayTitle}
            </div>
          </Link>

          <div className={menuClassName} key={chat.id}>
            <SidebarItemMenu
              chat={chat}
              onStartEditing={handleStartEditing}
              onMenuOpenChange={handleMenuOpenChange}
            />
          </div>
        </>
      )}
    </div>
  )
}
