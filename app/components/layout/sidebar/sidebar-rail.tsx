"use client"

import {
  SidebarAccount,
  type AccountSurfaces,
} from "@/app/components/layout/account/sidebar-account"
import { OrlonIcon } from "@/components/icons/orlon"
import { TooltipProvider } from "@/components/ui/tooltip"
import { triggerNewChat } from "@/lib/chat-store/new-chat"
import { shortcutLabel } from "@/lib/shortcuts"
import { cn } from "@/lib/utils"
import { useChatLanguage } from "@/lib/user-preference-store/device-values"
import { CreditCard, Search } from "lucide-react"
import Link from "next/link"
import { CREATE_NAV } from "./create-nav"
import { isNavVisible } from "./nav-flags"
import { FolderNavIcon, PenIcon } from "./nav-icons"
import { NavMore } from "./nav-more"
import { NAV_ICON, NEW_CHAT_ACCENT, RAIL_BUTTON, RAIL_BUTTON_ACTIVE } from "./nav-styles"
import { RailTip } from "./rail-tip"
import { SidebarToggleIcon } from "./sidebar-toggle-icon"

function RailLink({
  href,
  label,
  active,
  className,
  onClick,
  children,
}: {
  href: string
  label: string
  active?: boolean
  className?: string
  onClick?: () => void
  children: React.ReactNode
}) {
  return (
    <RailTip label={label}>
      <Link
        href={href}
        onClick={onClick}
        aria-label={label}
        aria-current={active ? "page" : undefined}
        className={cn(RAIL_BUTTON, active && RAIL_BUTTON_ACTIVE, className)}
      >
        {children}
      </Link>
    </RailTip>
  )
}

export function SidebarRail({
  open,
  pathname,
  onOpen,
  onSearch,
  surfaces,
  signedIn,
}: {
  open: boolean
  pathname: string
  onOpen: () => void
  onSearch: () => void
  surfaces: AccountSurfaces
  signedIn: boolean
}) {
  const { copy, shared, language } = useChatLanguage()
  return (
    <TooltipProvider delayDuration={150}>
      <div
        inert={open}
        aria-hidden={open}
        data-nav-icons=""
        className={cn(
          // Include the workspace's left margin so icons sit halfway between
          // the window edge and the visible edge of the workspace.
          "orlon-sidebar-edge bg-sidebar fixed inset-y-0 left-0 z-(--z-nav) hidden w-[calc(var(--sidebar-rail-width)+0.5rem)] flex-col items-center gap-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] select-none md:flex",
          "ease-standard transition-[opacity,visibility] motion-reduce:transition-none",
          // Wait for the expanded panel's slide to finish before revealing the rail.
          open
            ? "invisible pointer-events-none opacity-0 duration-0"
            : "visible opacity-100 delay-(--duration-sidebar) duration-(--duration-hover)"
        )}
      >
        {/* The logo is the toggle: hover swaps it for the open glyph, so the
            rail reads as one column starting from the brand mark. */}
        <RailTip label={shared.openSidebar} shortcut={shortcutLabel(["mod", "B"])}>
          <button
            type="button"
            onClick={onOpen}
            lang={language}
            aria-label={shared.openSidebar}
            aria-expanded={false}
            className={cn(RAIL_BUTTON, "group/toggle grid shrink-0 place-items-center")}
          >
            <OrlonIcon className="col-start-1 row-start-1 size-5 transition-opacity group-hover/toggle:opacity-0 group-focus-visible/toggle:opacity-0 motion-reduce:transition-none" />
            <SidebarToggleIcon
              direction="open"
              size={20}
              strokeWidth={1.8}
              className="col-start-1 row-start-1 opacity-0 transition-opacity group-hover/toggle:opacity-100 group-focus-visible/toggle:opacity-100 motion-reduce:transition-none"
            />
          </button>
        </RailTip>

        <nav lang={language} aria-label={shared.navigation} className="orlon-no-scrollbar flex min-h-0 w-full flex-col items-center gap-1 overflow-y-auto [&>*]:shrink-0">
          <RailLink
            href="/"
            label={copy.newChat}
            onClick={() => triggerNewChat({ signedIn })}
            className={NEW_CHAT_ACCENT}
          >
            <PenIcon {...NAV_ICON} />
          </RailLink>
          <RailTip label={copy.search} shortcut={shortcutLabel(["mod", "K"])}>
            <button type="button" aria-label={copy.search} aria-haspopup="dialog" onClick={onSearch} className={RAIL_BUTTON}>
              <Search {...NAV_ICON} />
            </button>
          </RailTip>
          <div aria-hidden className="bg-foreground/10 my-1 h-px w-5" />
          {isNavVisible("projects", signedIn) && (
            <RailLink href="/projects" label={copy.projects} active={pathname === "/projects" || pathname.startsWith("/p/")}>
              <FolderNavIcon {...NAV_ICON} />
            </RailLink>
          )}
          {CREATE_NAV.map(({ href, label, Icon }) => (
            <RailLink
              key={href}
              href={href}
              label={label}
              active={pathname === href}
            >
              <Icon {...NAV_ICON} />
            </RailLink>
          ))}
          <RailLink
            href="/upgrade"
            label="Membership"
            active={pathname === "/upgrade"}
          >
            <CreditCard {...NAV_ICON} />
          </RailLink>
          <NavMore
            pathname={pathname}
            iconOnly
            className={RAIL_BUTTON}
            activeClassName={RAIL_BUTTON_ACTIVE}
          />
        </nav>
        <div className="mt-auto shrink-0 empty:hidden">
          <SidebarAccount variant="rail" surfaces={surfaces} />
        </div>
      </div>
    </TooltipProvider>
  )
}
