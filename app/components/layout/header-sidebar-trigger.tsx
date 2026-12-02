"use client"

import { MenuTwoLineIcon } from "@/app/components/layout/sidebar/sidebar-toggle-icon"
import { useSidebarToggle } from "@/app/components/layout/sidebar/use-sidebar-toggle"

/**
 * Mobile drawer trigger. On desktop the sidebar rail owns the toggle; this
 * button is hidden with CSS so it never flashes during hydration.
 */
export function HeaderSidebarTrigger() {
  const { openMobile, setOpenMobile } = useSidebarToggle()

  return (
    <button
      type="button"
      onClick={() => setOpenMobile(true)}
      className="pointer-events-auto grid size-11 place-items-center rounded-full transition-colors outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring md:hidden"
      aria-label="Open navigation"
      aria-expanded={openMobile}
    >
      <MenuTwoLineIcon size={20} strokeWidth={1.8} />
    </button>
  )
}
