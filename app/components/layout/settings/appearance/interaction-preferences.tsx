"use client"

import { useSidebarToggle } from "@/app/components/layout/sidebar/use-sidebar-toggle"
import { SquishSwitch } from "@/components/ui/squish-switch"
import { CHAT_LANGUAGES } from "@/lib/chat-language"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { useDevicePreference } from "@/lib/user-preference-store/device"
import { useChatLanguage } from "@/lib/user-preference-store/device-values"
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

export function InteractionPreferences() {
  const { copy, language, setLanguage } = useChatLanguage()
  const languageId = useId()
  const signedIn = useOrlonAccount().account.state === "signedIn"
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
        <div lang={language} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
          <div className="min-w-0 flex-1 basis-48">
            <label htmlFor={languageId} className="block text-sm font-medium">{copy.language}</label>
            <p id={`${languageId}-help`} className="text-muted-foreground mt-1 text-[13px]">{copy.languageHelp}</p>
          </div>
          <select id={languageId} aria-describedby={`${languageId}-help`} value={language}
            onChange={(event) => setLanguage(event.currentTarget.value)}
            className="bg-background border-border focus-visible:ring-ring h-10 max-w-full rounded-xl border px-3 text-sm focus-visible:ring-2 pointer-coarse:h-11"
          >
            {Object.entries(CHAT_LANGUAGES).map(([code, name]) => (
              <option key={code} value={code} lang={code}>{name}</option>
            ))}
          </select>
        </div>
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
