import { toast } from "@/components/ui/toast"
import { copyText } from "@/lib/clipboard"
import { displayAssistantText } from "@/lib/orlon/chat-annotations"
import { Message as MessageType } from "@ai-sdk/react"
import dynamic from "next/dynamic"
import { useState } from "react"
import { MessageUser } from "./message-user"
import { ModelStatus } from "./search-activity"

const MessageAssistant = dynamic(
  () => import("./message-assistant").then((mod) => mod.MessageAssistant),
  { loading: () => <ModelStatus label="Loading response" /> }
)

type MessageProps = {
  variant: MessageType["role"]
  children: string
  id: string
  attachments?: MessageType["experimental_attachments"]
  isLast?: boolean
  animateIn?: boolean
  /** The person's next message, for Smart UI selections. */
  reply?: string | null
  onDelete: (id: string) => void
  onEdit: (id: string, newText: string) => Promise<void> | void
  onReload: () => void
  parts?: MessageType["parts"]
  /** Structured data streamed with a reply (e.g. Discover listings). */
  annotations?: MessageType["annotations"]
  status?: "streaming" | "ready" | "submitted" | "error"
  className?: string
  messageGroupId?: string | null
  isUserAuthenticated?: boolean
}

export function Message({
  variant,
  children,
  id,
  attachments,
  isLast,
  animateIn = true,
  reply,
  onEdit,
  onReload,
  parts,
  annotations,
  status,
  className,
  messageGroupId,
  isUserAuthenticated,
}: MessageProps) {
  const [copied, setCopied] = useState(false)

  const copyToClipboard = async () => {
    const textToCopy =
      variant === "assistant"
        ? displayAssistantText(children, annotations)
        : children
    if (await copyText(textToCopy)) {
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
        attachments={attachments}
        animateIn={animateIn}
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
        animateIn={animateIn}
        reply={reply ?? null}
        parts={parts}
        annotations={annotations}
        status={status}
        className={className}
        messageId={id}
      >
        {children}
      </MessageAssistant>
    )
  }

  return null
}
