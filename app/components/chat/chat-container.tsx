"use client"

import { Chat } from "./chat"

export function ChatContainer({
  greeting,
  greetingName,
}: {
  greeting?: string
  greetingName?: string | null
}) {
  return <Chat greeting={greeting} greetingName={greetingName} />
}
