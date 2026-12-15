"use client"

import type { AuthMode } from "@/app/components/layout/account/orlon-auth-dialog"
import { useBreakpoint } from "@/app/hooks/use-breakpoint"
import type { ChatLanguage } from "@/lib/chat-language"
import { settingsCopy } from "@/lib/settings-copy"
import { useChatLanguage } from "@/lib/user-preference-store/device-values"
import { cn } from "@/lib/utils"
import { dismissKeyboard } from "@/lib/viewport"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { useLayoutEffect, useRef } from "react"
import { SettingsAuthContext } from "./settings-auth-context"
import {
  SettingsDesktop,
  SettingsMobile,
  type SettingsTab,
} from "./settings-content"

export type { SettingsTab } from "./settings-content"

type SettingsDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialTab?: SettingsTab
  /**
   * Sign-in from inside Settings. Settings closes first and the host opens
   * auth afterwards, so two modal surfaces never stack.
   */
  onRequestAuth?: (mode: AuthMode) => void
}

/**
 * Settings, full screen on every device. Still a real modal dialog (focus is
 * trapped, Esc closes, the page behind is inert), sized to the visible
 * viewport (lib/viewport.ts) so the keyboard never covers a field. Desktop:
 * a navigation column and a reading column. Phones: a list, then each
 * section slides in.
 */
export function SettingsDialog({
  open,
  onOpenChange,
  initialTab,
  onRequestAuth,
}: SettingsDialogProps) {
  const isMobile = useBreakpoint(768)
  const { controls, language } = useChatLanguage()
  const close = () => onOpenChange(false)

  const requestAuth = onRequestAuth
    ? (mode: AuthMode) => {
        onOpenChange(false)
        onRequestAuth(mode)
      }
    : null

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="bg-background data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0 z-(--z-overlay) duration-(--duration-dialog)" />
        <SettingsSurface isMobile={isMobile} language={language}>
          <SettingsAuthContext.Provider value={requestAuth}>
            {isMobile ? (
              <SettingsMobile initialTab={initialTab} onClose={close} />
            ) : (
              <SettingsDesktop initialTab={initialTab} onClose={close} />
            )}
          </SettingsAuthContext.Provider>
          {/* One accessible name for every page of Settings. */}
          <DialogPrimitive.Title className="sr-only">
            {controls.settings}
          </DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            {settingsCopy[language].summary}
          </DialogPrimitive.Description>
        </SettingsSurface>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

function SettingsSurface({
  isMobile,
  language,
  children,
}: {
  isMobile: boolean
  language: ChatLanguage
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  // Same keyboard rules as the sheets: opening closes the keyboard behind.
  useLayoutEffect(() => {
    dismissKeyboard(ref.current)
  }, [])
  return (
    <DialogPrimitive.Content
      ref={ref}
      lang={language}
      // Nothing is focused automatically (no keyboard on phones); focus
      // stays on the surface for keys and screen readers.
      onOpenAutoFocus={(e) => {
        e.preventDefault()
        ref.current?.focus({ preventScroll: true })
      }}
      onCloseAutoFocus={() => {
        // No preventDefault: Radix returns focus to whatever opened Settings.
        document.body.style.pointerEvents = ""
      }}
      className={cn(
        "bg-background text-foreground fixed inset-x-0 top-(--app-top,0px) z-(--z-dialog) h-(--app-height,100dvh) outline-none",
        "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fill-mode-forwards data-[state=closed]:pointer-events-none",
        isMobile
          ? "data-[state=open]:slide-in-from-bottom-4 data-[state=closed]:slide-out-to-bottom duration-(--duration-drawer) data-[state=closed]:ease-exit data-[state=open]:ease-standard"
          : "data-[state=open]:zoom-in-[0.985] data-[state=closed]:zoom-out-[0.985] data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 duration-(--duration-dialog)"
      )}
      tabIndex={-1}
    >
      {children}
    </DialogPrimitive.Content>
  )
}
