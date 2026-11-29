"use client"

import { SidebarTrigger } from "@/components/ui/sidebar"
import { ArrowUpRight, ChevronRight } from "lucide-react"
import { usePathname } from "next/navigation"
import { AdminAppearance } from "./admin-appearance"

const SECTIONS: Array<[string, string]> = [
  ["/admin/analytics", "Analytics"],
  ["/admin/users", "Accounts"],
  ["/admin/models", "Models"],
  ["/admin/code-models", "Code models"],
  ["/admin/reports", "Reports"],
  ["/admin/settings", "Controls"],
  ["/admin/audit", "Audit log"],
  ["/admin/security", "Security"],
]

export function AdminHeader() {
  const pathname = usePathname() || "/admin"
  const section =
    SECTIONS.find(([href]) => pathname.startsWith(href))?.[1] ?? "Overview"

  return (
    <header className="bg-background/85 supports-[backdrop-filter]:bg-background/70 border-border/50 sticky top-0 z-20 flex min-h-14 items-center gap-2 border-b px-3 pt-[env(safe-area-inset-top)] backdrop-blur-md md:rounded-t-2xl md:px-5">
      <SidebarTrigger
        className="-ml-0.5 size-9"
        aria-label="Toggle admin menu"
      />
      <span aria-hidden className="bg-border mx-0.5 h-4 w-px" />
      <div className="flex min-w-0 items-center gap-1.5 text-sm">
        <span className="text-muted-foreground hidden sm:inline">Console</span>
        <ChevronRight
          aria-hidden
          className="text-muted-foreground/60 hidden size-3.5 shrink-0 sm:block"
          strokeWidth={2}
        />
        <span className="truncate font-medium">{section}</span>
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        <AdminAppearance />
        <a
          href="https://orlon.org"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Open the Orlon site in a new tab"
          className="text-muted-foreground hover:text-foreground hover:bg-accent focus-visible:ring-ring ease-standard inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px]"
        >
          <span className="hidden sm:inline">View site</span>
          <ArrowUpRight className="size-3.5" strokeWidth={1.8} />
        </a>
      </div>
    </header>
  )
}
