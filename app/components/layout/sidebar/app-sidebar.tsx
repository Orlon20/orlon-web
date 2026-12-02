"use client"

import { HistoryTrigger } from "@/app/components/history/history-trigger"
import { groupChatsByDate } from "@/app/components/history/utils"
import {
  OrlonAuthDialog,
  type AuthMode,
} from "@/app/components/layout/account/orlon-auth-dialog"
import {
  SidebarAccount,
  type AccountSurfaces,
} from "@/app/components/layout/account/sidebar-account"
import { UsageDialog } from "@/app/components/layout/account/usage-dialog"
import type { SettingsTab } from "@/app/components/layout/settings/settings-content"
import { SettingsDialog } from "@/app/components/layout/settings/settings-trigger"
import { OrlonIcon } from "@/components/icons/orlon"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
} from "@/components/ui/sidebar"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { useEdgeSwipeOpen } from "@/components/ui/use-drawer-swipe"
import { useChats } from "@/lib/chat-store/chats/provider"
import { triggerNewChat } from "@/lib/chat-store/new-chat"
import { useChatSession } from "@/lib/chat-store/session/provider"
import { APP_NAME } from "@/lib/config"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { useProjects } from "@/lib/projects/provider"
import { shortcutLabel } from "@/lib/shortcuts"
import { cn } from "@/lib/utils"
import { ArrowCircleUpIcon } from "@phosphor-icons/react"
import {
  ArrowUpRight,
  FolderOpen,
  Search,
  SquareTerminal,
  X,
} from "lucide-react"
import Link from "next/link"
import { useParams, usePathname, useSearchParams } from "next/navigation"
import { useEffect, useMemo, useState } from "react"
import { CREATE_NAV } from "./create-nav"
import { isNavVisible } from "./nav-flags"
import { SquarePenIcon } from "./nav-icons"
import {
  NAV_ICON,
  NAV_ICON_ACTIVE,
  NAV_ICON_COLOR,
  NAV_TRANSITION,
} from "./nav-styles"
import { SidebarItem } from "./sidebar-item"
import { SidebarRail } from "./sidebar-rail"
import { SidebarToggleIcon } from "./sidebar-toggle-icon"
import { useSidebarToggle } from "./use-sidebar-toggle"

// Sidebar grid: 8px panel inset + 12px row padding puts every 18px icon's
// centre 29px from the edge and every label at 50px (12px icon gap). Hover
// and selected surfaces match the composer's quiet controls: a flat fill, a
// small radius, no outline. Rows are 36px with 14px labels on desktop, the
// density people know from other assistants, and stay 44px on touch.
const SIDEBAR_ROW = `group/row text-foreground/80 hover:bg-accent hover:text-foreground active:bg-selected focus-visible:bg-accent focus-visible:ring-ring focus-visible:ring-inset ${NAV_ICON_COLOR} flex h-9 w-full items-center gap-3 rounded-[10px] px-3 text-left text-[0.875rem] leading-5 outline-none focus-visible:ring-[3px] max-md:h-11 max-md:rounded-xl max-md:text-[1rem] max-md:leading-6 ${NAV_TRANSITION}`
const SIDEBAR_ROW_ACTIVE = `bg-selected hover:bg-selected focus-visible:bg-selected text-foreground ${NAV_ICON_ACTIVE}`
const SIDEBAR_LABEL =
  "text-muted-foreground px-3 pt-4 pb-1 text-[0.75rem] leading-4 font-medium tracking-[-0.005em] max-md:pt-3 max-md:text-[0.8125rem]"

const ICON = NAV_ICON

// Sidebar and rail icon buttons share the nav rows' shape and surfaces.
const HEADER_ICON_BUTTON = `text-foreground/75 hover:text-foreground hover:bg-accent active:bg-selected focus-visible:bg-accent focus-visible:text-foreground focus-visible:ring-ring inline-flex size-9 items-center justify-center rounded-[10px] bg-transparent p-0 outline-none focus-visible:ring-[3px] focus-visible:ring-inset ${NAV_TRANSITION}`

function NavLink({
  href,
  icon,
  label,
  active,
  onNavigate,
  className,
}: {
  href: string
  icon: React.ReactNode
  label: string
  active: boolean
  onNavigate: () => void
  className?: string
}) {
  return (
    <Link
      href={href}
      className={cn(SIDEBAR_ROW, active && SIDEBAR_ROW_ACTIVE, className)}
      aria-current={active ? "page" : undefined}
      onClick={onNavigate}
    >
      {icon}
      <span className="truncate">{label}</span>
    </Link>
  )
}

/**
 * The app's destinations, one flat list shared by the desktop sidebar and the
 * phone drawer. Create used to be a group that folded itself away after ten
 * idle seconds; two destinations do not need a group, and a menu that closes
 * on its own reads as a glitch.
 */
function PrimaryNav({
  pathname,
  signedIn,
  onNavigate,
  search,
}: {
  pathname: string
  signedIn: boolean
  onNavigate: () => void
  /** The desktop search row; the phone header has its own search. */
  search?: React.ReactNode
}) {
  const inProjects = pathname === "/projects" || pathname.startsWith("/p/")
  return (
    <div className="flex flex-col gap-px">
      <NavLink
        href="/"
        icon={<SquarePenIcon {...ICON} />}
        label="New chat"
        className="text-foreground [&>svg]:text-foreground font-medium"
        active={false}
        onNavigate={() => {
          triggerNewChat({ signedIn })
          onNavigate()
        }}
      />
      {search}
      {isNavVisible("projects", signedIn) && (
        <NavLink
          href="/projects"
          icon={<FolderOpen {...ICON} />}
          label="Projects"
          active={inProjects}
          onNavigate={onNavigate}
        />
      )}
      {CREATE_NAV.map(({ href, label, Icon }) => (
        <NavLink
          key={href}
          href={href}
          icon={<Icon {...ICON} />}
          label={label}
          active={pathname === href}
          onNavigate={onNavigate}
        />
      ))}
      <Link
        href="/home#orlon-code"
        onClick={onNavigate}
        className={SIDEBAR_ROW}
      >
        <SquareTerminal {...ICON} />
        <span className="flex-1 truncate">Orlon Code</span>
        {/* It opens Orlon's page about the desktop app, outside the chat. */}
        <ArrowUpRight
          aria-hidden="true"
          className="text-muted-icon size-3.5 shrink-0 opacity-0 transition-opacity duration-(--duration-hover) group-hover/row:opacity-100 group-focus-visible/row:opacity-100 max-md:opacity-100"
          strokeWidth={1.8}
        />
      </Link>
    </div>
  )
}

// Recent projects sit above the chat list; the rest are a tap away.
const SIDEBAR_PROJECTS = 5

function ProjectsSection() {
  const { projects } = useProjects()
  const { getChatById } = useChats()
  // From the address itself, so a chat that was just created (its address
  // set in place) is already known here.
  const { chatId: currentChatId } = useChatSession()
  const pathname = usePathname() || "/"
  if (!projects.length) return null
  const currentProject = currentChatId
    ? getChatById(currentChatId)?.project_id
    : null
  const shown = projects.slice(0, SIDEBAR_PROJECTS)
  return (
    <section aria-label="Projects">
      <h3 className={SIDEBAR_LABEL}>Projects</h3>
      <div className="flex flex-col gap-0.5">
        {shown.map((p) => {
          const active = pathname === `/p/${p.id}` || currentProject === p.id
          return (
            <Link
              key={p.id}
              href={`/p/${p.id}`}
              aria-current={pathname === `/p/${p.id}` ? "page" : undefined}
              className={cn(
                "text-foreground/90 hover:bg-accent hover:text-foreground focus-visible:bg-accent focus-visible:ring-ring flex h-8 items-center gap-3 rounded-[10px] pr-3 pl-3 text-[0.9375rem] leading-5 outline-none focus-visible:ring-[3px] focus-visible:ring-inset max-md:h-11 max-md:rounded-xl max-md:text-[1rem] max-md:leading-6",
                NAV_TRANSITION,
                active && "bg-selected hover:bg-selected text-foreground"
              )}
            >
              <FolderOpen
                className="text-muted-icon size-[18px] shrink-0"
                strokeWidth={1.8}
              />
              <span className="truncate">{p.name}</span>
            </Link>
          )
        })}
        {projects.length > SIDEBAR_PROJECTS && (
          <Link
            href="/projects"
            className={cn(
              "text-muted-foreground hover:text-foreground hover:bg-accent focus-visible:bg-accent focus-visible:ring-ring flex h-8 items-center rounded-[10px] pr-3 pl-[42px] text-[0.8125rem] outline-none focus-visible:ring-[3px] focus-visible:ring-inset max-md:h-10 max-md:rounded-xl",
              NAV_TRANSITION
            )}
          >
            All projects
          </Link>
        )}
      </div>
    </section>
  )
}

function ChatHistory({ currentChatId }: { currentChatId: string }) {
  const { chats, pinnedChats } = useChats()
  const { projects } = useProjects()
  const signedIn = useOrlonAccount().account.state === "signedIn"
  const groups = useMemo(() => groupChatsByDate(chats, "") ?? [], [chats])
  if (pinnedChats.length === 0 && groups.length === 0) {
    if (projects.length) return <ProjectsSection />
    return (
      <section aria-label="Chats">
        <h3 className={SIDEBAR_LABEL}>Chats</h3>
        {/* Desktop keeps the compact, left-aligned note. Phones get the
            quiet centered empty state from the native drawer language. */}
        {/* A note, not a control. The account pill and the sign-in row above
            are how a guest signs in; making this paragraph a second button
            meant the empty state looked like a call to action and competed
            with them. */}
        <div className="hidden px-3 pt-1 pb-2 md:block">
          <p className="text-muted-foreground text-[0.875rem] leading-5">
            {signedIn ? "No chats yet" : "Sign in to sync chats"}
          </p>
          <p className="text-muted-foreground mt-0.5 text-[0.8125rem] leading-5">
            {signedIn
              ? "Your chats will appear here."
              : "Keep your conversations across devices."}
          </p>
        </div>
        <div className="px-3 pt-1 pb-3 md:hidden">
          <p className="text-muted-foreground text-[0.875rem] leading-5">
            {signedIn ? "No chats yet" : "Sign in to sync chats"}
          </p>
          <p className="text-muted-foreground mt-0.5 text-[0.8125rem] leading-5">
            {signedIn
              ? "Your chats will appear here."
              : "Keep your conversations across devices."}
          </p>
        </div>
      </section>
    )
  }

  const sections = [
    ...(pinnedChats.length > 0 ? [{ name: "Pinned", chats: pinnedChats }] : []),
    ...groups,
  ]

  return (
    <div className="flex flex-col gap-1">
      <ProjectsSection />
      {sections.map((section) => (
        <section key={section.name} aria-label={section.name}>
          <h3 className={SIDEBAR_LABEL}>{section.name}</h3>
          <div className="flex flex-col gap-px">
            {section.chats.map((chat) => (
              <SidebarItem
                key={chat.id}
                chat={chat}
                currentChatId={currentChatId}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

// Matches the Sheet's exit (data-[state=closed]:duration-300).
const SHEET_EXIT_MS = 300

export function AppSidebar() {
  const { open, isMobile, openMobile, setOpenMobile, setSidebarOpen } =
    useSidebarToggle()
  const edgeSwipe = useEdgeSwipeOpen({ onOpen: () => setOpenMobile(true) })
  // Seeded on the server, so account-only entries never flash on load and
  // update the moment someone signs in or out.
  const { account } = useOrlonAccount()
  const signedIn = account.state === "signedIn"
  const params = useParams<{ chatId?: string }>()
  const currentChatId = params?.chatId || ""
  const pathname = usePathname() || "/"
  const plan = signedIn ? account.user.plan : null
  const isPro = signedIn && plan === "pro"
  const footerActionLabel = !signedIn
    ? "Explore plans"
    : plan === "plus"
      ? "Upgrade to Pro"
      : "Upgrade plan"
  // Pro is the highest plan: there is no upgrade to offer, so no row.
  const showFooterAction = !isPro && pathname !== "/upgrade"

  // The mobile drawer always closes after navigating.
  useEffect(() => {
    setOpenMobile(false)
  }, [pathname, setOpenMobile])

  const closeMobile = () => {
    if (isMobile) setOpenMobile(false)
  }

  const handleClose = () => {
    if (isMobile) setOpenMobile(false)
    else setSidebarOpen(false)
  }

  // Surfaces opened from account rows render here, outside the sidebar. On
  // phones the sidebar is a modal Sheet that unmounts its content on close,
  // so they open after the Sheet's exit: they never stack and never vanish.
  const [settingsOpen, setSettingsOpen] = useState(false)
  // No section means the Settings home (the list on phones, General on desktop).
  const [settingsTab, setSettingsTab] = useState<SettingsTab | undefined>()
  const [usageOpen, setUsageOpen] = useState(false)
  const [authMode, setAuthMode] = useState<AuthMode | null>(null)

  // A link from outside the app (the landing page, a shared page, an email)
  // opens the real sign-in dialog by arriving at /?signin=login. The
  // parameter is consumed once and removed, so a reload does not reopen it.
  const searchParams = useSearchParams()
  useEffect(() => {
    const requested = searchParams?.get("signin")
    if (requested !== "login" && requested !== "signup") return
    setAuthMode(requested)
    const url = new URL(window.location.href)
    url.searchParams.delete("signin")
    window.history.replaceState(
      window.history.state,
      "",
      url.pathname + url.search + url.hash
    )
  }, [searchParams])

  const openFromSidebar = (show: () => void) => {
    if (!isMobile) return show()
    setOpenMobile(false)
    window.setTimeout(show, SHEET_EXIT_MS)
  }

  // The menu that opened a surface is gone; return focus to the nav trigger.
  const handleSurfaceOpenChange =
    (set: (open: boolean) => void) => (open: boolean) => {
      set(open)
      if (!open && isMobile) {
        requestAnimationFrame(() =>
          document
            .querySelector<HTMLElement>('[aria-label="Open navigation"]')
            ?.focus()
        )
      }
    }

  const surfaces: AccountSurfaces = {
    onNavigate: closeMobile,
    openSettings: (tab) =>
      openFromSidebar(() => {
        setSettingsTab(tab)
        setSettingsOpen(true)
      }),
    openUsage: () => openFromSidebar(() => setUsageOpen(true)),
    openAuth: (mode) => openFromSidebar(() => setAuthMode(mode)),
  }

  return (
    <>
      {isMobile && !openMobile && (
        // Thin strip on the left edge; a rightward swipe opens the drawer.
        <div
          aria-hidden
          className="fixed inset-y-0 left-0 z-(--z-nav) w-5 touch-pan-y"
          {...edgeSwipe}
        />
      )}
      <SidebarRail
        open={open}
        pathname={pathname}
        onOpen={() => setSidebarOpen(true)}
        surfaces={surfaces}
        signedIn={signedIn}
      />
      {/* Reserves the rail's width in the layout; animates with the sidebar. */}
      <div
        aria-hidden
        className={cn(
          "ease-layout hidden shrink-0 transition-[width] duration-(--duration-sidebar) md:block",
          open ? "w-0" : "w-(--sidebar-rail-width)"
        )}
      />
      <Sidebar
        variant="sidebar"
        collapsible="offcanvas"
        className="orlon-sidebar-edge bg-sidebar select-none md:border-none"
      >
        <SidebarHeader className="gap-0 p-2 pb-0.5 max-md:px-3 max-md:pt-2.5 max-md:pb-1.5">
          {isMobile ? (
            <div className="flex h-9 items-center justify-between">
              <Link
                href="/home"
                onClick={() => closeMobile()}
                aria-label={`${APP_NAME} home`}
                className="text-foreground hover:bg-accent focus-visible:ring-ring -ml-1.5 grid size-9 place-items-center rounded-xl outline-none focus-visible:ring-[3px]"
              >
                <OrlonIcon className="h-auto w-[22px]" />
              </Link>
              <button
                type="button"
                onClick={handleClose}
                className="text-muted-icon hover:text-foreground hover:bg-accent focus-visible:ring-ring -mr-1.5 grid size-9 place-items-center rounded-xl outline-none focus-visible:ring-[3px]"
                aria-label="Close sidebar"
              >
                <X className="size-[18px]" strokeWidth={1.8} />
              </button>
            </div>
          ) : (
            <div className="flex h-10 items-center justify-between">
              <Link
                href="/home"
                onClick={() => closeMobile()}
                aria-label={`${APP_NAME} home`}
                // Align the logo with the icons below it.
                className="text-foreground hover:bg-accent focus-visible:bg-accent focus-visible:ring-ring ease-standard ml-0.5 grid size-10 place-items-center rounded-[10px] transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
              >
                <OrlonIcon className="h-auto w-[26px] shrink-0" />
              </Link>

              <div className="flex items-center gap-0.5">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={handleClose}
                      className={cn("group/toggle", HEADER_ICON_BUTTON)}
                      aria-label="Close sidebar"
                    >
                      {isMobile ? (
                        <X className="size-[18px]" strokeWidth={1.8} />
                      ) : (
                        <SidebarToggleIcon
                          direction="close"
                          size={20}
                          strokeWidth={1.8}
                        />
                      )}
                    </button>
                  </TooltipTrigger>
                  {!isMobile && (
                    <TooltipContent>
                      Close sidebar {shortcutLabel(["mod", "B"])}
                    </TooltipContent>
                  )}
                </Tooltip>
              </div>
            </div>
          )}
        </SidebarHeader>

        {!isMobile && (
          <nav aria-label="Main" className="shrink-0 px-2 pt-1 pb-2">
            <PrimaryNav
              pathname={pathname}
              signedIn={signedIn}
              onNavigate={closeMobile}
              // Guests keep no chat list here, so there is nothing to search.
              search={
                signedIn ? (
                  <HistoryTrigger
                    hasSidebar={false}
                    hasPopover={false}
                    ariaLabel="Search chats"
                    // The rail owns the shortcut while this sidebar is closed.
                    shortcut={open}
                    classNameTrigger={cn(SIDEBAR_ROW, "bg-transparent")}
                    icon={<Search {...ICON} />}
                    label={
                      <>
                        <span className="flex-1 truncate">Search chats</span>
                        <kbd className="text-muted-foreground font-sans text-[0.75rem] tabular-nums opacity-0 transition-opacity duration-(--duration-hover) group-hover/row:opacity-100">
                          {shortcutLabel(["mod", "K"])}
                        </kbd>
                      </>
                    }
                  />
                ) : undefined
              }
            />
          </nav>
        )}

        <SidebarContent className="relative min-h-0 gap-0 overflow-hidden">
          <ScrollArea
            className={cn(
              "h-full [&_[data-slot=scroll-area-viewport]>div]:!block",
              !isMobile && "orlon-edge-fade-y"
            )}
          >
            <div className="px-2 pb-3 max-md:px-3">
              {isMobile && (
                <nav aria-label="Main" className="pt-1.5 pb-2">
                  <PrimaryNav
                    pathname={pathname}
                    signedIn={signedIn}
                    onNavigate={closeMobile}
                  />
                </nav>
              )}
              {/* Inset to the rows' text so it separates without boxing. */}
              <div
                aria-hidden="true"
                className="bg-border/45 mx-3 h-px max-md:mx-0"
              />
              <ChatHistory currentChatId={currentChatId} />
            </div>
          </ScrollArea>
        </SidebarContent>

        <SidebarFooter className="gap-0 px-2 pt-1 pb-2.5 max-md:px-3">
          {showFooterAction && (
            <Link
              href="/upgrade"
              onClick={() => closeMobile()}
              className="text-foreground/85 hover:bg-accent hover:text-foreground focus-visible:ring-ring ease-standard mb-1 flex h-10 items-center gap-3 rounded-[10px] px-3 text-[0.9375rem] font-normal transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] max-md:h-11 max-md:text-[1rem]"
            >
              <ArrowCircleUpIcon
                className="text-muted-icon size-[18px] shrink-0"
                weight="regular"
                aria-hidden="true"
              />
              <span className="truncate">{footerActionLabel}</span>
            </Link>
          )}
          <div
            aria-hidden="true"
            className="bg-border/45 mx-3 mb-1.5 h-px max-md:mx-0"
          />
          <SidebarAccount surfaces={surfaces} />
        </SidebarFooter>
      </Sidebar>
      <SettingsDialog
        // Keyed so each opening starts on the tab that was asked for.
        key={settingsTab ?? "home"}
        open={settingsOpen}
        initialTab={settingsTab}
        onOpenChange={handleSurfaceOpenChange(setSettingsOpen)}
        // Auth opens once Settings has exited, so the two never overlap.
        onRequestAuth={(mode) =>
          window.setTimeout(() => surfaces.openAuth(mode), SHEET_EXIT_MS)
        }
      />
      <UsageDialog
        open={usageOpen}
        onOpenChange={handleSurfaceOpenChange(setUsageOpen)}
      />
      <OrlonAuthDialog
        open={authMode !== null}
        onOpenChange={handleSurfaceOpenChange((open) => {
          if (!open) setAuthMode(null)
        })}
        initialMode={authMode ?? "login"}
      />
    </>
  )
}
