"use client"

import { HistoryTrigger } from "@/app/components/history/history-trigger"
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
import { FolderOpen, MessageCircle, SquareTerminal } from "lucide-react"
import Link from "next/link"
import { useSyncExternalStore } from "react"
import { CREATE_NAV } from "./create-nav"
import { isNavVisible, type AccountNavItem } from "./nav-flags"
import { PenIcon } from "./nav-icons"
import { NAV_ICON, RAIL_BUTTON, RAIL_BUTTON_ACTIVE } from "./nav-styles"
import { SidebarToggleIcon } from "./sidebar-toggle-icon"

const noopSubscribe = () => () => {}

// Mirrors the sidebar's main navigation, glyph for glyph.
const ITEMS = [
  { href: "/", label: "New chat", Icon: PenIcon, isActive: () => false },
  {
    href: "/projects",
    account: "projects" as AccountNavItem,
    label: "Projects",
    Icon: FolderOpen,
    isActive: (p: string) => p === "/projects" || p.startsWith("/p/"),
  },
] as const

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
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false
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
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onOpen}
              aria-label="Open sidebar"
              className="group/toggle text-foreground/75 hover:text-foreground hover:bg-accent active:bg-selected focus-visible:bg-accent focus-visible:ring-ring mb-0.5 grid size-10 place-items-center rounded-[10px] transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
            >
              <OrlonIcon className="text-foreground ease-standard col-start-1 row-start-1 h-auto w-[24px] transition-[opacity,transform] duration-(--duration-hover) group-hover/toggle:scale-95 group-hover/toggle:opacity-0 group-focus-visible/toggle:scale-95 group-focus-visible/toggle:opacity-0" />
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

        <nav aria-label="Quick navigation" className="flex flex-col gap-px">
          {ITEMS.filter(
            (item) =>
              !("account" in item) || isNavVisible(item.account, signedIn)
          ).map(({ href, label, Icon, isActive }) => {
            const guestChat = href === "/" && !signedIn
            const name = guestChat ? "Chat" : label
            const IconComponent = guestChat ? MessageCircle : Icon
            const active = isActive(pathname) || (guestChat && (pathname === "/" || pathname.startsWith("/c/")))
            return (
              <Tooltip key={href}>
                <TooltipTrigger asChild>
                  <Link
                    href={href}
                    onClick={
                      href === "/" && signedIn
                        ? () => triggerNewChat({ signedIn })
                        : undefined
                    }
                    aria-label={name}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      RAIL_BUTTON,
                      href === "/" && "text-foreground [&>svg]:text-foreground",
                      active && RAIL_BUTTON_ACTIVE
                    )}
                  >
                    <IconComponent {...NAV_ICON} />
                  </Link>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={8}>
                  {name}
                </TooltipContent>
              </Tooltip>
            )
          })}
          {CREATE_NAV.map(({ href, label, Icon }) => {
            const active = pathname === href
            return (
              <Tooltip key={href}>
                <TooltipTrigger asChild>
                  <Link
                    href={href}
                    aria-label={label}
                    aria-current={active ? "page" : undefined}
                    className={cn(RAIL_BUTTON, active && RAIL_BUTTON_ACTIVE)}
                  >
                    <Icon {...NAV_ICON} />
                  </Link>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={8}>
                  {label}
                </TooltipContent>
              </Tooltip>
            )
          })}
          <Tooltip>
            <TooltipTrigger asChild>
              <a
                href="/landing#orlon-code"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Orlon Code downloads (opens in a new tab)"
                className={RAIL_BUTTON}
              >
                <SquareTerminal {...NAV_ICON} />
              </a>
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={8}>
              Orlon Code
            </TooltipContent>
          </Tooltip>
        </nav>
        {mounted && (
          <HistoryTrigger hasSidebar={false} hasPopover={false} shortcutOnly shortcut={!open} />
        )}

        <div className="mt-auto">
          <SidebarAccount variant="rail" surfaces={surfaces} />
        </div>
      </div>
    </TooltipProvider>
  )
}
