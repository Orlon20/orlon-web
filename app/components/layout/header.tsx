"use client"

import {
  OrlonAuthDialog,
  type AuthMode,
} from "@/app/components/layout/account/orlon-auth-dialog"
import { AccountMenu } from "@/app/components/layout/account/sidebar-account"
import { ButtonNewChat } from "@/app/components/layout/button-new-chat"
import { HeaderSidebarTrigger } from "@/app/components/layout/header-sidebar-trigger"
import { UserMenu } from "@/app/components/layout/user-menu"
import { ProjectPill } from "@/app/components/projects/project-pill"
import { useSidebar } from "@/components/ui/sidebar"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { useUser } from "@/lib/user-store/provider"
import { usePathname } from "next/navigation"
import { Suspense, useRef, useState } from "react"
import { ChatTitleMenu } from "./chat-title-menu"
import { DialogPublish } from "./dialog-publish"
import { HolidayLights } from "./holiday-lights"

export function Header() {
  const { user } = useUser()
  const { account, isInitializing } = useOrlonAccount()
  const { open: isSidebarOpen } = useSidebar()
  const pathname = usePathname()
  const [authMode, setAuthMode] = useState<AuthMode | null>(null)
  const authTrigger = useRef<HTMLButtonElement | null>(null)
  const showNewChat = !pathname.startsWith("/create/community")

  const isLoggedIn =
    account.state === "signedIn" || Boolean(user && !user.anonymous)
  const showGuestActions =
    !isLoggedIn &&
    !isInitializing &&
    account.state === "signedOut" &&
    !pathname.startsWith("/upgrade")
  const openAuth = (mode: AuthMode, trigger: HTMLButtonElement) => {
    authTrigger.current = trigger
    setAuthMode(mode)
  }

  return (
    <header
      // The header is fixed, so `inset-x-0` would centre it on the window while
      // the composer is centred in the content column beside the sidebar. It
      // starts where the content starts instead, and moves with the sidebar.
      style={
        {
          // The workspace is inset from the sidebar by the same 8px on every
          // side, so the header starts where the card does.
          "--header-left": isSidebarOpen
            ? "calc(var(--sidebar-width, 240px) + 0.5rem)"
            : "calc(var(--sidebar-rail-width, 54px) + 0.5rem)",
        } as React.CSSProperties
      }
      className="max-md:from-background max-md:via-background/85 pointer-events-none fixed top-0 right-0 left-0 z-(--z-nav) h-[calc(var(--spacing-app-header)+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] select-none max-md:left-0 max-md:bg-gradient-to-b max-md:to-transparent md:top-2 md:right-2 md:left-(--header-left) md:transition-[left] md:duration-(--duration-sidebar) md:ease-(--ease-layout)"
    >
      <HolidayLights />
      {/* On phones, reserve the real width of both action groups before fitting
          the title. On desktop, equal side columns centre it in the workspace. */}
      <div className="grid h-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1 px-2 md:grid-cols-[1fr_minmax(0,min(50%,28rem))_1fr] md:px-3">
        <div>
          <HeaderSidebarTrigger />
        </div>
        <div className="orlon-header-title flex min-w-0 justify-center">
          {isLoggedIn && (
            <Suspense fallback={null}>
              <ProjectPill className="max-w-full" />
            </Suspense>
          )}
          {/* The open chat's title; project chats show the project pill. */}
          <ChatTitleMenu className="max-w-full" />
        </div>
        <div className="orlon-header-account justify-self-end">
          {isLoggedIn ? (
            <div className="pointer-events-auto flex items-center gap-1">
              {user && !user.anonymous && <DialogPublish />}
              <div className="flex items-center gap-1 md:hidden">
                {showNewChat && <ButtonNewChat />}
                {account.state === "signedIn" ? (
                  <AccountMenu
                    variant="header"
                    openSettings={(tab) =>
                      window.dispatchEvent(
                        new CustomEvent("orlon:open-settings", {
                          detail: { tab },
                        })
                      )
                    }
                  />
                ) : (
                  <UserMenu />
                )}
              </div>
            </div>
          ) : showGuestActions ? (
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                onClick={(event) => openAuth("login", event.currentTarget)}
                className="bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:ring-ring inline-flex h-8.5 items-center rounded-full px-3.5 text-[13px] font-medium shadow-xs transition-[background-color,transform] duration-(--duration-hover) outline-none focus-visible:ring-[3px] active:scale-[0.97] max-md:min-h-11 pointer-coarse:min-h-11"
              >
                Log in
              </button>
              <button
                type="button"
                onClick={(event) => openAuth("signup", event.currentTarget)}
                className="text-foreground/90 hover:text-foreground focus-visible:ring-ring hidden h-8.5 items-center rounded-full border border-black/[0.08] bg-black/[0.03] px-3.5 text-[13px] font-medium transition-[background-color,border-color,color,transform] duration-(--duration-hover) outline-none hover:bg-black/[0.06] focus-visible:ring-[3px] active:scale-[0.97] max-md:min-h-11 sm:inline-flex dark:border-white/[0.12] dark:bg-white/[0.05] dark:hover:border-white/[0.18] dark:hover:bg-white/[0.09] pointer-coarse:min-h-11"
              >
                Sign up
              </button>
            </div>
          ) : account.state === "pending" ? (
            <button
              type="button"
              onClick={(event) => openAuth("verify", event.currentTarget)}
              className="hover:bg-accent focus-visible:ring-ring pointer-events-auto h-11 rounded-full px-3 text-sm font-medium focus-visible:ring-[3px] focus-visible:outline-none md:hidden"
            >
              Verify email
            </button>
          ) : null}
        </div>
      </div>
      <OrlonAuthDialog
        open={authMode !== null}
        onOpenChange={(open) => !open && setAuthMode(null)}
        initialMode={authMode ?? "login"}
        onCloseAutoFocus={(event) => {
          if (authTrigger.current?.isConnected) {
            event.preventDefault()
            authTrigger.current.focus({ preventScroll: true })
          }
        }}
      />
    </header>
  )
}
