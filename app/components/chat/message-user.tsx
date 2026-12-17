"use client"

import { FileGlyph, fileExtension } from "@/app/components/chat-input/file-items"
import { COMPOSER_MAX_WIDTH } from "@/app/components/chat-input/composer-styles"
import {
  MessageAction,
  MessageActions,
  Message as MessageContainer,
  MessageContent,
} from "@/components/prompt-kit/message"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { textFromAttachmentUrl } from "@/lib/orlon/attachments"
import { isSupabaseEnabled } from "@/lib/supabase/config"
import { cn } from "@/lib/utils"
import { useChatLanguage } from "@/lib/user-preference-store/device-values"
import { Message as MessageType } from "@ai-sdk/react"
import { Copy, Pencil, PencilOff } from "lucide-react"
import React, { useEffect, useRef, useState } from "react"
import { MESSAGE_ACTION_BUTTON } from "./action-styles"
import { AttachmentImages } from "./attachment-images"
import { SuccessCheck } from "./success-check"

const getTextFromDataUrl = (dataUrl: string) => textFromAttachmentUrl(dataUrl)

export type MessageUserProps = {
  attachments?: MessageType["experimental_attachments"]
  children: string
  copied: boolean
  copyToClipboard: () => void
  id: string
  className?: string
  onReload?: () => void
  onEdit?: (id: string, newText: string) => void
  messageGroupId?: string | null
  isUserAuthenticated?: boolean
  animateIn?: boolean
}

export function MessageUser({
  attachments,
  children,
  copied,
  copyToClipboard,
  id,
  className,
  onEdit,
  messageGroupId,
  animateIn = true,
}: MessageUserProps) {
  const { shared, language } = useChatLanguage()
  const [editInput, setEditInput] = useState(children)
  const [isEditing, setIsEditing] = useState(false)
  // Phones: a tap on the message opens its actions; they take no room before.
  const [actionsOpen, setActionsOpen] = useState(false)
  const contentRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const handleEditCancel = () => {
    setIsEditing(false)
    setEditInput(children)
  }

  const handleSave = async () => {
    if (!editInput.trim()) return
    const UUIDLength = 36

    try {
      if (isSupabaseEnabled && id && id.length !== UUIDLength) {
        // Message IDs failed to sync
        toast({
          title: "Oops, something went wrong",
          description: "Please refresh your browser and try again.",
          status: "error",
        })
        return
      }
      onEdit?.(id, editInput)
    } catch {
      setEditInput(children) // Reset on failure
    } finally {
      setIsEditing(false)
    }
  }

  const handleEditStart = async () => {
    setIsEditing(true)
    setEditInput(children)
  }

  useEffect(() => {
    if (!isEditing) return
    const editTextarea = textareaRef.current
    if (!editTextarea) return
    editTextarea.style.height = "auto"
    editTextarea.style.height = `${Math.min(editTextarea.scrollHeight, editTextarea.scrollHeight)}px`
  }, [editInput, isEditing])

  return (
    <MessageContainer
      tabIndex={-1}
      data-sent-message=""
      data-chat-message={id}
      className={cn(
        "group flex w-full flex-col items-end gap-0 px-4 pb-4 outline-none md:px-6",
        COMPOSER_MAX_WIDTH,
        className
      )}
    >
      <AttachmentImages
        pictures={(attachments ?? [])
          .filter((a) => a.contentType?.startsWith("image"))
          .map((a) => ({ url: a.url, name: a.name }))}
      />
      {attachments
        ?.filter((a) => !a.contentType?.startsWith("image"))
        .map((attachment, index) => {
          const ext = fileExtension(attachment.name || "FILE")
          const preview = attachment.contentType?.startsWith("text")
            ? getTextFromDataUrl(attachment.url).trim().slice(0, 600)
            : ""
          return (
            <div
              key={`${attachment.name}-${index}`}
              className="mb-1 flex w-[132px] flex-col justify-end"
              title={attachment.name}
            >
              <div className="border-border/60 bg-muted/30 flex h-[128px] flex-col overflow-hidden rounded-2xl border shadow-[0_1px_6px_-2px_rgb(0_0_0/0.06)]">
                {preview ? (
                  <div className="bg-card border-border/50 mx-2 mt-2 flex min-h-0 flex-1 overflow-hidden rounded-t-lg border border-b-0 px-2 pt-1.5 shadow-[0_1px_4px_-1px_rgb(0_0_0/0.08)]">
                    <pre className="text-muted-foreground/90 font-mono text-[9px] leading-[1.45] break-words whitespace-pre-wrap [mask-image:linear-gradient(to_bottom,black_65%,transparent)]">
                      {preview}
                    </pre>
                  </div>
                ) : (
                  <div className="text-muted-foreground/70 grid min-h-0 flex-1 place-items-center">
                    <FileGlyph ext={ext} type={attachment.contentType} className="size-7 opacity-80 [&]:stroke-[1.2]" />
                  </div>
                )}
                <div className="border-border/50 bg-card flex h-8 shrink-0 items-center gap-1 border-t px-2">
                  <FileGlyph ext={ext} type={attachment.contentType} className="size-3.5" />
                  <span className="min-w-0 flex-1 truncate text-[11px] leading-4 font-medium">{attachment.name}</span>
                </div>
              </div>
            </div>
          )
        })}
      <div
        onClick={(event) => {
          if (!window.matchMedia("(pointer: coarse)").matches) return
          const target = event.target as HTMLElement
          if (!target.closest(".orlon-user-bubble") || target.closest("a")) return
          if (window.getSelection()?.toString()) return
          setActionsOpen((open) => !open)
        }}
        className="flex w-full flex-col items-end [@media(hover:hover)_and_(pointer:fine)]:flex-row [@media(hover:hover)_and_(pointer:fine)]:items-center [@media(hover:hover)_and_(pointer:fine)]:justify-end [@media(hover:hover)_and_(pointer:fine)]:gap-1">
      {isEditing ? (
        <div
          className="bg-accent relative flex w-full max-w-xl min-w-[min(100%,280px)] flex-col gap-2 rounded-3xl px-5 py-2.5"
          style={{
            width: Math.max(contentRef.current?.offsetWidth ?? 0, 320),
          }}
        >
          <textarea
            ref={textareaRef}
            lang={language}
            aria-label={shared.edit}
            className="focus-visible:ring-ring w-full resize-none rounded-md bg-transparent text-base outline-none focus-visible:ring-[3px] md:text-sm"
            value={editInput}
            onChange={(e) => setEditInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault()
                handleSave()
              }
              if (e.key === "Escape") {
                handleEditCancel()
              }
            }}
            autoFocus
            style={{
              maxHeight: "50vh",
              overflowY: "auto",
            }}
          />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" className="min-h-11 pointer-coarse:min-h-11 [@media(hover:hover)_and_(pointer:fine)]:min-h-8" onClick={handleEditCancel}>
              Cancel
            </Button>
            <Button size="sm" className="min-h-11 pointer-coarse:min-h-11 [@media(hover:hover)_and_(pointer:fine)]:min-h-8" onClick={handleSave} disabled={!editInput.trim()}>
              Save
            </Button>
          </div>
        </div>
      ) : children.trim() ? (
        <MessageContent
          className={cn(
            "orlon-user-bubble bg-accent/80 border-(--edge) prose dark:prose-invert orlon-reply-type text-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.35),0_2px_10px_-4px_rgb(0_0_0/0.08)] dark:border-white/[0.11] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.07),0_6px_18px_-8px_rgb(0_0_0/0.55)] relative max-w-[84%] rounded-[20px] rounded-tr-[6px] border px-3.5 py-2 motion-reduce:animate-none sm:max-w-[70%] [&_li]:my-0 [&_ol]:my-0 [&_p]:my-0 [&_ul]:my-0",
            animateIn && "orlon-msg-user-in"
          )}
          markdown={true}
          markdownFallback={children}
          ref={contentRef}
          components={{
            code: ({ children }) => <React.Fragment>{children}</React.Fragment>,
            pre: ({ children }) => <React.Fragment>{children}</React.Fragment>,
            h1: ({ children }) => <p>{children}</p>,
            h2: ({ children }) => <p>{children}</p>,
            h3: ({ children }) => <p>{children}</p>,
            h4: ({ children }) => <p>{children}</p>,
            h5: ({ children }) => <p>{children}</p>,
            h6: ({ children }) => <p>{children}</p>,
            p: ({ children }) => <p>{children}</p>,
            li: ({ children }) => <p>- {children}</p>,
            ul: ({ children }) => <React.Fragment>{children}</React.Fragment>,
            ol: ({ children }) => <React.Fragment>{children}</React.Fragment>,
          }}
        >
          {children}
        </MessageContent>
      ) : null}
      {!isEditing && (
      <div
        // With a mouse they wait beside the message; on touch they unfold
        // below it. Either way they reserve no empty row.
        className={cn(
          "ease-standard grid shrink-0 transition-[grid-template-rows,opacity] duration-(--duration-dialog)",
          actionsOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
          "[@media(hover:hover)_and_(pointer:fine)]:order-first [@media(hover:hover)_and_(pointer:fine)]:grid-rows-[1fr] [@media(hover:hover)_and_(pointer:fine)]:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:duration-(--duration-hover) [@media(hover:hover)_and_(pointer:fine)]:group-focus-within:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-100"
        )}
      >
      <MessageActions className="flex min-h-0 gap-0.5 overflow-hidden [@media(hover:hover)_and_(pointer:fine)]:overflow-visible">
        <MessageAction tooltip={copied ? shared.copied : shared.copy} side="bottom">
          <button
            className={MESSAGE_ACTION_BUTTON}
            lang={language}
            aria-label={copied ? shared.copied : shared.copy}
            data-icon-motion="ph-copy"
            onClick={copyToClipboard}
            type="button"
          >
            {copied ? <SuccessCheck /> : <Copy className="size-4" strokeWidth={1.8} />}
          </button>
        </MessageAction>
        {messageGroupId === null && (
          <MessageAction
            tooltip={isEditing ? shared.cancelEdit : shared.edit}
            side="bottom"
            delayDuration={0}
          >
            <button
              className={MESSAGE_ACTION_BUTTON}
              lang={language}
              aria-label={isEditing ? shared.cancelEdit : shared.edit}
              data-edit-message={isEditing ? undefined : ""}
              data-icon-motion="pencil"
              onClick={isEditing ? handleEditCancel : handleEditStart}
              type="button"
            >
              {isEditing ? (
                <PencilOff className="size-4" strokeWidth={1.8} />
              ) : (
                <Pencil className="size-4" strokeWidth={1.8} />
              )}
            </button>
          </MessageAction>
        )}
      </MessageActions>
      </div>
      )}
      </div>
    </MessageContainer>
  )
}
