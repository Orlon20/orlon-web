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
import { ArrowCircleUpIcon, CreditCardIcon } from "@phosphor-icons/react"
import {
  ChevronDown,
  FolderOpen,
  Search,
  SquareTerminal,
  X,
} from "lucide-react"
import Link from "next/link"
import { useParams, usePathname, useSearchParams } from "next/navigation"
import { useCallback, useEffect, useId, useMemo, useRef, useState, type RefObject } from "react"
import { CREATE_NAV } from "./create-nav"
import { isNavVisible } from "./nav-flags"
import { ShapesIcon, SquarePenIcon } from "./nav-icons"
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
// small radius, no outline. Rows are 40px on desktop (the same vertical
// rhythm as the collapsed rail) and stay 44px on touch.
const SIDEBAR_ROW = `text-foreground/65 hover:bg-accent hover:text-foreground active:bg-selected focus-visible:bg-accent focus-visible:ring-ring focus-visible:ring-inset ${NAV_ICON_COLOR} flex h-10 w-full items-center gap-3 rounded-[10px] px-3 text-left text-[0.9375rem] leading-5 outline-none focus-visible:ring-[3px] max-md:h-11 max-md:rounded-xl max-md:text-[1rem] max-md:leading-6 ${NAV_TRANSITION}`
const SIDEBAR_ROW_ACTIVE = `bg-selected hover:bg-selected focus-visible:bg-selected text-foreground ${NAV_ICON_ACTIVE}`
const SIDEBAR_LABEL =
  "text-muted-foreground px-3 pt-3 pb-1.5 text-[0.75rem] leading-4 font-medium tracking-[-0.005em] max-md:pt-3 max-md:text-[0.8125rem]"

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

function useAutoCollapse(
  open: boolean,
  onCollapse: () => void,
  delayMs = 10_000
) {
  const [activityTick, setActivityTick] = useState(0)
  const reset = useCallback(() => setActivityTick((t) => t + 1), [])

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(onCollapse, delayMs)
    return () => window.clearTimeout(timer)
  }, [open, onCollapse, delayMs, activityTick])

  return reset
}

function CreateSection({
  pathname,
  onNavigate,
}: {
  pathname: string
  onNavigate: () => void
}) {
  const isInCreate = pathname.startsWith("/create")
  // Each page mounts its own sidebar, so a Create page starts expanded.
  const [isOpen, setIsOpen] = useState(isInCreate)
  const closeCreate = useCallback(() => setIsOpen(false), [])
  const resetCreateTimer = useAutoCollapse(isOpen, closeCreate)
  const panelId = useId()

  return (
    <div onClick={resetCreateTimer}>
      <Link
        href="/home#orlon-code"
        onClick={onNavigate}
        className={SIDEBAR_ROW}
      >
        <SquareTerminal {...ICON} />
        <span className="truncate">Orlon Code</span>
      </Link>
      <button
        type="button"
        className={SIDEBAR_ROW}
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen((open) => !open)}
      >
        <ShapesIcon {...ICON} />
        <span className="flex-1 truncate">Create</span>
        {/* Wrapped so the chevron keeps its quieter tone and turns in step
            with the panel below. */}
        <span className="text-muted-icon flex shrink-0" aria-hidden="true">
          <ChevronDown
            className={cn(
              "ease-standard size-4 transition-transform duration-(--duration-dropdown) motion-reduce:transition-none",
              isOpen && "rotate-180"
            )}
            strokeWidth={1.8}
          />
        </span>
      </button>
      <div
        id={panelId}
        className={cn(
          "ease-standard grid transition-[grid-template-rows] duration-(--duration-dropdown)",
          isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        )}
        inert={!isOpen}
      >
        <div className="min-h-0 overflow-hidden" onClick={resetCreateTimer}>
          <div
            className={cn(
              "ease-standard flex flex-col gap-0.5 pt-0.5 transition-opacity duration-(--duration-dropdown)",
              isOpen ? "opacity-100" : "opacity-0"
            )}
          >
            {CREATE_NAV.map(({ href, label, Icon }) => {
              const active = pathname === href
              return (
                <Link
                  key={href}
                  href={href}
                  // Children sit one step in so the group reads as nested
                  // under Create without a container.
                  className={cn(
                    SIDEBAR_ROW,
                    "pl-7",
                    active && SIDEBAR_ROW_ACTIVE
                  )}
                  aria-current={active ? "page" : undefined}
                  onClick={onNavigate}
                >
                  <Icon {...ICON} />
                  <span className="truncate">{label}</span>
                </Link>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

/**
 * Phones: the upper navigation, under the drawer's search field.
 *
 * One full-width New chat row, then Discover and Create side by side, then
 * Saved and Projects when they apply. Create opens its tools inline, so
 * the chat list moves down naturally instead of a menu covering it.
 */
function MobileShortcuts({
  pathname,
  signedIn,
  onNavigate,
}: {
  pathname: string
  signedIn: boolean
  onNavigate: () => void
}) {
  // Starts closed everywhere; on a Create page the button is highlighted instead.
  const [createOpen, setCreateOpen] = useState(() => pathname.startsWith("/create/"))
  const closeCreate = useCallback(() => setCreateOpen(false), [])
  const resetCreateTimer = useAutoCollapse(createOpen, closeCreate)
  const panelId = useId()
  const inCreate = pathname.startsWith("/create")

  const row =
    "ease-standard text-foreground/65 hover:bg-accent/70 hover:text-foreground active:bg-selected focus-visible:bg-accent focus-visible:ring-ring flex h-10.5 w-full items-center gap-3 rounded-xl px-3 text-[0.9375rem] leading-5 font-medium outline-none transition-colors duration-(--duration-hover) focus-visible:ring-[3px] focus-visible:ring-inset motion-reduce:transition-none [&>svg]:size-[18px] [&>svg]:shrink-0 [&>svg]:text-muted-icon"
  const on =
    "bg-selected hover:bg-selected text-foreground [&>svg]:text-foreground"

  return (
    <div className="flex flex-col gap-0.5">
      <Link
        href="/"
        onClick={() => {
          triggerNewChat({ signedIn })
          onNavigate()
        }}
        className={cn(
          row,
          "bg-card text-foreground hover:bg-accent border-border/70 mb-1.5 border shadow-2xs active:scale-[0.985] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] [&>svg]:text-foreground"
        )}
      >
        <SquarePenIcon {...ICON} />
        <span>New chat</span>
      </Link>
      {isNavVisible("projects", signedIn) && (
        <Link
          href="/projects"
          onClick={onNavigate}
          aria-current={
            pathname === "/projects" || pathname.startsWith("/p/")
              ? "page"
              : undefined
          }
          className={cn(
            row,
            (pathname === "/projects" || pathname.startsWith("/p/")) && on
          )}
        >
          <FolderOpen {...ICON} />
          <span className="truncate">Projects</span>
        </Link>
      )}
      <Link
        href="/home#orlon-code"
        onClick={onNavigate}
        className={row}
      >
        <SquareTerminal {...ICON} />
        <span className="truncate">Orlon Code</span>
      </Link>
      <button
        type="button"
        aria-expanded={createOpen}
        aria-controls={panelId}
        onClick={() => {
          resetCreateTimer()
          setCreateOpen((o) => !o)
        }}
        className={cn(
          row,
          "justify-between",
          (inCreate || createOpen) && "text-foreground [&>svg]:text-foreground"
        )}
      >
        <span className="flex min-w-0 items-center gap-3 [&>svg]:size-[18px] [&>svg]:shrink-0 [&>svg]:text-muted-icon">
          <ShapesIcon {...ICON} />
          <span className="truncate">Create</span>
        </span>
        <ChevronDown
          className={cn(
            "text-muted-icon ease-standard size-4 shrink-0 transition-transform duration-(--duration-dropdown)",
            createOpen && "rotate-180"
          )}
          strokeWidth={1.8}
        />
      </button>

      {/* Inline, not a menu: the rows push the chat list down as they open. */}
      <div
        id={panelId}
        className={cn(
          "ease-standard grid transition-[grid-template-rows] duration-(--duration-dropdown)",
          createOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        )}
        inert={!createOpen}
      >
        <div className="min-h-0 overflow-hidden" onClick={resetCreateTimer}>
          <div
            className={cn(
              "ease-standard flex flex-col gap-0.5 pt-1 pl-3 transition-opacity duration-(--duration-dropdown)",
              createOpen ? "opacity-100" : "opacity-0"
            )}
          >
            {CREATE_NAV.map(({ href, label, Icon }) => {
              const active = pathname === href
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "ease-standard text-foreground/65 hover:bg-accent/70 hover:text-foreground active:bg-selected focus-visible:bg-accent focus-visible:ring-ring flex h-10 items-center gap-3 rounded-xl px-3 text-[0.9375rem] leading-5 outline-none transition-colors duration-(--duration-hover) focus-visible:ring-[3px] focus-visible:ring-inset motion-reduce:transition-none [&>svg]:size-[17px] [&>svg]:shrink-0 [&>svg]:text-muted-icon",
                    active && "bg-selected text-foreground [&>svg]:text-foreground"
                  )}
                >
                  <Icon {...ICON} />
                  <span className="truncate">{label}</span>
                </Link>
              )
            })}
          </div>
        </div>
      </div>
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

function ChatHistory({
  currentChatId,
  query = "",
  searchInput,
  searchResults,
  onSignIn,
}: {
  currentChatId: string
  query?: string
  searchInput: RefObject<HTMLInputElement | null>
  searchResults: RefObject<HTMLElement | null>
  onSignIn?: () => void
}) {
  const { chats, pinnedChats, isLoading } = useChats()
  const { projects } = useProjects()
  const signedIn = useOrlonAccount().account.state === "signedIn"
  const groups = useMemo(() => groupChatsByDate(chats, "") ?? [], [chats])
  const needle = query.trim().toLowerCase()
  const matches = useMemo(
    () =>
      needle
        ? chats.filter((c) =>
            (c.title || "Untitled").toLowerCase().includes(needle)
          )
        : [],
    [chats, needle]
  )

  if (isLoading) return null

  // Searching: one flat list of matching titles, filtered as you type.
  if (needle) {
    return (
      <section
        ref={searchResults}
        aria-label="Search results"
        onKeyDown={(event) => {
          if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return
          const links = Array.from(event.currentTarget.querySelectorAll<HTMLAnchorElement>('a[href^="/c/"]'))
          const index = links.findIndex((link) => link === event.target)
          if (index < 0) return
          const next = event.key === "ArrowUp" ? index - 1 : index + 1
          event.preventDefault()
          if (next < 0) searchInput.current?.focus({ preventScroll: true })
          else links[next]?.focus()
        }}
      >
        <h3 className={SIDEBAR_LABEL} aria-live="polite">
          {matches.length
            ? `${matches.length} ${matches.length === 1 ? "chat" : "chats"}`
            : "No matching chats"}
        </h3>
        <div className="flex flex-col gap-1">
          {matches.map((chat) => (
            <SidebarItem
              key={chat.id}
              chat={chat}
              currentChatId={currentChatId}
            />
          ))}
        </div>
      </section>
    )
  }

  if (pinnedChats.length === 0 && groups.length === 0) {
    if (projects.length) return <ProjectsSection />
    return (
      <section aria-label="Chats">
        <h3 className={SIDEBAR_LABEL}>Chats</h3>
        {/* Desktop keeps the compact, left-aligned note. Phones get the
            quiet centered empty state from the native drawer language. */}
        <div className="hidden px-3 pt-1 pb-2 md:block">
          {!signedIn && onSignIn ? (
            <button
              type="button"
              onClick={onSignIn}
              className="group/sync focus-visible:ring-ring -mx-2 w-[calc(100%+1rem)] rounded-[10px] px-2 py-1.5 text-left transition-colors duration-(--duration-hover) hover:bg-accent/60 outline-none focus-visible:ring-[3px]"
            >
              <p className="text-foreground/90 group-hover/sync:text-foreground text-[0.875rem] leading-5 font-medium transition-colors">
                Sign in to sync chats
              </p>
              <p className="text-muted-foreground mt-0.5 text-[0.8125rem] leading-5">
                Keep your conversations across devices.
              </p>
            </button>
          ) : (
            <div>
              <p className="text-muted-foreground text-[0.875rem] leading-5">
                {signedIn ? "No chats yet" : "Sign in to sync chats"}
              </p>
              <p className="text-muted-foreground mt-0.5 text-[0.8125rem] leading-5">
                {signedIn
                  ? "Your chats will appear here."
                  : "Keep your conversations across devices."}
              </p>
            </div>
          )}
        </div>
        <div className="px-0 pt-1 pb-3 md:hidden">
          {!signedIn && onSignIn ? (
            <button
              type="button"
              onClick={onSignIn}
              className="focus-visible:ring-ring -mx-2 w-[calc(100%+1rem)] rounded-[10px] px-2 py-1.5 text-left transition-colors hover:bg-accent/60 outline-none focus-visible:ring-[3px]"
            >
              <p className="text-foreground/90 text-[0.875rem] leading-5 font-medium">
                Sign in to sync chats
              </p>
              <p className="text-muted-foreground mt-0.5 text-[0.8125rem] leading-5">
                Keep your conversations across devices.
              </p>
            </button>
          ) : (
            <div>
              <p className="text-foreground text-[0.875rem] font-medium">
                {signedIn ? "No chats yet" : "Sign in to sync chats"}
              </p>
              <p className="text-muted-foreground mt-0.5 text-[0.8125rem] leading-5">
                {signedIn
                  ? "Your chats will appear here."
                  : "Keep your conversations across devices."}
              </p>
            </div>
          )}
        </div>
      </section>
    )
  }

  const sections = [
    ...(pinnedChats.length > 0 ? [{ name: "Pinned", chats: pinnedChats }] : []),
    ...groups,
  ]

  return (
    <div className="flex flex-col gap-3">
      <ProjectsSection />
      {sections.map((section) => (
        <section key={section.name} aria-label={section.name}>
          <h3 className={SIDEBAR_LABEL}>{section.name}</h3>
          <div className="flex flex-col gap-1">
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
    : isPro
      ? "Manage subscription"
      : plan === "plus"
        ? "Upgrade to Pro"
        : "Upgrade plan"
  const showFooterAction = isPro || pathname !== "/upgrade"

  // Phones search the list in place. A search belongs to the page it was
  // typed on, so navigating (or closing the drawer) clears it.
  const [search, setSearch] = useState({ text: "", path: pathname })
  const searchInput = useRef<HTMLInputElement>(null)
  const searchResults = useRef<HTMLElement>(null)
  const query = search.path === pathname ? search.text : ""
  const setQuery = (text: string) => setSearch({ text, path: pathname })

  // The mobile drawer always closes after navigating.
  useEffect(() => {
    setOpenMobile(false)
  }, [pathname, setOpenMobile])


  const closeMobile = () => {
    if (isMobile) {
      setOpenMobile(false)
      setQuery("")
    }
  }

  const handleClose = () => {
    if (isMobile) {
      setOpenMobile(false)
      setQuery("")
    } else setSidebarOpen(false)
  }
  const searching = isMobile && query.trim().length > 0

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
        // A flat panel: the surface and the rail do the separating, so no
        // outer border, rounding or shadow is needed. Phones get the same
        // surface as desktop (the mobile sheet's own defaults are overridden).
        className="bg-sidebar select-none md:border-none"
      >
        <SidebarHeader className="gap-0 p-2 pb-0.5 max-md:px-3 max-md:pt-2.5 max-md:pb-1.5">
          {isMobile ? (
            <div className="flex flex-col gap-2">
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
              <label className="border-border/55 bg-background/50 focus-within:bg-background focus-within:border-border focus-within:ring-ring/30 ease-standard relative flex h-9.5 w-full shrink-0 items-center rounded-xl border transition-colors duration-(--duration-hover) focus-within:ring-1">
                <Search
                  className="text-muted-icon pointer-events-none absolute left-3 size-4"
                  strokeWidth={1.8}
                />
                <input
                  type="search"
                  ref={searchInput}
                  value={query}
                  onChange={(e) => setQuery(e.target.value.slice(0, 100))}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowDown" && query.trim()) {
                      const match = searchResults.current?.querySelector<HTMLAnchorElement>('a[href^="/c/"]')
                      if (match) {
                        e.preventDefault()
                        match.focus()
                      }
                    }
                    if (e.key === "Escape" && query) {
                      e.stopPropagation()
                      setQuery("")
                    }
                  }}
                  placeholder="Search chats"
                  aria-label="Search chats"
                  enterKeyHint="search"
                  autoComplete="off"
                  className="placeholder:text-muted-foreground h-full w-full min-w-0 bg-transparent pr-9 pl-9 text-sm outline-none [&::-webkit-search-cancel-button]:hidden"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label="Clear search"
                    className="text-muted-icon hover:text-foreground hover:bg-accent active:bg-selected focus-visible:ring-ring absolute right-2 grid size-7 place-items-center rounded-full transition-colors outline-none focus-visible:ring-[3px]"
                  >
                    <X className="size-3.5" strokeWidth={2} />
                  </button>
                )}
              </label>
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
                <HistoryTrigger
                  hasSidebar={false}
                  hasPopover={false}
                  ariaLabel="Search chats"
                  // The rail owns ⌘K while this sidebar is closed.
                  shortcut={open}
                  tooltip="Search chats"
                  classNameTrigger={HEADER_ICON_BUTTON}
                  icon={<Search className="size-[18px]" strokeWidth={1.8} />}
                />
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

        <nav
          aria-label="Main"
          // Steps aside while searching so results sit right under the field.
          hidden={searching}
          className="flex shrink-0 flex-col gap-px px-2 pb-1.5 max-md:px-3 max-md:pt-1.5 max-md:pb-2"
        >
          {isMobile ? (
            <MobileShortcuts
              pathname={pathname}
              signedIn={signedIn}
              onNavigate={closeMobile}
            />
          ) : (
            <>
              <NavLink
                href="/"
                icon={<SquarePenIcon {...ICON} />}
                label="New chat"
                className="bg-card text-foreground hover:bg-accent border-border/70 mb-1 rounded-[10px] border font-medium shadow-2xs active:scale-[0.985] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] [&>svg]:text-foreground"
                active={false}
                onNavigate={() => {
                  triggerNewChat({ signedIn })
                  closeMobile()
                }}
              />
              {isNavVisible("projects", signedIn) && (
                <NavLink
                  href="/projects"
                  icon={<FolderOpen {...ICON} />}
                  label="Projects"
                  active={
                    pathname === "/projects" || pathname.startsWith("/p/")
                  }
                  onNavigate={closeMobile}
                />
              )}
              <CreateSection pathname={pathname} onNavigate={closeMobile} />
            </>
          )}
        </nav>

        <SidebarContent className="relative min-h-0 gap-0 overflow-hidden">
          <ScrollArea className={cn("h-full [&_[data-slot=scroll-area-viewport]>div]:!block", !isMobile && "orlon-edge-fade-y")}>
            <div className="px-2 pb-3 max-md:px-3">
              {/* Inset to the rows' text so it separates without boxing. */}
              <div aria-hidden="true" className="bg-border/45 mx-3 h-px max-md:mx-0" />
              <ChatHistory
                currentChatId={currentChatId}
                query={searching ? query : ""}
                searchInput={searchInput}
                searchResults={searchResults}
                onSignIn={() => surfaces.openAuth("login")}
              />
            </div>
          </ScrollArea>
        </SidebarContent>

        <SidebarFooter className="gap-0 px-2 pt-1 pb-2.5 max-md:px-3">
          {showFooterAction &&
            (isPro ? (
              <button
                type="button"
                onClick={() => surfaces.openSettings("subscription")}
                className="text-foreground/85 hover:bg-accent hover:text-foreground focus-visible:ring-ring ease-standard mb-1 flex h-10 w-full items-center gap-3 rounded-[10px] px-3 text-left text-[0.9375rem] font-normal transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] max-md:h-11 max-md:text-[1rem]"
              >
                <CreditCardIcon
                  className="text-muted-icon size-[18px] shrink-0"
                  weight="regular"
                  aria-hidden="true"
                />
                <span className="truncate">{footerActionLabel}</span>
              </button>
            ) : (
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
            ))}
          <div aria-hidden="true" className="bg-border/45 mx-3 mb-1.5 h-px max-md:mx-0" />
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
