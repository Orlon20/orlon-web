"use client"

import { ButtonNewChat } from "@/app/components/layout/button-new-chat"
import { HeaderSidebarTrigger } from "@/app/components/layout/header-sidebar-trigger"
import {
  OrlonAuthDialog,
  type AuthMode,
} from "@/app/components/layout/account/orlon-auth-dialog"
import { UserMenu } from "@/app/components/layout/user-menu"
import { ProjectPill } from "@/app/components/projects/project-pill"
import { useSidebar } from "@/components/ui/sidebar"
import { FIND_IN_CHAT_EVENT } from "@/lib/chat-store/messages/find"
import { useMessages } from "@/lib/chat-store/messages/provider"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { useUser } from "@/lib/user-store/provider"
import { cn } from "@/lib/utils"
import { Search } from "lucide-react"
import { usePathname } from "next/navigation"
import { Suspense, useState } from "react"
import { DialogPublish } from "./dialog-publish"
import { ChatTitleMenu } from "./chat-title-menu"
import { HeaderAction } from "./header-action"
import { HolidayLights } from "./holiday-lights"

export function Header() {
  const { user } = useUser()
  const { account, isInitializing } = useOrlonAccount()
  const { open: isSidebarOpen } = useSidebar()
  const pathname = usePathname()
  const [authMode, setAuthMode] = useState<AuthMode | null>(null)
  const showNewChat = !pathname.startsWith("/create/community")
  const { messages, isLoading: messagesLoading } = useMessages()
  const showFind = (pathname === "/" || pathname.startsWith("/c/")) &&
    !messagesLoading && messages.some((message) => message.role === "user" || message.role === "assistant")

  const isLoggedIn = account.state === "signedIn" || Boolean(user && !user.anonymous)
  const showGuestActions = !isLoggedIn && !isInitializing && !pathname.startsWith("/upgrade")

  // On desktop the expanded sidebar owns the account and chat controls.
  const duplicateControls = cn(
    "ease-standard flex items-center gap-2 transition-[opacity,visibility] duration-(--duration-hover)",
    isSidebarOpen && "md:invisible md:opacity-0"
  )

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
      className="pointer-events-none fixed top-0 right-0 left-0 z-(--z-nav) h-[calc(var(--spacing-app-header)+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] select-none max-md:left-0 max-md:bg-gradient-to-b max-md:from-background max-md:via-background/85 max-md:to-transparent md:top-2 md:right-2 md:left-(--header-left) md:transition-[left] md:duration-(--duration-sidebar) md:ease-(--ease-layout)"
    >
      <HolidayLights />
      <div className="relative mx-auto flex h-full w-full max-w-[760px] items-center px-3 sm:px-6">
        <div className="flex flex-1 items-center gap-0.5">
          <HeaderSidebarTrigger />
          {showFind && (
            <HeaderAction
              compact
              icon={Search}
              label="Find in conversation"
              className="pointer-events-auto"
              onClick={() => window.dispatchEvent(new Event(FIND_IN_CHAT_EVENT))}
            />
          )}
        </div>
        <div className="flex min-w-0 flex-[2] justify-center">
          {isLoggedIn && (
            <Suspense fallback={null}>
              <ProjectPill className="max-w-[calc(100vw-11rem)] sm:max-w-none" />
            </Suspense>
          )}
          {/* The open chat's title; project chats show the project pill. */}
          <ChatTitleMenu className="orlon-header-title max-w-[calc(100vw-11rem)] md:max-w-[28rem]" />
        </div>
        {/* Balances the left group so the project pill stays centred. */}
        <div className={cn("hidden flex-1 md:block", showFind && "max-md:block max-md:min-w-24")} aria-hidden />
      </div>
      {/* Account controls sit in the corner of the window, not at the edge of
          the centred composer column, which left them floating mid-screen. */}
      <div className="orlon-header-account pointer-events-none absolute top-[env(safe-area-inset-top)] right-3 bottom-0 flex items-center sm:right-4 md:right-3">
        {isLoggedIn ? (
          <div className="pointer-events-auto flex items-center gap-2">
            {user && !user.anonymous && <DialogPublish />}
            <div className={duplicateControls}>
              {/* Desktop starts new chats from the sidebar or its rail. */}
              {showNewChat && (
                <div className="flex md:hidden">
                  <ButtonNewChat />
                </div>
              )}
              <UserMenu />
            </div>
          </div>
        ) : showGuestActions ? (
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAuthMode("login")}
              className="bg-primary text-primary-foreground hover:bg-primary/90 active:scale-[0.97] focus-visible:ring-ring inline-flex h-8.5 items-center rounded-full px-3.5 text-[13px] font-medium shadow-xs transition-[background-color,transform] duration-(--duration-hover) outline-none focus-visible:ring-[3px] max-md:min-h-11 pointer-coarse:min-h-11"
            >
              Log in
            </button>
            <button
              type="button"
              onClick={() => setAuthMode("signup")}
              className="text-foreground/90 hover:text-foreground active:scale-[0.97] focus-visible:ring-ring hidden h-8.5 items-center rounded-full border border-black/[0.08] bg-black/[0.03] px-3.5 text-[13px] font-medium transition-[background-color,border-color,color,transform] duration-(--duration-hover) hover:bg-black/[0.06] sm:inline-flex dark:border-white/[0.12] dark:bg-white/[0.05] dark:hover:border-white/[0.18] dark:hover:bg-white/[0.09] outline-none focus-visible:ring-[3px] max-md:min-h-11 pointer-coarse:min-h-11"
            >
              Sign up
            </button>
          </div>
        ) : null}
      </div>
      <OrlonAuthDialog
        open={authMode !== null}
        onOpenChange={(open) => !open && setAuthMode(null)}
        initialMode={authMode ?? "login"}
      />
    </header>
  )
}
