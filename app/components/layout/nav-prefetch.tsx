"use client"

import { useRouter } from "next/navigation"
import { useEffect } from "react"

/**
 * Warms a page the moment someone shows they're about to open it, so the
 * click lands on a page that's already loaded.
 *
 * Every page here is dynamic (the layout reads the session), and Next.js does
 * not prefetch dynamic pages on its own. So navigation links in the sidebar,
 * the rail and the header are prefetched on hover, touch or keyboard focus.
 * `router.prefetch` loads the full page and keeps it for a few minutes. Each
 * address is warmed at most once a minute, and links elsewhere on the page
 * are left alone, to keep the extra server work small.
 */
const NAV_AREAS = '[data-slot="sidebar"], [data-nav-icons], header'
const REWARM_MS = 60_000

export function NavPrefetch() {
  const router = useRouter()

  useEffect(() => {
    const warmedAt = new Map<string, number>()
    const warm = (href: string) => {
      const now = Date.now()
      if ((warmedAt.get(href) ?? 0) > now - REWARM_MS) return
      warmedAt.set(href, now)
      router.prefetch(href)
    }
    const fromEvent = (event: Event) => {
      const link = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null
      if (!link || !link.closest(NAV_AREAS)) return
      const href = link.getAttribute("href") ?? ""
      if (!href.startsWith("/") || href.startsWith("//") || link.target === "_blank") return
      if (href === window.location.pathname) return
      warm(href)
    }
    // A drawer that opens is a strong signal: warm every section in it.
    const onDrawer = new MutationObserver(() => {
      const drawer = document.querySelector('[data-slot="sidebar"][data-mobile="true"]')
      if (!drawer) return
      for (const link of drawer.querySelectorAll<HTMLAnchorElement>("nav a[href^='/'], a[href^='/create'], a[href='/apps'], a[href='/projects']")) {
        const href = link.getAttribute("href")
        if (href && href !== window.location.pathname && !href.startsWith("//")) warm(href)
      }
    })
    onDrawer.observe(document.body, { childList: true })

    document.addEventListener("pointerover", fromEvent, { passive: true })
    document.addEventListener("touchstart", fromEvent, { passive: true })
    document.addEventListener("focusin", fromEvent)
    return () => {
      onDrawer.disconnect()
      document.removeEventListener("pointerover", fromEvent)
      document.removeEventListener("touchstart", fromEvent)
      document.removeEventListener("focusin", fromEvent)
    }
  }, [router])

  return null
}
