"use client"

import {
  SidebarAccount,
  type AccountSurfaces,
} from "@/app/components/layout/account/sidebar-account"
import { OrlonIcon } from "@/components/icons/orlon"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { triggerNewChat } from "@/lib/chat-store/new-chat"
import { shortcutLabel } from "@/lib/shortcuts"
import { cn } from "@/lib/utils"
import Link from "next/link"
import { CREATE_NAV } from "./create-nav"
import { isNavVisible, type AccountNavItem } from "./nav-flags"
import { FolderNavIcon, PenIcon } from "./nav-icons"
import { NavMore } from "./nav-more"
import { NAV_ICON, RAIL_BUTTON, RAIL_BUTTON_ACTIVE } from "./nav-styles"
import { SidebarToggleIcon } from "./sidebar-toggle-icon"

// Mirrors the sidebar's main navigation, glyph for glyph.
const ITEMS = [
  { href: "/", label: "New chat", Icon: PenIcon, isActive: () => false },
  {
    href: "/projects",
    account: "projects" as AccountNavItem,
    label: "Projects",
    Icon: FolderNavIcon,
    isActive: (p: string) => p === "/projects" || p.startsWith("/p/"),
  },
] as const

function RailDivider() {
  return <div aria-hidden className="bg-border/50 my-1.5 h-px w-6" />
}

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
    <Tooltip>
      <TooltipTrigger asChild>
        <Link
          href={href}
          onClick={onClick}
          aria-label={label}
          aria-current={active ? "page" : undefined}
          className={cn(RAIL_BUTTON, active && RAIL_BUTTON_ACTIVE, className)}
        >
          {children}
        </Link>
      </TooltipTrigger>
      <TooltipContent side="right" sideOffset={8}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

export function SidebarRail({
  open,
  pathname,
  onOpen,
  surfaces,
  signedIn,
}: {
  open: boolean
  pathname: string
  onOpen: () => void
  surfaces: AccountSurfaces
  signedIn: boolean
}) {
  const visibleItems = ITEMS.filter(
    (item) => !("account" in item) || isNavVisible(item.account, signedIn)
  )
  return (
    <TooltipProvider delayDuration={150}>
      <div
        inert={open}
        aria-hidden={open}
        data-nav-icons=""
        className={cn(
          "orlon-sidebar-edge bg-sidebar fixed inset-y-0 left-0 z-(--z-nav) hidden w-(--sidebar-rail-width) flex-col items-center px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] select-none md:flex",
          "ease-standard transition-[opacity,visibility] motion-reduce:transition-none",
          // Wait for the expanded panel's slide to finish before revealing the rail.
          open
            ? "invisible pointer-events-none opacity-0 duration-0"
            : "visible opacity-100 delay-(--duration-sidebar) duration-(--duration-hover)"
        )}
      >
        {/* The logo is the toggle: hover swaps it for the open glyph, so the
            rail reads as one column starting from the brand mark. */}
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onOpen}
              aria-label="Open sidebar"
              className="group/toggle text-foreground/75 hover:text-foreground hover:bg-accent active:bg-selected focus-visible:bg-accent focus-visible:ring-ring mb-1 grid size-10 place-items-center rounded-[10px] outline-none focus-visible:ring-[3px] focus-visible:ring-inset pointer-coarse:size-11"
            >
              <OrlonIcon className="text-foreground ease-standard col-start-1 row-start-1 size-[18px] transition-[opacity,transform] duration-(--duration-hover) group-hover/toggle:scale-95 group-hover/toggle:opacity-0 group-focus-visible/toggle:scale-95 group-focus-visible/toggle:opacity-0" />
              <SidebarToggleIcon
                direction="open"
                size={20}
                strokeWidth={1.8}
                className="ease-standard col-start-1 row-start-1 scale-95 opacity-0 transition-[opacity,transform] duration-(--duration-hover) group-hover/toggle:scale-100 group-hover/toggle:opacity-100 group-focus-visible/toggle:scale-100 group-focus-visible/toggle:opacity-100"
              />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right" sideOffset={8}>
            Open sidebar {shortcutLabel(["mod", "B"])}
          </TooltipContent>
        </Tooltip>

        <nav aria-label="Quick navigation" className="flex flex-col items-center gap-0.5">
          {/* New chat is the primary action: filled like the sidebar's
              accent row, so it stands apart from the quiet destinations. */}
          <RailLink
            href="/"
            label="New chat"
            onClick={() => triggerNewChat({ signedIn })}
            className="bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary/90 focus-visible:bg-sidebar-primary [&>svg]:text-sidebar-primary-foreground hover:text-sidebar-primary-foreground mb-0.5 shadow-[0_1px_3px_rgb(0_0_0/0.10)]"
          >
            <PenIcon {...NAV_ICON} />
          </RailLink>
          {visibleItems
            .filter((item) => item.href !== "/")
            .map(({ href, label, Icon, isActive }) => (
              <RailLink
                key={href}
                href={href}
                label={label}
                active={isActive(pathname)}
              >
                <Icon {...NAV_ICON} />
              </RailLink>
            ))}
          <RailDivider />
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
          <div className="pt-0.5">
            <NavMore
              pathname={pathname}
              iconOnly
              className={RAIL_BUTTON}
              activeClassName={RAIL_BUTTON_ACTIVE}
            />
          </div>
        </nav>
        {/* The account divider anchors the avatar row, so the long empty
            stretch above it reads as intentional breathing room. */}
        <div className="mt-auto flex flex-col items-center pt-2">
          <RailDivider />
          <SidebarAccount variant="rail" surfaces={surfaces} />
        </div>
      </div>
    </TooltipProvider>
  )
}
