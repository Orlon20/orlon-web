"use client"

import { MenuTwoLineIcon } from "@/app/components/layout/sidebar/sidebar-toggle-icon"
import { useSidebarToggle } from "@/app/components/layout/sidebar/use-sidebar-toggle"
import { useEdgeSwipeOpen } from "@/components/ui/use-drawer-swipe"

/**
 * Mobile drawer trigger. On desktop the sidebar rail owns the toggle; this
 * button is hidden with CSS so it never flashes during hydration.
 */
export function HeaderSidebarTrigger() {
  const { openMobile, setOpenMobile } = useSidebarToggle()
  const swipe = useEdgeSwipeOpen({ onOpen: () => setOpenMobile(true) })

  return (
    <button
      type="button"
      {...swipe}
      onClick={() => setOpenMobile(true)}
      className="pointer-events-auto grid size-11 touch-pan-y place-items-center rounded-[10px] transition-colors outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring md:hidden"
      aria-label="Open navigation"
      aria-expanded={openMobile}
    >
      <MenuTwoLineIcon size={20} strokeWidth={1.8} />
    </button>
  )
}
