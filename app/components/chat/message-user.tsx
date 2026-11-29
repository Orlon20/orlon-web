"use client"

import { COMPOSER_MAX_WIDTH } from "@/app/components/chat-input/composer-styles"
import {
  MorphingDialog,
  MorphingDialogClose,
  MorphingDialogContainer,
  MorphingDialogContent,
  MorphingDialogImage,
  MorphingDialogTrigger,
} from "@/components/motion-primitives/morphing-dialog"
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
import { Message as MessageType } from "@ai-sdk/react"
import {
  Copy,
  PencilSimpleIcon,
  PencilSimpleSlashIcon,
} from "@phosphor-icons/react"
import Image from "next/image"
import React, { useEffect, useRef, useState } from "react"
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
}: MessageUserProps) {
  const [editInput, setEditInput] = useState(children)
  const [isEditing, setIsEditing] = useState(false)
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
      // Focusable by tap, so phones reveal this message's actions on demand.
      tabIndex={-1}
      className={cn(
        "group flex w-full flex-col items-end gap-0.5 px-3 pb-1.5 outline-none md:px-6 md:pb-2",
        COMPOSER_MAX_WIDTH,
        className
      )}
    >
      {attachments?.map((attachment, index) => (
        <div
          className="flex flex-row gap-2"
          key={`${attachment.name}-${index}`}
        >
          {attachment.contentType?.startsWith("image") ? (
            <MorphingDialog
              transition={{
                type: "spring",
                stiffness: 280,
                damping: 18,
                mass: 0.3,
              }}
            >
              <MorphingDialogTrigger className="z-10">
                <Image
                  className="mb-1 w-40 rounded-md"
                  key={attachment.name}
                  src={attachment.url}
                  alt={attachment.name || "Attachment"}
                  width={160}
                  height={120}
                />
              </MorphingDialogTrigger>
              <MorphingDialogContainer>
                <MorphingDialogContent className="relative rounded-lg">
                  <MorphingDialogImage
                    src={attachment.url}
                    alt={attachment.name || ""}
                    className="max-h-[90vh] max-w-[90vw] object-contain"
                  />
                </MorphingDialogContent>
                <MorphingDialogClose className="text-primary" />
              </MorphingDialogContainer>
            </MorphingDialog>
          ) : attachment.contentType?.startsWith("text") ? (
            <div className="text-primary mb-3 h-24 w-40 overflow-hidden rounded-md border p-2 text-xs">
              {getTextFromDataUrl(attachment.url)}
            </div>
          ) : null}
        </div>
      ))}
      {isEditing ? (
        <div
          className="bg-accent relative flex w-full max-w-xl min-w-[180px] flex-col gap-2 rounded-3xl px-5 py-2.5"
          style={{
            width: contentRef.current?.offsetWidth,
          }}
        >
          <textarea
            ref={textareaRef}
            className="w-full resize-none bg-transparent outline-none"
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
            <Button size="sm" variant="ghost" onClick={handleEditCancel}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleSave} disabled={!editInput.trim()}>
              Save
            </Button>
          </div>
        </div>
      ) : children.trim() ? (
        <MessageContent
          className="bg-accent/90 border-border/55 prose dark:prose-invert orlon-reply-type text-foreground animate-in fade-in-0 slide-in-from-bottom-1 relative max-w-[84%] rounded-2xl border px-3.5 py-2 leading-[1.5] shadow-xs duration-(--duration-dialog) motion-reduce:animate-none sm:max-w-[70%] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.045),0_4px_16px_-6px_rgba(0,0,0,0.4)] [&_li]:my-0 [&_ol]:my-0 [&_p]:my-0 [&_ul]:my-0"
          markdown={true}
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
      <MessageActions className="flex gap-0 transition-opacity duration-150 max-md:pointer-events-none max-md:opacity-0 max-md:group-focus-within:pointer-events-auto max-md:group-focus-within:opacity-100 md:opacity-0 md:duration-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
        <MessageAction tooltip={copied ? "Copied!" : "Copy text"} side="bottom">
          <button
            className="hover:bg-accent text-muted-icon hover:text-foreground focus-visible:ring-ring active:bg-accent flex size-8 items-center justify-center rounded-lg bg-transparent transition outline-none focus-visible:ring-[3px]"
            aria-label="Copy text"
            data-icon-motion="ph-copy"
            onClick={copyToClipboard}
            type="button"
          >
            {copied ? <SuccessCheck /> : <Copy className="size-4" />}
          </button>
        </MessageAction>
        {messageGroupId === null && (
          <MessageAction
            tooltip={isEditing ? "Cancel edit" : "Edit message"}
            side="bottom"
            delayDuration={0}
          >
            <button
              className="hover:bg-accent text-muted-icon hover:text-foreground focus-visible:ring-ring active:bg-accent flex size-8 items-center justify-center rounded-lg bg-transparent transition outline-none focus-visible:ring-[3px]"
              aria-label={isEditing ? "Cancel edit" : "Edit message"}
              data-icon-motion="pencil"
              onClick={isEditing ? handleEditCancel : handleEditStart}
              type="button"
            >
              {isEditing ? (
                <PencilSimpleSlashIcon className="size-4" />
              ) : (
                <PencilSimpleIcon className="size-4" />
              )}
            </button>
          </MessageAction>
        )}
      </MessageActions>
    </MessageContainer>
  )
}
