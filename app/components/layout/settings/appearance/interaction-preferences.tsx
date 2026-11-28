"use client"

import { SquishSwitch } from "@/components/ui/squish-switch"
import { useUserPreferences } from "@/lib/user-preference-store/provider"
import { useId } from "react"
import { Group } from "../account/shared"

function ToggleRow({
  title,
  description,
  checked,
  onChange,
}: {
  title: string
  description: string
  checked: boolean
  onChange: (value: boolean) => void
}) {
  const id = useId()
  return (
    // The whole row is the target, not just the switch.
    <label
      htmlFor={id}
      className="hover:bg-accent/50 active:bg-accent/75 flex min-h-16 cursor-pointer items-center justify-between gap-4 px-4 py-3 transition-colors duration-(--duration-hover)"
    >
      <span className="min-w-0">
        <span className="block text-[15px]">{title}</span>
        <span className="text-muted-foreground block text-[0.875rem] leading-5">
          {description}
        </span>
      </span>
      <SquishSwitch
        id={id}
        checked={checked}
        onChange={onChange}
        ariaLabel={title}
      />
    </label>
  )
}

export function InteractionPreferences() {
  const {
    preferences,
    setPromptSuggestions,
    setShowToolInvocations,
    setShowConversationPreviews,
    setDismissKeyboardAfterSend,
  } = useUserPreferences()

  return (
    <div className="flex flex-col gap-7 pb-12">
      <Group label="Chat">
        <ToggleRow
          title="Prompt suggestions"
          description="Suggested prompts when you start a new conversation."
          checked={preferences.promptSuggestions}
          onChange={setPromptSuggestions}
        />
        <ToggleRow
          title="Tool details"
          description="What tools did while answering, shown in the conversation."
          checked={preferences.showToolInvocations}
          onChange={setShowToolInvocations}
        />
        <ToggleRow
          title="Dismiss keyboard after sending"
          description="Close the on-screen keyboard when a message is sent."
          checked={preferences.dismissKeyboardAfterSend}
          onChange={setDismissKeyboardAfterSend}
        />
      </Group>
      <Group label="History" index={1}>
        <ToggleRow
          title="Conversation previews"
          description="A preview of each chat when you search your history."
          checked={preferences.showConversationPreviews}
          onChange={setShowConversationPreviews}
        />
      </Group>
    </div>
  )
}
