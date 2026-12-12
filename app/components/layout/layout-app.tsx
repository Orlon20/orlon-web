"use client"

import { Header } from "@/app/components/layout/header"
import { HolidaySnow } from "@/app/components/layout/holiday-snow"
import { NavPrefetch } from "@/app/components/layout/nav-prefetch"
import { ShortcutsDialog } from "@/app/components/layout/shortcuts-dialog"
import { AppSidebar } from "@/app/components/layout/sidebar/app-sidebar"
import { toast } from "@/components/ui/toast"
import { EASE_STANDARD } from "@/lib/motion"
import { useDevicePreference } from "@/lib/user-preference-store/device"
import { cn } from "@/lib/utils"
import { usePathname } from "next/navigation"
import { useEffect, useLayoutEffect, useRef } from "react"

/**
 * Pages that are read top to bottom rather than typed into hide the main
 * scrollbar. The chat keeps its own hidden scroll area, so the bar on the
 * shell would otherwise appear only on Discover and look like a mistake.
 */
const QUIET_SCROLL = ["/projects"]

export function LayoutApp({ children }: { children: React.ReactNode }) {
  const [themeMotion] = useDevicePreference("theme-motion")
  const pathname = usePathname() || "/"
  const main = useRef<HTMLElement>(null)
  const surface = pathname === "/" || pathname.startsWith("/c/") ? "chat" : null
  const previousSurface = useRef(surface)

  useLayoutEffect(() => {
    const previous = previousSurface.current
    previousSurface.current = surface
    if (!surface || !previous || previous === surface ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches) return

    const page = main.current?.querySelector<HTMLElement>(`[data-orlon-surface="${surface}"]`)
    const animation = page?.animate(
      [{ opacity: 0.72, translate: "0 4px" }, { opacity: 1, translate: "0 0" }],
      { duration: 220, easing: `cubic-bezier(${EASE_STANDARD.join(",")})` }
    )
    return () => animation?.cancel()
  }, [surface])

  useEffect(() => {
    const onGuestLimit = () => {
      toast({
        title: "Sign in to start another chat",
        description: "Guests are limited to one conversation.",
        status: "info",
      })
    }
    window.addEventListener("orlon:guest-chat-limit", onGuestLimit)
    return () =>
      window.removeEventListener("orlon:guest-chat-limit", onGuestLimit)
  }, [])

  const quiet = QUIET_SCROLL.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  )

  return (
    // Pinned to the visible viewport (lib/viewport.ts), so the keyboard
    // shrinks the app instead of covering it or scrolling the page away.
    <div
      className="orlon-app-shell bg-sidebar fixed inset-x-0 top-(--app-top,0px) isolate flex h-(--app-height,100dvh) w-full overflow-hidden"
      data-theme-motion={themeMotion ? undefined : "off"}
    >
      <a
        href="#main-content"
        className="bg-foreground text-background focus-visible:ring-ring sr-only z-(--z-skip) rounded-md px-3 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:outline-none focus-visible:ring-[3px]"
      >
        Skip to content
      </a>
      <HolidaySnow />
      <AppSidebar />
      <main
        ref={main}
        id="main-content"
        tabIndex={-1}
        className={cn(
          // The workspace is its own round, layered surface above the frame.
          // The border and shadow come from the theme tokens, so Graphite can
          // keep the tone separation and other themes keep their elevation.
          "orlon-workspace bg-background @container relative h-full w-0 flex-shrink flex-grow overflow-y-auto overflow-x-hidden overscroll-contain scroll-auto outline-none md:my-2 md:mr-2 md:h-[calc(100%-1rem)] md:rounded-2xl md:border md:border-(--workspace-border) md:[box-shadow:var(--workspace-shadow)] md:transition-[margin] md:duration-(--duration-sidebar) md:ease-(--ease-layout) md:ml-2",
          quiet && "orlon-no-scrollbar"
        )}
      >
        <Header />
        {children}
      </main>
      <ShortcutsDialog />
      <NavPrefetch />
    </div>
  )
}
