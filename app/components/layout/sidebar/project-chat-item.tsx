"use client"

import { useBreakpoint } from "@/app/hooks/use-breakpoint"
import useClickOutside from "@/app/hooks/use-click-outside"
import { useChats } from "@/lib/chat-store/chats/provider"
import { Chat } from "@/lib/chat-store/types"
import { cn } from "@/lib/utils"
import { ChatCircleIcon, Check, X } from "@phosphor-icons/react"
import Link from "next/link"
import { useCallback, useMemo, useRef, useState } from "react"
import { SidebarItemMenu } from "./sidebar-item-menu"

type ProjectChatItemProps = {
  chat: Chat
  formatDate: (dateString: string) => string
}

export function ProjectChatItem({ chat, formatDate }: ProjectChatItemProps) {
  const [isEditing, setIsEditing] = useState(false)
  const [editTitle, setEditTitle] = useState(chat.title || "")
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const lastChatTitleRef = useRef(chat.title)
  const { updateTitle } = useChats()
  const isMobile = useBreakpoint(768)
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
  const displayTitle = useMemo(
    () => chat.title || "Untitled Chat",
    [chat.title]
  )

  const containerClassName = useMemo(
    () =>
      cn(
        "hover:bg-accent focus-within:bg-accent focus-within:ring-ring group/chat ease-standard relative rounded-[10px] transition-colors duration-(--duration-hover) focus-within:ring-[3px] focus-within:ring-inset",
        isEditing || isMenuOpen ? "bg-accent" : ""
      ),
    [isEditing, isMenuOpen]
  )

  const menuClassName = useMemo(
    () =>
      cn(
        "absolute top-1/2 right-2 -translate-y-1/2 opacity-0 transition-opacity group-focus-within/chat:opacity-100 group-hover/chat:opacity-100",
        isMobile && "opacity-100 group-hover/chat:opacity-100"
      ),
    [isMobile]
  )

  if (isEditing) {
    return (
      <div
        className={containerClassName}
        onClick={handleContainerClick}
        ref={containerRef}
      >
        <div className="flex min-h-9 items-center gap-3 py-2 pr-2 pl-3 pointer-coarse:min-h-11">
          <span className="text-muted-foreground grid size-[18px] shrink-0 place-items-center">
            <ChatCircleIcon size={18} />
          </span>
          <input
            ref={inputRef}
            value={editTitle}
            onChange={handleInputChange}
            className="text-primary flex-1 bg-transparent text-[0.9375rem] font-medium focus:outline-none pointer-coarse:text-base"
            onKeyDown={handleKeyDown}
            aria-label="Chat title"
            autoFocus
          />
          <div className="ml-2 flex gap-1">
            <button
              onClick={handleSaveClick}
              className="hover:bg-secondary text-muted-foreground hover:text-primary flex size-11 items-center justify-center rounded-md p-1 ease-standard transition-colors duration-(--duration-hover) pointer-coarse:size-11 [@media(hover:hover)_and_(pointer:fine)]:size-6"
              type="button"
              aria-label="Save name"
            >
              <Check size={12} weight="bold" />
            </button>
            <button
              onClick={handleCancelClick}
              className="hover:bg-secondary text-muted-foreground hover:text-primary flex size-11 items-center justify-center rounded-md p-1 ease-standard transition-colors duration-(--duration-hover) pointer-coarse:size-11 [@media(hover:hover)_and_(pointer:fine)]:size-6"
              type="button"
              aria-label="Cancel rename"
            >
              <X size={12} weight="bold" />
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      className={containerClassName}
      onClick={handleContainerClick}
      ref={containerRef}
    >
      <Link
        href={`/c/${chat.id}`}
        className="flex min-h-9 items-center gap-3 rounded-[10px] py-2 pr-12 pl-3 outline-none pointer-coarse:min-h-11"
        onClick={handleLinkClick}
        prefetch
      >
        <span className="text-muted-foreground grid size-[18px] shrink-0 place-items-center">
          <ChatCircleIcon size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[0.9375rem] font-medium">
            {displayTitle}
          </span>
          <span className="text-muted-foreground block text-[0.8125rem]">
            {chat.updated_at
              ? formatDate(chat.updated_at)
              : chat.created_at
                ? formatDate(chat.created_at)
                : null}
          </span>
        </span>
      </Link>

      <div className={menuClassName} key={chat.id}>
        <SidebarItemMenu
          chat={chat}
          onStartEditing={handleStartEditing}
          onMenuOpenChange={handleMenuOpenChange}
        />
      </div>
    </div>
  )
}
