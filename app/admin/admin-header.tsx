"use client"

import { SidebarTrigger } from "@/components/ui/sidebar"
import { ArrowUpRight, ChevronRight } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"

const SECTIONS: Array<[string, string]> = [
  ["/admin/analytics", "Analytics"],
  ["/admin/users", "Accounts"],
  ["/admin/models", "Models"],
  ["/admin/code-models", "Code models"],
  ["/admin/reports", "Reports"],
  ["/admin/payments", "Payments"],
  ["/admin/whats-new", "What’s new"],
  ["/admin/settings", "Controls"],
  ["/admin/diagnostics", "Diagnostics"],
  ["/admin/audit", "Audit log"],
  ["/admin/security", "Security"],
]

export function AdminHeader() {
  const pathname = usePathname() || "/admin"
  const match = SECTIONS.find(([href]) => pathname.startsWith(href))
  const section = match?.[1] ?? "Overview"
  const sectionHref = match?.[0] ?? "/admin"
  const userDetail =
    pathname.startsWith("/admin/users/") && pathname.length > "/admin/users/".length
      ? decodeURIComponent(pathname.slice("/admin/users/".length).split("/")[0] || "")
      : null

  return (
    <header className="bg-background/80 supports-[backdrop-filter]:bg-background/65 border-border/55 sticky top-0 z-20 flex min-h-14 items-center gap-2 border-b px-3 pt-[env(safe-area-inset-top)] backdrop-blur-md md:rounded-t-2xl md:px-5">
      <SidebarTrigger
        className="-ml-0.5 size-9"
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
              href={sectionHref}
              className="text-muted-foreground hover:text-foreground truncate transition-colors"
            >
              {section}
            </Link>
            <ChevronRight
              aria-hidden
              className="text-muted-foreground/50 size-3.5 shrink-0"
              strokeWidth={2}
            />
            <span className="truncate font-medium">@{userDetail}</span>
          </>
        ) : (
          <span className="truncate font-medium">{section}</span>
        )}
      </nav>
      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        <a
          href="https://orlon.org"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Open the Orlon site in a new tab"
          className="border-border/60 bg-card/70 text-muted-foreground hover:text-foreground hover:bg-accent hover:border-border focus-visible:ring-ring ease-standard inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px]"
        >
          <span className="hidden sm:inline">View site</span>
          <ArrowUpRight className="size-3.5" strokeWidth={1.8} />
        </a>
      </div>
    </header>
  )
}
