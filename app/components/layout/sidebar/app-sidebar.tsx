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
import { useFollowSwipeOpen } from "@/components/ui/use-drawer-swipe"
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
  ChevronRight,
  LogIn,
  Search,
  X,
} from "lucide-react"
import Link from "next/link"
import { useParams, usePathname, useSearchParams } from "next/navigation"
import { useEffect, useMemo, useState, startTransition } from "react"
import { CREATE_NAV } from "./create-nav"
import { isNavVisible } from "./nav-flags"
import { NavMore } from "./nav-more"
import {
  FolderNavIcon,
  PenIcon,
} from "./nav-icons"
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
const SIDEBAR_ROW = `group/row text-foreground/80 hover:bg-accent hover:text-foreground active:bg-selected active:scale-[0.985] focus-visible:bg-accent focus-visible:ring-ring focus-visible:ring-inset ${NAV_ICON_COLOR} flex h-9 w-full items-center gap-3 rounded-[10px] px-3 text-left text-[0.875rem] leading-5 outline-none focus-visible:ring-[3px] max-md:min-h-11 pointer-coarse:min-h-11 max-md:rounded-xl max-md:text-[0.9375rem] max-md:leading-5 ${NAV_TRANSITION}`
const SIDEBAR_ROW_ACTIVE = `bg-selected hover:bg-selected focus-visible:bg-selected text-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.06)] ring-1 ring-foreground/12 ring-inset ${NAV_ICON_ACTIVE}`
const SIDEBAR_LABEL =
  "text-text-subtle px-3 pt-4 pb-1 text-[0.75rem] leading-4 font-medium tracking-[-0.005em] max-md:pt-3.5 max-md:text-[0.75rem]"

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
  isMobile,
  onNavigate,
}: {
  pathname: string
  signedIn: boolean
  isMobile: boolean
  onNavigate: () => void
}) {
  const inProjects = pathname === "/projects" || pathname.startsWith("/p/")
  return (
    <div className="flex flex-col gap-0.5">
      <NavLink
        href="/"
        icon={<PenIcon {...ICON} />}
        label="New chat"
        className="bg-sidebar-accent text-sidebar-accent-foreground hover:bg-selected mb-1.5 font-medium [&>svg]:text-foreground"
        active={false}
        onNavigate={() => {
          triggerNewChat({ signedIn })
          onNavigate()
        }}
      />
      {isNavVisible("projects", signedIn) && (
        <NavLink
          href="/projects"
          icon={<FolderNavIcon {...ICON} />}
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
      <NavMore
        pathname={pathname}
        isMobile={isMobile}
        className={SIDEBAR_ROW}
        activeClassName={SIDEBAR_ROW_ACTIVE}
        onNavigate={onNavigate}
      />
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
              className={cn(SIDEBAR_ROW, active && SIDEBAR_ROW_ACTIVE)}
            >
              <FolderNavIcon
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
            className={cn(SIDEBAR_ROW, "text-muted-foreground hover:text-foreground pl-[42px] text-[0.8125rem]")}
          >
            All projects
          </Link>
        )}
      </div>
    </section>
  )
}

function ChatHistory({ currentChatId, onNavigate, onSignIn }: {
  currentChatId: string
  onNavigate: () => void
  onSignIn: () => void
}) {
  const { chats, pinnedChats } = useChats()
  const { projects } = useProjects()
  const signedIn = useOrlonAccount().account.state === "signedIn"
  const groups = useMemo(() => groupChatsByDate(chats, "") ?? [], [chats])
  if (pinnedChats.length === 0 && groups.length === 0) {
    if (projects.length) return <ProjectsSection />
    return (
      <section aria-label="Chats">
        <h3 className={SIDEBAR_LABEL}>Chats</h3>
        {signedIn ? (
          <p className="text-muted-foreground px-3 py-2 text-sm leading-5">
            No conversations yet
          </p>
        ) : (
          <button
            type="button"
            onClick={onSignIn}
            className={SIDEBAR_ROW}
          >
            <LogIn className="text-muted-icon size-[18px] shrink-0" strokeWidth={1.8} />
            <span className="flex-1 truncate">Sign in to sync chats</span>
            <ChevronRight
              className="text-muted-icon hidden size-3.5 shrink-0 max-md:block"
              strokeWidth={1.8}
            />
          </button>
        )}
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
                onNavigate={onNavigate}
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


/** Settings tabs other apps may open by link. */
const LINKABLE_SETTINGS: ReadonlySet<SettingsTab> = new Set(["account", "usage", "data", "memory", "personalization"])

export function AppSidebar() {
  const { open, isMobile, setOpenMobile, setSidebarOpen } =
    useSidebarToggle()
  // Swipe right anywhere on a phone and the drawer follows the finger.
  // The real drawer builds as a transition, so the gesture's stand-in keeps
  // moving at full frame rate while React works.
  useFollowSwipeOpen({
    enabled: isMobile,
    onOpen: () => startTransition(() => setOpenMobile(true)),
    onClose: () => setOpenMobile(false),
  })
  // Seeded on the server, so account-only entries never flash on load and
  // update the moment someone signs in or out.
  const { account } = useOrlonAccount()
  const signedIn = account.state === "signedIn"
  const { chatId: sessionChatId } = useChatSession()
  const params = useParams<{ chatId?: string }>()
  const currentChatId = sessionChatId || params?.chatId || ""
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
  const [searchOpen, setSearchOpen] = useState(false)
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

  // Orlon Code's Account page links here (/?settings=account) for the account tools it doesn't duplicate:
  // profile, email, two-factor sign-in, data and deletion. Consumed once, like ?signin.
  useEffect(() => {
    const requested = searchParams?.get("settings")
    if (!requested || !LINKABLE_SETTINGS.has(requested as SettingsTab)) return
    setSettingsTab(requested as SettingsTab)
    setSettingsOpen(true)
    const url = new URL(window.location.href)
    url.searchParams.delete("settings")
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash)
  }, [searchParams])

  useEffect(() => {
    const onOpenSettings = (event: Event) => {
      const detail = (event as CustomEvent<{ tab?: string }>).detail
      if (detail?.tab === "mascot") {
        setSettingsTab("appearance")
      } else if (detail?.tab && detail.tab !== "subscription" && detail.tab !== "apps") {
        setSettingsTab(detail.tab as SettingsTab)
      } else {
        setSettingsTab(undefined)
      }
      setSettingsOpen(true)
    }
    window.addEventListener("orlon:open-settings", onOpenSettings)
    return () => window.removeEventListener("orlon:open-settings", onOpenSettings)
  }, [])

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

  // Rendered outside the sidebar like the surfaces below, so ⌘K works with the
  // sidebar closed and the phone drawer can leave before the search opens.
  const openSearch = () => openFromSidebar(() => setSearchOpen(true))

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
      <SidebarRail
        open={open}
        pathname={pathname}
        onOpen={() => setSidebarOpen(true)}
        onSearch={openSearch}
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
        <SidebarHeader className="gap-0 px-2 pt-2 pb-2 max-md:px-3 max-md:pt-2.5 max-md:pb-1">
          {isMobile ? (
            <div className="flex h-11 items-center justify-between">
              <Link
                href="/"
                onClick={() => closeMobile()}
                aria-label={`${APP_NAME} home`}
                className="text-foreground hover:bg-accent focus-visible:ring-ring flex h-10 items-center gap-2.5 rounded-xl px-2.5 outline-none focus-visible:ring-[3px]"
              >
                <OrlonIcon className="size-[18px] shrink-0" />
              </Link>
              <div className="flex items-center">
              <button
                type="button"
                onClick={openSearch}
                className="text-muted-icon hover:text-foreground hover:bg-accent focus-visible:ring-ring grid size-11 place-items-center rounded-full transition-colors outline-none focus-visible:ring-[3px]"
                aria-label="Search chats"
              >
                <Search className="size-[18px]" strokeWidth={1.8} />
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="text-muted-icon hover:text-foreground hover:bg-accent focus-visible:ring-ring grid size-11 place-items-center rounded-full transition-colors outline-none focus-visible:ring-[3px]"
                aria-label="Close sidebar"
              >
                <X className="size-[18px]" strokeWidth={1.8} />
              </button>
              </div>
            </div>
          ) : (
            <div className="flex h-10 items-center justify-between">
              <Link
                href="/"
                onClick={() => closeMobile()}
                aria-label={`${APP_NAME} home`}
                className="text-foreground hover:bg-accent focus-visible:bg-accent focus-visible:ring-ring ease-standard inline-flex h-9 w-[42px] items-center justify-center rounded-[10px] transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
              >
                <OrlonIcon className="size-[18px] shrink-0" />
              </Link>

              <div className="flex items-center gap-0.5">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={openSearch}
                      className={HEADER_ICON_BUTTON}
                      aria-label="Search chats"
                    >
                      <Search className="size-[18px]" strokeWidth={1.8} />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>
                    Search chats {shortcutLabel(["mod", "K"])}
                  </TooltipContent>
                </Tooltip>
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
              isMobile={isMobile}
              onNavigate={closeMobile}
            />
          </nav>
        )}

        <SidebarContent className="relative min-h-0 gap-0 overflow-hidden">
          <ScrollArea className="orlon-edge-fade-y h-full [&_[data-slot=scroll-area-viewport]>div]:!block">
            <div className="px-2 pb-3 max-md:px-3">
              {isMobile && (
                <nav aria-label="Main" className="pt-1 pb-2.5">
                  <PrimaryNav
                    pathname={pathname}
                    signedIn={signedIn}
                    isMobile={isMobile}
                    onNavigate={closeMobile}
                  />
                </nav>
              )}
              {/* Inset to the rows' text so it separates without boxing. */}
              <div
                aria-hidden="true"
                className="bg-border/45 mx-3 h-px"
              />
              <ChatHistory
                currentChatId={currentChatId}
                onNavigate={closeMobile}
                onSignIn={() => surfaces.openAuth("login")}
              />
            </div>
          </ScrollArea>
        </SidebarContent>

        <SidebarFooter className="gap-1.5 px-2 pt-2 pb-2.5 max-md:px-3 max-md:pb-3">
          {showFooterAction && (
            <Link
              href="/upgrade"
              onClick={() => closeMobile()}
              className="border-border/60 bg-muted/30 hover:bg-accent text-foreground/90 hover:text-foreground focus-visible:ring-ring ease-standard mb-1 flex h-9 items-center gap-3 rounded-[10px] border px-3 text-[0.875rem] font-medium transition-[background-color,border-color,color] duration-(--duration-hover) outline-none focus-visible:ring-[3px] pointer-coarse:h-11"
            >
              <ArrowCircleUpIcon
                className="text-muted-icon size-[18px] shrink-0"
                weight="regular"
                aria-hidden="true"
              />
              <span className="truncate">{footerActionLabel}</span>
            </Link>
          )}
          <SidebarAccount surfaces={surfaces} />
        </SidebarFooter>
      </Sidebar>
      <HistoryTrigger
        hasSidebar
        shortcutOnly
        hasPopover={false}
        open={searchOpen}
        onOpenChange={setSearchOpen}
      />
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
