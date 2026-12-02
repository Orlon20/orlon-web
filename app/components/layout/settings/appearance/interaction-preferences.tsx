"use client"

import { useSidebarToggle } from "@/app/components/layout/sidebar/use-sidebar-toggle"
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
        disabled ? "cursor-default" : "hover:bg-accent active:bg-selected cursor-pointer"
      )}
    >
      <span className="min-w-0">
        <span className={cn("block text-sm font-medium", disabled && "text-muted-foreground")}>{title}</span>
        <span id={`${id}-description`} className="text-muted-foreground mt-0.5 block text-sm leading-5">
          {description}
        </span>
      </span>
      <SquishSwitch
        id={id}
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        ariaLabel={title}
        ariaDescribedBy={`${id}-description`}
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
    <div className="flex flex-col gap-6 pb-8">
      <Group label="Chat">
        <ToggleRow
          title="Enter to send"
          description="Use Ctrl or Command + Enter to send when this is off."
          checked={enterToSend}
          onChange={setEnterToSend}
        />
        <ToggleRow
          title="Attach long pastes"
          description="Turn long pasted text or code into an attachment."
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
          description="Show activity details below a reply."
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
          description="Show message previews in chat search."
          checked={preferences.showConversationPreviews}
          onChange={setShowConversationPreviews}
        />
      </Group>
    </div>
  )
}
