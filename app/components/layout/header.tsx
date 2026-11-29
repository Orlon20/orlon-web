"use client"

import { ButtonNewChat } from "@/app/components/layout/button-new-chat"
import { HeaderSidebarTrigger } from "@/app/components/layout/header-sidebar-trigger"
import { UserMenu } from "@/app/components/layout/user-menu"
import { ProjectPill } from "@/app/components/projects/project-pill"
import { useSidebar } from "@/components/ui/sidebar"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { useUser } from "@/lib/user-store/provider"
import { cn } from "@/lib/utils"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Suspense } from "react"
import { DialogPublish } from "./dialog-publish"

export function Header() {
  const { user } = useUser()
  const { account } = useOrlonAccount()
  const { open: isSidebarOpen } = useSidebar()
  const pathname = usePathname()
  const showNewChat = !pathname.startsWith("/create/community")

  const isLoggedIn = !!user
  const showUpgrade =
    account.state === "signedIn" &&
    (account.user.plan === null || account.user.plan === "free")

  // New chat and account live in the sidebar while it is open on desktop,
  // so the header copies step aside. Mobile always keeps them.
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
          "--header-left": isSidebarOpen
            ? "var(--sidebar-width, 240px)"
            : "var(--sidebar-rail-width, 54px)",
        } as React.CSSProperties
      }
      className="pointer-events-none fixed top-0 right-0 left-0 z-(--z-nav) h-[calc(var(--spacing-app-header)+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] select-none md:top-2 md:right-2 md:left-(--header-left) md:transition-[left] md:duration-(--duration-sidebar) md:ease-(--ease-layout) max-md:left-0"
    >
      <div className="relative mx-auto flex h-full w-full max-w-[760px] items-center justify-between bg-transparent px-4 sm:px-6 lg:bg-transparent lg:px-0">
        <div className="flex flex-1 items-center justify-between">
          <div className="flex flex-1 items-center gap-2">
            <HeaderSidebarTrigger />
          </div>
          <Suspense fallback={null}>
            <ProjectPill />
          </Suspense>
          {!isLoggedIn ? (
            <div className="pointer-events-auto flex flex-1 items-center justify-end gap-4">
              <div className={duplicateControls}>
                {showNewChat && (
                  <div className="flex md:hidden">
                    <ButtonNewChat />
                  </div>
                )}
                <Link
                  href="/auth"
                  className="font-base text-muted-foreground hover:text-foreground text-base transition-colors"
                >
                  Sign in
                </Link>
              </div>
            </div>
          ) : (
            <div className="pointer-events-auto flex flex-1 items-center justify-end gap-2">
              {showUpgrade && (
                <Link
                  href="/upgrade"
                  className="ease-standard border-border/70 bg-card/80 text-foreground hover:bg-accent hover:border-border focus-visible:ring-ring inline-flex h-8 items-center rounded-full border px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-[3px]"
                >
                  Upgrade
                </Link>
              )}
              <DialogPublish />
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
      </div>
    </header>
  )
}
