"use client"

import { useSidebarToggle } from "@/app/components/layout/sidebar/use-sidebar-toggle"
import type { SettingsTab } from "@/app/components/layout/settings/settings-content"
import { SquishSwitch } from "@/components/ui/squish-switch"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { useDevicePreference } from "@/lib/user-preference-store/device"
import { useUserPreferences } from "@/lib/user-preference-store/provider"
import { cn } from "@/lib/utils"
import { ChevronRight } from "lucide-react"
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
        "flex min-h-14 items-center justify-between gap-4 px-4 py-2.5 transition-colors duration-(--duration-hover)",
        disabled ? "cursor-default" : "hover:bg-accent active:bg-selected cursor-pointer"
      )}
    >
      <span className="min-w-0">
        <span className={cn("block text-[13.5px] font-medium", disabled && "text-muted-foreground")}>{title}</span>
        <span id={`${id}-description`} className="text-muted-foreground mt-0.5 block text-[13px] leading-[1.45]">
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

export function InteractionPreferences({
  onSelectTab,
}: {
  onNavigate?: () => void
  onSelectTab?: (tab: SettingsTab) => void
}) {
  const signedIn = useOrlonAccount().account.state === "signedIn"
  const [enterToSend, setEnterToSend] = useDevicePreference("enter-to-send")
  const [attachPastes, setAttachPastes] = useDevicePreference("attach-long-pastes")
  const [oruEnabled, setOruEnabled] = useDevicePreference("oru-companion")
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
          title="Oru companion"
          description="Show Oru on the start screen and composer edge. Turn off to hide him completely."
          checked={oruEnabled}
          onChange={setOruEnabled}
        />
        {onSelectTab && (
          <button
            type="button"
            onClick={() => onSelectTab("mascot")}
            className="hover:bg-accent active:bg-selected flex min-h-12 w-full cursor-pointer items-center justify-between gap-4 px-4 py-2 text-left transition-colors duration-(--duration-hover)"
          >
            <span className="min-w-0">
              <span className="block text-[13.5px] font-medium">
                Customize mascot
              </span>
              <span className="text-muted-foreground mt-0.5 block text-[12.5px]">
                Placement, liveliness, size, accessories, and color.
              </span>
            </span>
            <ChevronRight
              className="text-muted-icon size-4 shrink-0"
              strokeWidth={1.8}
            />
          </button>
        )}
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
      <Group label="Sidebar" index={1}>
        <ToggleRow
          title="Open desktop sidebar"
          description="Keep navigation and recent chats visible on larger screens."
          checked={open}
          onChange={setSidebarOpen}
        />
        {signedIn && (
          <ToggleRow
            title="Conversation previews"
            description="Show message previews in chat search."
            checked={preferences.showConversationPreviews}
            onChange={setShowConversationPreviews}
          />
        )}
      </Group>
    </div>
  )
}
