"use client"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { EASE_STANDARD } from "@/lib/motion"
import { PLAN_LABELS, useOrlonAccount } from "@/lib/orlon/account-provider"
import { hasActiveKoFiMembership } from "@/lib/orlon/billing"
import { isSupabaseEnabled } from "@/lib/supabase/config"
import { cn } from "@/lib/utils"
import {
  Boxes,
  Brain,
  ChartNoAxesColumn,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  CircleUserRound,
  Database,
  Palette,
  Settings2,
  UserPen,
  X,
  type LucideIcon,
} from "lucide-react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { useRef, useState, type ComponentType } from "react"
import { useEdgeSwipeOpen } from "@/components/ui/use-drawer-swipe"
import { AboutSettings } from "./about-settings"
import { AccountSettings } from "./account/account-settings"
import { DataSettings } from "./account/data-settings"
import { MemorySettings } from "./account/memory-settings"
import { UsageSettings } from "./account/usage-settings"
import { InteractionPreferences } from "./appearance/interaction-preferences"
import { PersonalizationSettings } from "./appearance/personalization-settings"
import { ThemeSelection } from "./appearance/theme-selection"
import { useSettingsAuth } from "./settings-auth-context"
import { useChatLanguage } from "@/lib/user-preference-store/device-values"
import { ModelsSettings } from "./models/models-settings"

export type SettingsTab =
  | "general"
  | "appearance"
  | "memory"
  | "models"
  | "account"
  | "usage"
  | "personalization"
  | "data"
  | "about"

type Section = {
  id: SettingsTab
  label: string
  description: string
  Icon: LucideIcon
  Panel: ComponentType<{
    onNavigate: () => void
    onSelectTab?: (tab: SettingsTab) => void
  }>
  group: "Preferences" | "Account" | "Help"
}

// One definition drives the desktop navigation and the mobile list.
const SECTIONS: Section[] = [
  {
    id: "general",
    label: "General",
    description: "How Orlon behaves while you chat.",
    Icon: Settings2,
    Panel: InteractionPreferences,
    group: "Preferences",
  },
  {
    id: "personalization",
    label: "Personalization",
    description: "Tell Orlon about you and how you like answers.",
    Icon: UserPen,
    Panel: PersonalizationSettings,
    group: "Preferences",
  },
  {
    id: "appearance",
    label: "Appearance",
    description: "Theme, accent, grid backdrop, Oru companion and accessibility.",
    Icon: Palette,
    Panel: ThemeSelection,
    group: "Preferences",
  },
  {
    id: "memory",
    label: "Memory",
    description: "Manage what Orlon remembers across chats.",
    Icon: Brain,
    Panel: MemorySettings,
    group: "Preferences",
  },
  // Model favourites are stored per Supabase user; hidden when that backend
  // isn't configured, where saving them could only fail.
  ...(isSupabaseEnabled
    ? [
        {
          id: "models",
          label: "Models",
          description: "Manage and reorder your favorite models.",
          Icon: Boxes,
          Panel: ModelsSettings,
          group: "Preferences",
        } satisfies Section,
      ]
    : []),
  {
    id: "account",
    label: "Account",
    description: "Profile, plan summary, security and this device's session.",
    Icon: CircleUserRound,
    Panel: AccountSettings,
    group: "Account",
  },
  {
    id: "usage",
    label: "Usage",
    description: "Chat and image allowances, reset times, and banked resets.",
    Icon: ChartNoAxesColumn,
    Panel: UsageSettings,
    group: "Account",
  },
  {
    id: "data",
    label: "Data controls",
    description: "Export your chats or delete them.",
    Icon: Database,
    Panel: DataSettings,
    group: "Account",
  },
  {
    id: "about",
    label: "Help and legal",
    description: "Shortcuts, support, terms and privacy.",
    Icon: CircleHelp,
    Panel: AboutSettings,
    group: "Help",
  },
]

const GROUPS = ["Preferences", "Account", "Help"] as const

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join("") || "?"
  )
}

const ACCOUNT_ONLY_TABS: ReadonlySet<SettingsTab> = new Set([
  "account",
  "memory",
  "models",
  "usage",
  // Custom instructions and the chat-data controls describe an account's
  // profile and history; a guest only needs how the app behaves here.
  "personalization",
  "data",
])

/** Sections available right now: account-backed tabs require signing in. */
function useSections() {
  const signedIn = useOrlonAccount().account.state === "signedIn"
  const { controls } = useChatLanguage()
  return SECTIONS.filter((s) => signedIn || !ACCOUNT_ONLY_TABS.has(s.id)).map((s) =>
    s.id === "general" ? { ...s, label: controls.general, description: controls.generalDescription } : s
  )
}

/** The person at the top of Settings: avatar, name, plan or sign-in hint. */
function AccountCard({
  onOpen,
  className,
}: {
  onOpen: () => void
  className?: string
}) {
  const { account, profile } = useOrlonAccount()
  const requestAuth = useSettingsAuth()
  const signedIn = account.state === "signedIn"
  const user = signedIn ? account.user : null
  const name = profile?.name?.trim() || user?.username || "Guest"
  const detail = user
    ? user.plan
      ? `${PLAN_LABELS[user.plan]} plan`
      : `@${user.username}`
    : "Sign in to sync"
  return (
    <button
      type="button"
      onClick={() => {
        if (!signedIn && requestAuth) requestAuth("login")
        else onOpen()
      }}
      className={cn(
        "group/acct hover:bg-accent active:bg-selected focus-visible:ring-ring ease-standard flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px]",
        className
      )}
    >
      <Avatar
        supporter={hasActiveKoFiMembership(user)}
        className="size-10"
      >
        {profile?.image && <AvatarImage src={profile.image} alt="" />}
        <AvatarFallback className="bg-accent text-foreground text-sm font-medium">
          {signedIn ? (
            initials(name)
          ) : (
            <CircleUserRound className="size-5" strokeWidth={1.8} />
          )}
        </AvatarFallback>
      </Avatar>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium">{name}</span>
        <span className="text-muted-foreground block truncate text-xs">
          {detail}
        </span>
      </span>
      <ChevronRight
        className="text-muted-icon ease-standard size-4 shrink-0 transition-transform duration-(--duration-hover) group-hover/acct:translate-x-0.5"
        strokeWidth={1.8}
      />
    </button>
  )
}

/** A section's title, description and panel; only this part animates. */
function SectionPage({
  section,
  onNavigate,
  onSelectTab,
}: {
  section: Section
  onNavigate: () => void
  onSelectTab?: (tab: SettingsTab) => void
}) {
  const reduce = useReducedMotion()
  const { Panel } = section
  return (
    <motion.div
      key={section.id}
      initial={reduce ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: EASE_STANDARD }}
    >
      <Panel onNavigate={onNavigate} onSelectTab={onSelectTab} />
    </motion.div>
  )
}

/* ---------------- Desktop: navigation column + reading column ------------ */

export function SettingsDesktop({
  initialTab,
  onClose,
}: {
  initialTab?: SettingsTab
  onClose: () => void
}) {
  const sections = useSections()
  const { controls, language } = useChatLanguage()
  const [chosen, setChosen] = useState<SettingsTab>(initialTab ?? "general")
  const content = useRef<HTMLDivElement>(null)
  // A section can disappear while open (signing out); fall back.
  const active = sections.find((s) => s.id === chosen) ?? sections[0]
  const select = (id: SettingsTab) => {
    setChosen(id)
    if (id !== active.id) content.current?.scrollTo({ top: 0 })
  }

  return (
    <div className="bg-sidebar flex h-full min-h-0">
      <nav
        aria-label="Settings sections"
        className="flex w-56 shrink-0 flex-col overflow-hidden lg:w-64"
      >
        <div className="flex h-14 shrink-0 items-center gap-2 px-3.5">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to Orlon"
            className="text-muted-foreground hover:text-foreground hover:bg-accent focus-visible:ring-ring ease-standard -ml-1 grid size-8 place-items-center rounded-full transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] pointer-coarse:size-11"
          >
            <ChevronLeft className="size-4.5" strokeWidth={1.8} />
          </button>
          <p lang={language} className="text-base font-semibold tracking-tight">{controls.settings}</p>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 pb-6">
          <AccountCard onOpen={() => select("account")} className="mb-4" />
          {GROUPS.map((group) => {
            const items = sections.filter((s) => s.group === group)
            if (!items.length) return null
            return (
              <div key={group} className="mb-4">
                <p className="text-muted-foreground px-3 pb-1.5 text-xs font-medium">
                  {group}
                </p>
                <ul className="flex flex-col gap-0.5">
                  {items.map((s) => {
                    const on = s.id === active.id
                    return (
                      <li key={s.id}>
                        <button
                          type="button"
                          onClick={() => select(s.id)}
                          aria-current={on ? "page" : undefined}
                          className={cn(
                            "focus-visible:ring-ring ease-standard relative isolate flex h-9 w-full items-center gap-2.5 rounded-xl px-3 text-left text-[13.5px] transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] pointer-coarse:min-h-11",
                            on
                              ? "bg-selected text-foreground font-medium"
                              : "text-foreground/75 hover:text-foreground hover:bg-accent"
                          )}
                        >
                          <s.Icon
                            className="size-4 shrink-0"
                            strokeWidth={1.8}
                          />
                          <span className="truncate">{s.label}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )
          })}
        </div>
      </nav>

      <div className="bg-background relative min-w-0 flex-1 overflow-hidden md:my-2 md:mr-2 md:rounded-2xl md:border md:border-(--workspace-border) md:[box-shadow:var(--workspace-shadow)]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close settings"
          className="bg-background/80 text-muted-foreground hover:text-foreground hover:bg-accent focus-visible:ring-ring ease-standard absolute end-4 top-4 z-10 hidden size-9 place-items-center rounded-full backdrop-blur-sm transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] pointer-coarse:size-11 md:grid"
        >
          <X className="size-4" strokeWidth={1.8} />
        </button>
        <div ref={content} className="h-full overflow-y-auto overscroll-contain">
          <div className="mx-auto w-full max-w-2xl px-5 pt-8 pb-16 sm:px-8 sm:pt-10">
            <header className="mb-6">
              <h2 className="text-[22px] leading-7 font-medium tracking-tight">
                {active.label}
              </h2>
              <p className="text-muted-foreground mt-1 text-[13.5px] leading-5">
                {active.description}
              </p>
            </header>
            <SectionPage
              section={active}
              onNavigate={onClose}
              onSelectTab={select}
            />
          </div>
        </div>
      </div>
    </div>
  )
}

/* ---------------- Mobile: list, then a pushed section page ---------------- */

export function SettingsMobile({
  initialTab,
  onClose,
}: {
  initialTab?: SettingsTab
  onClose: () => void
}) {
  const sections = useSections()
  const { controls, language } = useChatLanguage()
  const reduce = useReducedMotion()
  // Opened for a specific section (e.g. "Usage" from the menu): start there.
  // Direction is stored with the route so a fast second tap cannot make the
  // page that is already leaving reverse underneath the new one.
  const [route, setRoute] = useState<{ tab: SettingsTab | null; dir: 1 | -1 }>({
    tab: initialTab ?? null,
    dir: 1,
  })
  const page = route.tab
    ? (sections.find((s) => s.id === route.tab) ?? null)
    : null
  const push = (id: SettingsTab) => setRoute({ tab: id, dir: 1 })
  const pop = () => setRoute({ tab: null, dir: -1 })
  const backSwipe = useEdgeSwipeOpen({
    onOpen: pop,
    enabled: Boolean(page),
    fullSurface: true,
  })
  const slide = reduce
    ? {}
    : {
        initial: { x: route.dir * 36 },
        animate: { x: 0 },
        exit: { x: route.dir * -24 },
      }

  const header = (
    <div className="flex h-14 shrink-0 items-center justify-between gap-1 px-2 pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))]">
      {page ? (
        <button
          type="button"
          onClick={pop}
          className="text-foreground/85 hover:bg-accent active:bg-selected focus-visible:ring-ring ease-standard flex h-11 items-center gap-0.5 rounded-full pr-3 pl-1.5 text-[15px] transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px]"
        >
          <ChevronLeft className="size-5" strokeWidth={1.8} />
          <span lang={language}>{controls.settings}</span>
        </button>
      ) : (
        <span className="w-2" />
      )}
      <button
        type="button"
        onClick={onClose}
        aria-label="Close settings"
        className="hover:bg-accent active:bg-selected focus-visible:ring-ring text-foreground/80 ease-standard grid size-11 place-items-center rounded-full transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px]"
      >
        <X className="size-[18px]" strokeWidth={2} />
      </button>
    </div>
  )

  return (
    <div className="flex h-full min-h-0 flex-col pt-[env(safe-area-inset-top)]">
      {header}
      <div className="relative min-h-0 flex-1 overflow-hidden bg-background">
        <AnimatePresence initial={false}>
          {page ? (
            <motion.div
              key={page.id}
              {...slide}
              {...backSwipe}
              transition={{ duration: 0.24, ease: EASE_STANDARD }}
              className="absolute inset-0 z-20 touch-pan-y overflow-y-auto overscroll-contain bg-background px-4 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pb-[calc(2rem+env(safe-area-inset-bottom))]"
            >
              <h2 className="px-1 pt-1 text-[22px] leading-7 font-medium tracking-tight">
                {page.label}
              </h2>
              <p className="text-muted-foreground mt-1 mb-5 px-1 text-[13.5px] leading-5">
                {page.description}
              </p>
              <page.Panel onNavigate={onClose} onSelectTab={push} />
            </motion.div>
          ) : (
            <motion.div
              key="list"
              {...slide}
              transition={{ duration: 0.24, ease: EASE_STANDARD }}
              className="absolute inset-0 z-20 overflow-y-auto overscroll-contain bg-background px-4 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pb-[calc(2rem+env(safe-area-inset-bottom))]"
            >
              <p className="mb-4 px-1 text-[24px] leading-8 font-medium tracking-tight">
                <span lang={language}>{controls.settings}</span>
              </p>
              <div className="border-(--edge) bg-foreground/[0.03] mb-5 rounded-xl border p-1">
                <AccountCard onOpen={() => push("account")} />
              </div>
              {GROUPS.map((group) => {
                const items = sections.filter(
                  (s) => s.group === group && s.id !== "account"
                )
                if (!items.length) return null
                return (
                  <section key={group} className="mb-5" aria-label={group}>
                    <p className="text-muted-foreground px-1 pb-2 text-[13px] font-medium">
                      {group}
                    </p>
                    <ul className="border-(--edge) bg-foreground/[0.03] divide-(--edge) divide-y overflow-hidden rounded-xl border">
                      {items.map((s) => (
                        <li key={s.id}>
                          <button
                            type="button"
                            onClick={() => push(s.id)}
                            className="ease-standard active:bg-selected hover:bg-accent focus-visible:ring-ring flex min-h-12 w-full items-center gap-3 px-3.5 text-left transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
                          >
                            <span className="text-muted-icon grid size-7 shrink-0 place-items-center">
                              <s.Icon
                                className="size-[18px]"
                                strokeWidth={1.8}
                              />
                            </span>
                            <span className="flex-1 text-[15px] font-medium">{s.label}</span>
                            <ChevronRight
                              className="text-muted-icon size-4 shrink-0"
                              strokeWidth={1.8}
                            />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                )
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
