"use client"

import { useSidebarToggle } from "@/app/components/layout/sidebar/use-sidebar-toggle"
import { ThinkingEffortControl } from "@/components/common/model-selector/thinking-effort"
import { SquishSwitch } from "@/components/ui/squish-switch"
import { useDevicePreference } from "@/lib/user-preference-store/device"
import { useUserPreferences } from "@/lib/user-preference-store/provider"
import { cn } from "@/lib/utils"
import { useId } from "react"
import { Group } from "../account/shared"

export function ToggleRow({
  title,
  description,
  checked,
  disabled,
  onChange,
}: {
  title: string
  description: string
  checked: boolean
  disabled?: boolean
  onChange: (value: boolean) => void
}) {
  const id = useId()
  return (
    // The whole row is the target, not just the switch.
    <label
      htmlFor={id}
      className={cn(
        "flex min-h-16 items-center justify-between gap-4 px-4 py-3 transition-colors duration-(--duration-hover)",
        disabled ? "cursor-default opacity-60" : "hover:bg-accent active:bg-selected cursor-pointer"
      )}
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
        disabled={disabled}
        onChange={onChange}
        ariaLabel={title}
      />
    </label>
  )
}

export function InteractionPreferences() {
  const [enterToSend, setEnterToSend] = useDevicePreference("enter-to-send")
  const [attachPastes, setAttachPastes] = useDevicePreference("attach-long-pastes")
  const { open, setSidebarOpen } = useSidebarToggle()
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
          title="Enter to send"
          description="Turn off to write a new line with Enter. Use Ctrl or Command with Enter to send."
          checked={enterToSend}
          onChange={setEnterToSend}
        />
        <ToggleRow
          title="Attach long pastes"
          description="Add long text or code as a file to keep the composer easy to read."
          checked={attachPastes}
          onChange={setAttachPastes}
        />
        <ToggleRow
          title="Prompt suggestions"
          description="Show starter prompts and optional suggestions as you type."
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
          title="Open desktop sidebar"
          description="Keep navigation and recent chats visible on larger screens."
          checked={open}
          onChange={setSidebarOpen}
        />
        <ToggleRow
          title="Conversation previews"
          description="A preview of each chat when you search your history."
          checked={preferences.showConversationPreviews}
          onChange={setShowConversationPreviews}
        />
      </Group>
      <Group
        label="Reasoning"
        index={2}
        footer="Applies when the selected chat model supports adjustable reasoning."
      >
        <ThinkingEffortControl showDefault className="border-0 px-4 py-3" />
      </Group>
    </div>
  )
}
