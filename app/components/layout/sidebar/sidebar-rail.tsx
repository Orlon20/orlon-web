"use client"

import { HistoryTrigger } from "@/app/components/history/history-trigger"
import {
  SidebarAccount,
  type AccountSurfaces,
} from "@/app/components/layout/account/sidebar-account"
import { OrlonCodeDialog } from "@/app/components/layout/orlon-code-dialog"
import { OrlonIcon } from "@/components/icons/orlon"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { triggerNewChat } from "@/lib/chat-store/new-chat"
import { shortcutLabel } from "@/lib/shortcuts"
import { cn } from "@/lib/utils"
import { Bookmark, FolderOpen, SquareTerminal } from "lucide-react"
import Link from "next/link"
import { useState, useSyncExternalStore } from "react"
import { CREATE_NAV } from "./create-nav"
import { isNavVisible, type AccountNavItem } from "./nav-flags"
import { CompassIcon, ShapesIcon, SquarePenIcon } from "./nav-icons"
import { NAV_ICON, RAIL_BUTTON, RAIL_BUTTON_ACTIVE } from "./nav-styles"
import { SidebarToggleIcon } from "./sidebar-toggle-icon"

const noopSubscribe = () => () => {}

// Mirrors the sidebar's main navigation, glyph for glyph.
const ITEMS = [
  { href: "/", label: "New chat", Icon: SquarePenIcon, isActive: () => false },
  {
    href: "/discover",
    label: "Discover",
    Icon: CompassIcon,
    isActive: (p: string) => p === "/discover",
  },
  {
    href: "/saved",
    account: "saved" as AccountNavItem,
    label: "Saved",
    Icon: Bookmark,
    isActive: (p: string) => p === "/saved",
  },
  {
    href: "/projects",
    account: "projects" as AccountNavItem,
    label: "Projects",
    Icon: FolderOpen,
    isActive: (p: string) => p === "/projects" || p.startsWith("/p/"),
  },
] as const

/**
 * Create opens a flyout beside the rail rather than navigating, so the
 * collapsed rail never jumps to a page. Its tooltip is held back while the
 * menu is open so the two never overlap.
 */
function RailCreateMenu({ pathname }: { pathname: string }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [tipOpen, setTipOpen] = useState(false)
  const active = pathname.startsWith("/create")

  return (
    <DropdownMenu
      open={menuOpen}
      onOpenChange={(next) => {
        setMenuOpen(next)
        if (next) setTipOpen(false)
      }}
    >
      <Tooltip open={tipOpen && !menuOpen} onOpenChange={setTipOpen}>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Create"
              className={cn(
                RAIL_BUTTON,
                active && RAIL_BUTTON_ACTIVE,
                "data-[state=open]:bg-selected data-[state=open]:[&>svg]:text-foreground"
              )}
            >
              <ShapesIcon {...NAV_ICON} />
            </button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="right" sideOffset={8}>
          Create
        </TooltipContent>
      </Tooltip>
      <DropdownMenuContent
        side="right"
        align="start"
        sideOffset={8}
        className="min-w-48 p-1"
      >
        {CREATE_NAV.map(({ href, label, Icon }) => {
          const current = pathname === href
          return (
            <DropdownMenuItem
              key={href}
              asChild
              className={cn(
                "text-foreground/85 h-10 gap-3 rounded-[10px] px-3 text-sm",
                current && "bg-selected focus:bg-selected text-foreground"
              )}
            >
              <Link href={href} aria-current={current ? "page" : undefined}>
                <Icon {...NAV_ICON} />
                <span className="truncate">{label}</span>
              </Link>
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * Compact desktop navigation shown while the sidebar is closed. It sits
 * beneath the sidebar panel, so opening slides the panel over it and closing
 * reveals it again. The narrow rail centres its icons in its own width.
 */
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
  const [orlonCodeOpen, setOrlonCodeOpen] = useState(false)
  return (
    <TooltipProvider delayDuration={150}>
      <div
        inert={open}
        aria-hidden={open}
        data-nav-icons=""
        className={cn(
          "bg-sidebar fixed inset-y-0 left-0 z-(--z-nav) hidden w-(--sidebar-rail-width) flex-col items-center rounded-r-2xl border-y-0 border-l-0 border-r border-solid border-sidebar-border px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] select-none md:flex",
          "ease-layout transition-opacity duration-(--duration-sidebar)",
          open ? "pointer-events-none opacity-0" : "opacity-100"
        )}
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onOpen}
              aria-label="Open sidebar"
              className="group/toggle text-foreground/75 hover:text-foreground hover:bg-accent active:bg-selected focus-visible:bg-accent focus-visible:ring-ring/35 mb-0.5 grid size-10 place-items-center rounded-[10px] transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
            >
              <OrlonIcon className="text-foreground ease-standard col-start-1 row-start-1 h-auto w-[26px] transition-[opacity,transform] duration-(--duration-hover) group-hover/toggle:scale-95 group-hover/toggle:opacity-0 group-focus-visible/toggle:scale-95 group-focus-visible/toggle:opacity-0" />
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
            const active = isActive(pathname)
            return (
              <Tooltip key={href}>
                <TooltipTrigger asChild>
                  <Link
                    href={href}
                    onClick={
                      href === "/"
                        ? () => triggerNewChat({ signedIn })
                        : undefined
                    }
                    aria-label={label}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      RAIL_BUTTON,
                      href === "/" && "text-foreground [&>svg]:text-foreground",
                      active && RAIL_BUTTON_ACTIVE
                    )}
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
              <button
                type="button"
                onClick={() => setOrlonCodeOpen(true)}
                aria-label="Orlon Code"
                aria-haspopup="dialog"
                className={RAIL_BUTTON}
              >
                <SquareTerminal {...NAV_ICON} />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={8}>
              Orlon Code
            </TooltipContent>
          </Tooltip>
          <RailCreateMenu pathname={pathname} />
        </nav>
        {mounted && (
          <HistoryTrigger hasSidebar={false} hasPopover={false} shortcutOnly shortcut={!open} />
        )}
        <OrlonCodeDialog open={orlonCodeOpen} onOpenChange={setOrlonCodeOpen} />

        <div className="mt-auto">
          <SidebarAccount variant="rail" surfaces={surfaces} />
        </div>
      </div>
    </TooltipProvider>
  )
}
