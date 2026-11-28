"use client"

import { AppInfoTrigger } from "@/app/components/layout/app-info/app-info-trigger"
import { ButtonNewChat } from "@/app/components/layout/button-new-chat"
import { HeaderSidebarTrigger } from "@/app/components/layout/header-sidebar-trigger"
import { UserMenu } from "@/app/components/layout/user-menu"
import { ProjectPill } from "@/app/components/projects/project-pill"
import { Button } from "@/components/ui/button"
import { useSidebar } from "@/components/ui/sidebar"
import { APP_NAME } from "@/lib/config"
import { useUser } from "@/lib/user-store/provider"
import { cn } from "@/lib/utils"
import { Info } from "@phosphor-icons/react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Suspense } from "react"
import { DialogPublish } from "./dialog-publish"

export function Header() {
  const { user } = useUser()
  const { open: isSidebarOpen } = useSidebar()
  const pathname = usePathname()
  const isCommunity = pathname.startsWith("/create/community")

  const isLoggedIn = !!user

  // New chat and account live in the sidebar while it is open on desktop,
  // so the header copies step aside. Mobile always keeps them.
  const duplicateControls = cn(
    "flex items-center gap-2 transition-[opacity,visibility] duration-200",
    isSidebarOpen && "md:invisible md:opacity-0"
  )

  return (
    <header className="pointer-events-none fixed top-0 right-0 left-0 z-50 h-[calc(var(--spacing-app-header)+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] select-none">
      <div className="relative mx-auto flex h-full max-w-full items-center justify-between bg-transparent px-4 sm:px-6 lg:bg-transparent lg:px-8">
        <div className="flex flex-1 items-center justify-between">
          <div className="flex flex-1 items-center gap-2">
            <HeaderSidebarTrigger />
          </div>
          <Suspense fallback={null}>
            <ProjectPill />
          </Suspense>
          {!isLoggedIn ? (
            <div className="pointer-events-auto flex flex-1 items-center justify-end gap-4">
              <AppInfoTrigger
                trigger={
                  <Button
                    variant="ghost"
                    size="icon"
                    className="bg-background hover:bg-muted text-muted-icon h-8 w-8 rounded-full"
                    aria-label={`About ${APP_NAME}`}
                  >
                    <Info className="size-4" />
                  </Button>
                }
              />
              <div className={duplicateControls}>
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
              <DialogPublish />
              <div className={duplicateControls}>
                {/* Desktop starts new chats from the sidebar or its rail. */}
                {!isCommunity && (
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
