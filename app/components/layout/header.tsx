"use client"

import { ButtonNewChat } from "@/app/components/layout/button-new-chat"
import { HeaderSidebarTrigger } from "@/app/components/layout/header-sidebar-trigger"
import { UserMenu } from "@/app/components/layout/user-menu"
import { ProjectPill } from "@/app/components/projects/project-pill"
import { Button } from "@/components/ui/button"
import { useSidebar } from "@/components/ui/sidebar"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { isSupabaseEnabled } from "@/lib/supabase/config"
import { useUser } from "@/lib/user-store/provider"
import { cn } from "@/lib/utils"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Suspense } from "react"
import { DialogPublish } from "./dialog-publish"

export function Header() {
  const { user } = useUser()
  const { account, isInitializing } = useOrlonAccount()
  const { open: isSidebarOpen } = useSidebar()
  const pathname = usePathname()
  const showNewChat = !pathname.startsWith("/create/community")

  const isLoggedIn = account.state === "signedIn" || Boolean(user && !user.anonymous)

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
      className="pointer-events-none fixed top-0 right-0 left-0 z-(--z-nav) h-[calc(var(--spacing-app-header)+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] select-none md:top-2 md:right-2 md:left-(--header-left) md:transition-[left] md:duration-(--duration-sidebar) md:ease-(--ease-layout) max-md:left-0"
    >
      <div className="relative mx-auto flex h-full w-full max-w-[760px] items-center px-3 sm:px-6">
        <div className="flex flex-1 items-center gap-1">
          <HeaderSidebarTrigger />
        </div>
        <div className="flex flex-1 justify-center">
          {isLoggedIn && (
            <Suspense fallback={null}>
              <ProjectPill />
            </Suspense>
          )}
        </div>
        {/* Balances the left group so the project pill stays centred. */}
        <div className="hidden flex-1 md:block" aria-hidden />
      </div>
      {/* Account controls sit in the corner of the window, not at the edge of
          the centred composer column, which left them floating mid-screen. */}
      <div className="pointer-events-none absolute inset-y-0 right-3 flex items-center sm:right-4 md:right-3">
        {!isLoggedIn ? (
          <div className="pointer-events-auto flex items-center gap-4">
            <div className="flex items-center">
              {!isInitializing && (
                <Button asChild variant="ghost" className="border-foreground/25 bg-foreground/[0.03] text-foreground hover:border-foreground/40 hover:bg-foreground/[0.08] hover:text-foreground h-9 rounded-full border px-4 text-[13px] font-medium shadow-none max-md:h-11">
                  <Link
                    href="/auth"
                    prefetch={false}
                    onNavigate={isSupabaseEnabled ? undefined : (event) => {
                      event.preventDefault()
                      const url = new URL(window.location.href)
                      url.searchParams.set("signin", "login")
                      window.history.replaceState(null, "", url)
                    }}
                  >
                    Sign in
                  </Link>
                </Button>
              )}
            </div>
          </div>
        ) : (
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
        )}
      </div>
    </header>
  )
}
