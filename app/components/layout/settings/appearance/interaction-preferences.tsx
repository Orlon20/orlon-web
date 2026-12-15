"use client"

import { useSidebarToggle } from "@/app/components/layout/sidebar/use-sidebar-toggle"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { SquishSwitch } from "@/components/ui/squish-switch"
import { CHAT_LANGUAGES, type ChatLanguage } from "@/lib/chat-language"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { useDevicePreference } from "@/lib/user-preference-store/device"
import { useChatLanguage } from "@/lib/user-preference-store/device-values"
import { useUserPreferences } from "@/lib/user-preference-store/provider"
import { cn } from "@/lib/utils"
import { useId } from "react"
import { Group } from "../account/shared"
import { LanguageFlag } from "./language-flag"

const languages = Object.keys(CHAT_LANGUAGES) as ChatLanguage[]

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
  const { copy, controls, language, setLanguage } = useChatLanguage()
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
    <div lang={language} className="flex flex-col gap-6 pb-8">
      <Group label={copy.chats}>
        <div lang={language} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
          <div className="min-w-0 flex-1 basis-48">
            <label htmlFor={languageId} className="block text-sm font-medium">{copy.language}</label>
            <p id={`${languageId}-help`} className="text-muted-foreground mt-1 text-[13px]">{copy.languageHelp}</p>
          </div>
          <Select value={language} onValueChange={setLanguage}>
            <SelectTrigger
              id={languageId}
              aria-describedby={`${languageId}-help`}
              className="min-h-10 min-w-36 max-w-full"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent lang={language} align="end">
              {languages.map((code) => (
                <SelectItem key={code} value={code} textValue={CHAT_LANGUAGES[code]}>
                  <LanguageFlag language={code} />
                  <span lang={code}>{CHAT_LANGUAGES[code]}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <ToggleRow
          title={controls.enter[0]}
          description={controls.enter[1]}
          checked={enterToSend}
          onChange={setEnterToSend}
        />
        <ToggleRow
          title={controls.paste[0]}
          description={controls.paste[1]}
          checked={attachPastes}
          onChange={setAttachPastes}
        />
        <ToggleRow
          title={controls.suggestions[0]}
          description={controls.suggestions[1]}
          checked={preferences.promptSuggestions}
          onChange={setPromptSuggestions}
        />
        <ToggleRow
          title={controls.tools[0]}
          description={controls.tools[1]}
          checked={preferences.showToolInvocations}
          onChange={setShowToolInvocations}
        />
        <ToggleRow
          title={controls.keyboard[0]}
          description={controls.keyboard[1]}
          checked={preferences.dismissKeyboardAfterSend}
          onChange={setDismissKeyboardAfterSend}
        />
      </Group>
      <Group label={controls.sidebar} index={1}>
        <ToggleRow
          title={controls.openSidebar[0]}
          description={controls.openSidebar[1]}
          checked={open}
          onChange={setSidebarOpen}
        />
        {signedIn && (
          <ToggleRow
            title={controls.previews[0]}
            description={controls.previews[1]}
            checked={preferences.showConversationPreviews}
            onChange={setShowConversationPreviews}
          />
        )}
      </Group>
    </div>
  )
}
