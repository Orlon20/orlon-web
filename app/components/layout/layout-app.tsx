"use client"

import { Header } from "@/app/components/layout/header"
import { AppSidebar } from "@/app/components/layout/sidebar/app-sidebar"
import { cn } from "@/lib/utils"
import { usePathname } from "next/navigation"

/**
 * Pages that are read top to bottom rather than typed into hide the main
 * scrollbar. The chat keeps its own hidden scroll area, so the bar on the
 * shell would otherwise appear only on Discover and look like a mistake.
 */
const QUIET_SCROLL = ["/discover", "/saved", "/projects"]

export function LayoutApp({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/"
  const quiet = QUIET_SCROLL.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  )

  return (
    // Pinned to the visible viewport (lib/viewport.ts), so the keyboard
    // shrinks the app instead of covering it or scrolling the page away.
    <div className="bg-background fixed inset-x-0 top-(--app-top,0px) flex h-(--app-height,100dvh) w-full overflow-hidden">
      <a
        href="#main-content"
        className="bg-foreground text-background focus-visible:ring-ring sr-only z-(--z-skip) rounded-md px-3 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:outline-none focus-visible:ring-[3px]"
      >
        Skip to chat
      </a>
      <AppSidebar />
      <main
        id="main-content"
        tabIndex={-1}
        className={cn(
          "@container relative h-full w-0 flex-shrink flex-grow overflow-y-auto scroll-auto outline-none",
          quiet && "orlon-no-scrollbar"
        )}
      >
        <Header />
        {children}
      </main>
    </div>
  )
}
