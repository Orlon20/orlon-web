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
import { useChatSession } from "@/lib/chat-store/session/provider"
import { APP_NAME } from "@/lib/config"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { useProjects } from "@/lib/projects/provider"
import { shortcutLabel } from "@/lib/shortcuts"
import { cn } from "@/lib/utils"
import { Bookmark, ChevronDown, FolderOpen, Search, X } from "lucide-react"
import Link from "next/link"
import { useParams, usePathname } from "next/navigation"
import { useEffect, useId, useMemo, useState } from "react"
import { CREATE_NAV } from "./create-nav"
import { isNavVisible } from "./nav-flags"
import { CompassIcon, ShapesIcon, SquarePenIcon } from "./nav-icons"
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
// centre 29px from the edge and every label at 50px (12px icon gap).
// Hover / selected surfaces are the model selector's.
const SIDEBAR_ROW = `text-foreground hover:bg-accent/50 active:bg-accent/80 focus-visible:bg-accent/50 ${NAV_ICON_COLOR} flex h-[42px] w-full items-center gap-3 rounded-lg px-3 text-left text-[15px] outline-none max-md:h-12 max-md:gap-3.5 max-md:rounded-xl max-md:text-base max-md:[&>svg]:size-5 ${NAV_TRANSITION}`
const SIDEBAR_ROW_ACTIVE = `bg-selected hover:bg-selected focus-visible:bg-selected ${NAV_ICON_ACTIVE}`
// The primary action is outlined so it reads as an action, while the filled
// surface is reserved for the page you are currently on. The 1px padding
// correction keeps its glyph on the same column as every other nav row.
const SIDEBAR_ROW_PRIMARY = "border border-input bg-transparent pl-[11px]"
const SIDEBAR_LABEL =
  "text-muted-foreground px-3 pt-3 pb-1 text-xs leading-4 font-medium max-md:pt-4 max-md:pb-1.5 max-md:text-[13px]"

const ICON = NAV_ICON

// Phones: controls use the composer's surface (card, input border, soft
// shadow) on the chat page's background, so the sidebar matches the app.
const MOBILE_LAYER = "bg-card border border-input shadow-xs"

// Sidebar and rail icon buttons share the nav rows' shape and surfaces.
const HEADER_ICON_BUTTON = `text-foreground/80 hover:text-foreground hover:bg-accent/50 active:bg-accent/80 focus-visible:bg-accent/50 focus-visible:text-foreground inline-flex size-10 items-center justify-center rounded-lg bg-transparent p-0 outline-none ${NAV_TRANSITION}`

function NavLink({
  href,
  icon,
  label,
  active,
  primary = false,
  onNavigate,
  className,
}: {
  href: string
  icon: React.ReactNode
  label: string
  active: boolean
  primary?: boolean
  onNavigate: () => void
  className?: string
}) {
  return (
    <Link
      href={href}
      className={cn(
        SIDEBAR_ROW,
        primary && SIDEBAR_ROW_PRIMARY,
        active && SIDEBAR_ROW_ACTIVE,
        className
      )}
      aria-current={active ? "page" : undefined}
      onClick={onNavigate}
    >
      {icon}
      <span className="truncate">{label}</span>
    </Link>
  )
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
  const panelId = useId()

  return (
    <div>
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
        <div className="min-h-0 overflow-hidden">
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
 * Phones: the destinations as one row of tiles under New chat, so the chat
 * list starts high on the screen. Create opens its tools under the row.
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
  // Starts closed everywhere; on a Create page the tile is highlighted instead.
  const [createOpen, setCreateOpen] = useState(false)
  const panelId = useId()
  const tile =
    "ease-standard flex min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl px-1 py-2.5 text-[12.5px] leading-4 outline-none transition-[background-color,scale] duration-(--duration-hover) active:scale-[0.97] focus-visible:ring-[3px] focus-visible:ring-ring motion-reduce:transition-none [&>svg]:size-5"
  const rest =
    "bg-card text-foreground/90 border border-border/60 [&>svg]:text-foreground/85 hover:bg-accent/50 active:bg-accent/80"
  const on =
    "bg-selected hover:bg-selected text-foreground border border-border/60 [&>svg]:text-foreground active:bg-accent/80"
  const links = [
    {
      href: "/discover",
      label: "Discover",
      icon: <CompassIcon {...ICON} />,
      active: pathname === "/discover",
      show: true,
    },
    {
      href: "/saved",
      label: "Saved",
      icon: <Bookmark {...ICON} />,
      active: pathname === "/saved",
      show: isNavVisible("saved", signedIn),
    },
    {
      href: "/projects",
      label: "Projects",
      icon: <FolderOpen {...ICON} />,
      active: pathname === "/projects" || pathname.startsWith("/p/"),
      show: isNavVisible("projects", signedIn),
    },
  ].filter((l) => l.show)
  const inCreate = pathname.startsWith("/create")

  return (
    <div className="flex flex-col gap-2 pt-1">
      <div
        className="grid gap-2"
        style={{
          gridTemplateColumns: `repeat(${links.length + 1}, minmax(0, 1fr))`,
        }}
      >
        {links.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            onClick={onNavigate}
            aria-current={l.active ? "page" : undefined}
            className={cn(tile, l.active ? on : rest)}
          >
            {l.icon}
            <span className="max-w-full truncate">{l.label}</span>
          </Link>
        ))}
        <button
          type="button"
          aria-expanded={createOpen}
          aria-controls={panelId}
          onClick={() => setCreateOpen((o) => !o)}
          className={cn(tile, createOpen || inCreate ? on : rest)}
        >
          <ShapesIcon {...ICON} />
          <span className="flex items-center gap-0.5">
            Create
            <ChevronDown
              className={cn(
                "text-muted-icon ease-standard size-3 transition-transform duration-(--duration-dropdown)",
                createOpen && "rotate-180"
              )}
              strokeWidth={2}
            />
          </span>
        </button>
      </div>
      <div
        id={panelId}
        className={cn(
          "ease-standard grid transition-[grid-template-rows] duration-(--duration-dropdown)",
          createOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        )}
        inert={!createOpen}
      >
        <div className="min-h-0 overflow-hidden">
          <div
            className={cn(
              "ease-standard border-border/60 bg-card flex flex-col gap-0.5 rounded-2xl border p-1 transition-opacity duration-(--duration-dropdown) motion-reduce:transition-none",
              createOpen ? "opacity-100" : "opacity-0"
            )}
          >
            {CREATE_NAV.map(({ href, label, Icon }) => {
              const active = pathname === href
              return (
                <Link
                  key={href}
                  href={href}
                  className={cn(SIDEBAR_ROW, active && SIDEBAR_ROW_ACTIVE)}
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
                "hover:bg-accent/50 focus-visible:bg-accent/50 text-foreground/85 flex items-center gap-2.5 rounded-lg py-2 pr-3 pl-3 text-sm leading-5 outline-none max-md:rounded-xl max-md:py-2.5 max-md:text-[15px] max-md:leading-6",
                NAV_TRANSITION,
                active && "bg-selected hover:bg-selected text-foreground"
              )}
            >
              <FolderOpen
                className="text-muted-foreground size-4 shrink-0"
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
              "text-muted-foreground hover:text-foreground hover:bg-accent/50 rounded-lg py-1.5 pl-3 text-[13px] outline-none max-md:rounded-xl",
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
}: {
  currentChatId: string
  query?: string
}) {
  const { chats, pinnedChats, isLoading } = useChats()
  const { projects } = useProjects()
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
      <section aria-label="Search results" aria-live="polite">
        <h3 className={SIDEBAR_LABEL}>
          {matches.length
            ? `${matches.length} ${matches.length === 1 ? "chat" : "chats"}`
            : "No matching chats"}
        </h3>
        <div className="flex flex-col gap-0.5">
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
        <p className="text-muted-foreground/75 px-3 py-1 text-[13px] leading-5">
          No chats yet
        </p>
      </section>
    )
  }

  const sections = [
    ...(pinnedChats.length > 0 ? [{ name: "Pinned", chats: pinnedChats }] : []),
    ...groups,
  ]

  return (
    <div className="flex flex-col gap-2">
      <ProjectsSection />
      {sections.map((section) => (
        <section key={section.name} aria-label={section.name}>
          <h3 className={SIDEBAR_LABEL}>{section.name}</h3>
          <div className="flex flex-col gap-0.5">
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
  const signedIn = useOrlonAccount().account.state === "signedIn"
  const params = useParams<{ chatId?: string }>()
  const currentChatId = params?.chatId || ""
  const pathname = usePathname() || "/"

  // Phones search the list in place. A search belongs to the page it was
  // typed on, so navigating (or closing the drawer) clears it.
  const [search, setSearch] = useState({ text: "", path: pathname })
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
          className="fixed inset-y-0 left-0 z-40 w-5 touch-pan-y"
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
        // Inset edge gives the panel a hairline in every theme without touching
        // its layout box.
        className="shadow-[inset_-1px_0_0_var(--sidebar-border)] select-none md:overflow-hidden md:rounded-r-2xl"
      >
        <SidebarHeader className="gap-0 p-2 pb-1">
          {isMobile ? (
            // Phones: a search field and a close button, like a native drawer.
            <div className="flex h-14 items-center gap-1.5">
              <label
                className={cn(
                  MOBILE_LAYER,
                  "focus-within:border-ring/60 ease-standard relative flex h-11 min-w-0 flex-1 items-center rounded-full transition-colors duration-(--duration-hover)"
                )}
              >
                <Search
                  className="text-muted-icon pointer-events-none absolute left-3 size-5"
                  strokeWidth={1.8}
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value.slice(0, 100))}
                  onKeyDown={(e) => {
                    if (e.key === "Escape" && query) {
                      e.stopPropagation()
                      setQuery("")
                    }
                  }}
                  placeholder="Search chats"
                  aria-label="Search chats"
                  enterKeyHint="search"
                  autoComplete="off"
                  className="placeholder:text-muted-foreground h-full w-full min-w-0 bg-transparent pr-10 pl-[46px] text-base outline-none [&::-webkit-search-cancel-button]:hidden"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label="Clear search"
                    className="text-muted-icon hover:text-foreground absolute right-2 grid size-7 place-items-center rounded-full transition-colors"
                  >
                    <X className="size-3.5" strokeWidth={2} />
                  </button>
                )}
              </label>
              <button
                type="button"
                onClick={handleClose}
                // A quiet glyph: the 44px target stays, the surface does not.
                className="text-muted-icon hover:text-foreground hover:bg-accent/50 active:bg-accent/80 focus-visible:bg-accent/50 focus-visible:ring-ring ease-standard grid size-11 shrink-0 place-items-center rounded-xl transition-[background-color,color,scale] duration-(--duration-hover) outline-none focus-visible:ring-[3px] active:scale-95"
                aria-label="Close sidebar"
              >
                <X className="size-[18px]" strokeWidth={2} />
              </button>
            </div>
          ) : (
            <div className="flex h-11 items-center justify-between">
              <Link
                href="/"
                onClick={closeMobile}
                aria-label={`${APP_NAME} home`}
                // Mark only: a 40px target whose 22px logo is centred on the
                // nav icons' column (29px from the sidebar edge).
                className="text-foreground hover:bg-accent/50 focus-visible:bg-accent/50 ease-standard ml-0.5 grid size-10 place-items-center rounded-lg transition-colors duration-(--duration-hover) outline-none"
              >
                <OrlonIcon className="h-auto w-[22px] shrink-0" />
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
                  icon={
                    <Search
                      className="size-5 max-md:size-[18px]"
                      strokeWidth={1.8}
                    />
                  }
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
          className="flex shrink-0 flex-col gap-0.5 px-2 pb-2"
        >
          <NavLink
            href="/"
            icon={<SquarePenIcon {...ICON} />}
            label="New chat"
            primary
            className={isMobile ? "bg-card border-0 pl-3" : undefined}
            active={false}
            onNavigate={closeMobile}
          />
          {isMobile ? (
            <MobileShortcuts
              pathname={pathname}
              signedIn={signedIn}
              onNavigate={closeMobile}
            />
          ) : (
            <>
              <NavLink
                href="/discover"
                icon={<CompassIcon {...ICON} />}
                label="Discover"
                active={pathname === "/discover"}
                onNavigate={closeMobile}
              />
              {isNavVisible("saved", signedIn) && (
                <NavLink
                  href="/saved"
                  icon={<Bookmark {...ICON} />}
                  label="Saved"
                  active={pathname === "/saved"}
                  onNavigate={closeMobile}
                />
              )}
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
          <ScrollArea className="h-full [&_[data-slot=scroll-area-viewport]>div]:!block">
            <div className="px-2 pb-3">
              {/* Inset to the rows' text so it separates without boxing. */}
              <div
                aria-hidden="true"
                className="bg-border/70 max-md:bg-border/40 mx-3 h-px"
              />
              <ChatHistory
                currentChatId={currentChatId}
                query={searching ? query : ""}
              />
            </div>
          </ScrollArea>
          {/* History slides under the account footer; fade it out at the edge. */}
          <div
            aria-hidden="true"
            className="from-sidebar max-md:from-background pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t to-transparent"
          />
        </SidebarContent>

        <SidebarFooter className="gap-0 px-2 pt-1 pb-3">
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
