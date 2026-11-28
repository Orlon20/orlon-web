"use client"

import { MenuTwoLineIcon } from "@/app/components/layout/sidebar/sidebar-toggle-icon"
import { useSidebarToggle } from "@/app/components/layout/sidebar/use-sidebar-toggle"
import { cn } from "@/lib/utils"

const HEADER_ICON_BUTTON =
  "text-foreground/90 hover:text-foreground hover:bg-muted active:bg-muted/70 bg-card border-input pointer-events-auto rounded-full border p-2.5 shadow-xs transition-colors focus-visible:ring-ring outline-none focus-visible:ring-[3px]"

/**
 * Mobile drawer trigger. On desktop the sidebar rail owns the toggle; this
 * button is hidden with CSS so it never flashes during hydration.
 */
export function HeaderSidebarTrigger() {
  const { openMobile, setOpenMobile } = useSidebarToggle()

  return (
    <>
      <button
        type="button"
        onClick={() => setOpenMobile(true)}
        className={cn(
          HEADER_ICON_BUTTON,
          "group/menu size-10 items-center justify-center p-0 active:scale-[0.96] md:hidden",
          "inline-flex transition-[color,background-color,transform]"
        )}
        aria-label="Open navigation"
        aria-expanded={openMobile}
      >
        <MenuTwoLineIcon size={20} strokeWidth={2} />
      </button>
    </>
  )
}
