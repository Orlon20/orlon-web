"use client"

import { SidebarTrigger } from "@/components/ui/sidebar"
import { EASE_STANDARD } from "@/lib/motion"
import { cn } from "@/lib/utils"
import { ArrowUpRight, ChevronRight } from "lucide-react"
import { motion, useReducedMotion } from "motion/react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useAdminPermissions } from "./admin-permissions"
import { areaFor, tabMatches, visibleGroups } from "./areas"

export function AdminHeader() {
  const pathname = usePathname() || "/admin"
  const { isOwner, permissions } = useAdminPermissions()
  const reducedMotion = useReducedMotion()
  const current = areaFor(pathname)
  const area = current
    ? visibleGroups(isOwner, permissions)
        .flatMap((group) => group.areas)
        .find((item) => item.title === current.area.title)
    : undefined
  const tabs = area?.tabs ?? []
  const userDetail =
    pathname.startsWith("/admin/users/") &&
    pathname.length > "/admin/users/".length
      ? decodeURIComponent(
          pathname.slice("/admin/users/".length).split("/")[0] || ""
        )
      : null

  return (
    <header className="bg-background/80 supports-[backdrop-filter]:bg-background/65 border-border/55 sticky top-0 z-20 flex min-h-14 items-center gap-2 border-b px-3 pt-[env(safe-area-inset-top)] backdrop-blur-md md:rounded-t-2xl md:px-5">
      <SidebarTrigger
        className="-ml-0.5 size-9 max-md:size-11 pointer-coarse:size-11"
        aria-label="Toggle admin menu"
      />
      <span aria-hidden className="bg-border/70 mx-0.5 h-4 w-px" />
      <nav
        aria-label="Breadcrumb"
        className="flex min-w-0 items-center gap-1.5 text-[13px]"
      >
        <Link
          href="/admin"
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
              className="text-muted-foreground hover:text-foreground truncate transition-colors"
            >
              {current?.area.title ?? "Accounts"}
            </Link>
            <ChevronRight
              aria-hidden
              className="text-muted-foreground/50 size-3.5 shrink-0"
              strokeWidth={2}
            />
            <span className="truncate font-medium">@{userDetail}</span>
          </>
        ) : (
          <span className="truncate font-medium">
            {current?.area.title ?? "Overview"}
          </span>
        )}
      </nav>

      {/* Pages of one area switch here, so related tools stay one click apart. */}
      {tabs.length > 1 && !userDetail && (
        <div
          role="tablist"
          aria-label={`${area?.title} pages`}
          className="bg-muted/60 border-border/50 ml-2 flex min-w-0 items-center gap-0.5 overflow-x-auto rounded-[10px] border p-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {tabs.map((tab) => {
            const active = tabMatches(tab, pathname)
            return (
              <Link
                key={tab.href}
                href={tab.href}
                role="tab"
                aria-selected={active}
                className={cn(
                  "focus-visible:ring-ring relative h-7 shrink-0 rounded-[8px] px-3 text-[12.5px] leading-7 font-medium whitespace-nowrap transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] max-md:h-11 pointer-coarse:h-11 max-md:leading-11 pointer-coarse:leading-11",
                  active
                    ? "text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {active && (
                  <motion.span
                    layoutId={reducedMotion ? undefined : "admin-tab-active"}
                    transition={
                      reducedMotion
                        ? { duration: 0 }
                        : { duration: 0.2, ease: EASE_STANDARD }
                    }
                    className="bg-card border-border/60 absolute inset-0 rounded-[8px] border shadow-[0_1px_2px_rgb(0_0_0/0.25)]"
                  />
                )}
                <span className="relative">{tab.title}</span>
              </Link>
            )
          })}
        </div>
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
