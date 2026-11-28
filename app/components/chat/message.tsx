import { toast } from "@/components/ui/toast"
import { copyText } from "@/lib/clipboard"
import { Message as MessageType } from "@ai-sdk/react"
import React, { useState } from "react"
import { MessageAssistant } from "./message-assistant"
import { MessageUser } from "./message-user"

type MessageProps = {
  variant: MessageType["role"]
  children: string
  id: string
  attachments?: MessageType["experimental_attachments"]
  isLast?: boolean
  /** The person's next message, for Smart UI selections. */
  reply?: string | null
  onDelete: (id: string) => void
  onEdit: (id: string, newText: string) => Promise<void> | void
  onReload: () => void
  hasScrollAnchor?: boolean
  parts?: MessageType["parts"]
  /** Structured data streamed with a reply (e.g. Discover listings). */
  annotations?: MessageType["annotations"]
  status?: "streaming" | "ready" | "submitted" | "error"
  className?: string
  onQuote?: (text: string, messageId: string) => void
  messageGroupId?: string | null
  isUserAuthenticated?: boolean
}

export function Message({
  variant,
  children,
  id,
  attachments,
  isLast,
  reply,
  onEdit,
  onReload,
  hasScrollAnchor,
  parts,
  annotations,
  status,
  className,
  onQuote,
  messageGroupId,
  isUserAuthenticated,
}: MessageProps) {
  const [copied, setCopied] = useState(false)

  const copyToClipboard = async () => {
    if (await copyText(children)) {
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } else {
      toast({
        title: "Couldn't copy the response.",
        status: "error",
      })
    }
  }

  if (variant === "user") {
    return (
      <MessageUser
        copied={copied}
        copyToClipboard={copyToClipboard}
        onReload={onReload}
        onEdit={onEdit}
        id={id}
        hasScrollAnchor={hasScrollAnchor}
        attachments={attachments}
        className={className}
        messageGroupId={messageGroupId}
        isUserAuthenticated={isUserAuthenticated}
      >
        {children}
      </MessageUser>
    )
  }

  if (variant === "assistant") {
    return (
      <MessageAssistant
        copied={copied}
        copyToClipboard={copyToClipboard}
        onReload={onReload}
        isLast={isLast}
        reply={reply ?? null}
        hasScrollAnchor={hasScrollAnchor}
        parts={parts}
        annotations={annotations}
        status={status}
        className={className}
        messageId={id}
        onQuote={onQuote}
      >
        {children}
      </MessageAssistant>
    )
  }

  return null
}
