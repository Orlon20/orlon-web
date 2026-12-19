"use client"

import { SidebarTrigger, useSidebar } from "@/components/ui/sidebar"
import { cn } from "@/lib/utils"
import { ArrowUpRight, ChevronRight } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useAdminPermissions } from "./admin-permissions"
import { areaFor, tabMatches, visibleGroups } from "./areas"

export function AdminHeader({ home }: { home: string }) {
  const pathname = usePathname() || "/admin"
  const { isOwner, permissions } = useAdminPermissions()
  const { open, openMobile, isMobile } = useSidebar()
  const menuOpen = isMobile ? openMobile : open
  const current = areaFor(pathname)
  const area = current
    ? visibleGroups(isOwner, permissions)
        .flatMap((group) => group.areas)
        .find((item) => item.title === current.area.title)
    : undefined
  const tabs = area?.tabs ?? []
  let userDetail: string | null = null
  if (
    pathname.startsWith("/admin/users/") &&
    pathname.length > "/admin/users/".length
  ) {
    const segment = pathname.slice("/admin/users/".length).split("/")[0] || ""
    try {
      userDetail = decodeURIComponent(segment)
    } catch {
      userDetail = segment
    }
  }

  return (
    <header className="bg-background border-border/60 sticky top-0 z-20 flex shrink-0 flex-wrap items-center gap-x-2 border-b px-3 pt-[env(safe-area-inset-top)] sm:flex-nowrap md:rounded-t-2xl md:px-5">
      <SidebarTrigger
        className="-ml-0.5 size-9 max-md:size-11 pointer-coarse:size-11"
        aria-label={menuOpen ? "Close console navigation" : "Open console navigation"}
        aria-expanded={menuOpen}
      />
      <span aria-hidden className="bg-border/70 mx-0.5 h-4 w-px" />
      <nav
        aria-label="Breadcrumb"
        className="flex h-14 min-w-0 flex-1 items-center gap-1.5 text-sm sm:flex-initial"
      >
        <Link
          href={home}
          className="text-muted-foreground hover:text-foreground hidden transition-colors sm:inline"
        >
          Console
        </Link>
        <ChevronRight
          aria-hidden
          className="text-muted-foreground/50 hidden size-3.5 shrink-0 sm:block"
          strokeWidth={2}
        />
        {userDetail ? (
          <>
            <Link
              href={current?.tab.href ?? "/admin/users"}
              className="text-muted-foreground hover:text-foreground min-w-0 truncate transition-colors"
            >
              {current?.area.title ?? "Accounts"}
            </Link>
            <ChevronRight
              aria-hidden
              className="text-muted-foreground/50 size-3.5 shrink-0"
              strokeWidth={2}
            />
            <span className="min-w-0 truncate font-medium" title={`@${userDetail}`}>@{userDetail}</span>
          </>
        ) : (
          <span className="min-w-0 truncate font-medium">
            {current?.area.title ?? "Overview"}
          </span>
        )}
      </nav>

      {/* Pages of one area switch here, so related tools stay one click apart. */}
      {tabs.length > 1 && !userDetail && (
        <nav
          aria-label={`${area?.title} pages`}
          className="orlon-no-scrollbar order-last mb-2 flex w-full min-w-0 items-center gap-1 overflow-x-auto sm:order-none sm:mb-0 sm:ml-2 sm:w-auto"
        >
          {tabs.map((tab) => {
            const active = tabMatches(tab, pathname)
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "focus-visible:ring-ring inline-flex h-8 shrink-0 items-center rounded-md px-3 text-sm whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset max-md:h-11 pointer-coarse:h-11",
                  active
                    ? "bg-selected text-foreground font-medium"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                {tab.title}
              </Link>
            )
          })}
        </nav>
      )}

      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        <a
          href="https://orlon.org"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Open the Orlon site in a new tab"
          className="border-border/60 bg-card/70 text-muted-foreground hover:text-foreground hover:bg-accent hover:border-border focus-visible:ring-ring ease-standard inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] max-md:min-h-11 pointer-coarse:min-h-11 max-sm:w-11 max-sm:px-0"
        >
          <span className="hidden sm:inline">View site</span>
          <ArrowUpRight className="size-3.5" strokeWidth={1.8} />
        </a>
      </div>
    </header>
  )
}
