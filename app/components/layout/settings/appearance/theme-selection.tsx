"use client"

import { fetchClient } from "@/lib/fetch"
import { EASE_STANDARD } from "@/lib/motion"
import { settingsAppearanceCopy } from "@/lib/settings-appearance-copy"
import { settingsCopy } from "@/lib/settings-copy"
import {
  ACCENTS,
  applyAccent,
  beginThemeTransition,
  getStoredAccent,
  isAccentId,
  THEMES,
  type AccentId,
  type ThemeId,
  type ThemeOption,
} from "@/lib/theme"
import { useUserPreferences } from "@/lib/user-preference-store/provider"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { cn } from "@/lib/utils"
import { Check, ChevronDown } from "lucide-react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { useTheme } from "next-themes"
import { startTransition, useState, useSyncExternalStore } from "react"
import { useDevicePreference } from "@/lib/user-preference-store/device"
import { useChatLanguage } from "@/lib/user-preference-store/device-values"
import { Group } from "../account/shared"
import { AccessibilityPreferences } from "./accessibility-preferences"
import { ToggleRow } from "./interaction-preferences"
import { MascotSettings } from "./mascot-settings"

const noop = () => () => {}

/** Save the choice to the account so another device opens the same way. */
function saveAccountAppearance(patch: { theme?: ThemeId; accent?: AccentId }) {
  void fetchClient("/api/orlon/preferences/theme", {
    method: "PUT",
    body: JSON.stringify(patch),
    keepalive: true,
  }).catch(() => {
    // The local choice still applies. A later change retries the sync.
  })
}

const PORCELAIN = THEMES.find((theme) => theme.id === "light")!.palette
const GRAPHITE = THEMES.find((theme) => theme.id === "dark")!.palette

/** A tiny Orlon desktop window: sidebar, a message pair and the composer. */
function Mini({ p, holiday }: { p: ThemeOption["palette"]; holiday?: boolean }) {
  return (
    <svg viewBox="0 0 120 76" className="block size-full" aria-hidden>
      <rect width="120" height="76" fill={p.bg} />
      <rect width="30" height="76" fill={p.side} />
      {holiday && (
        <>
          <circle cx="96" cy="14" r="14" fill="#d94b4b" opacity="0.22" />
          <circle cx="46" cy="48" r="16" fill="#3a8c57" opacity="0.2" />
          <circle cx="52" cy="12" r="1.1" fill="#f4f1ea" opacity="0.7" />
          <circle cx="72" cy="22" r="0.9" fill="#f4f1ea" opacity="0.55" />
          <circle cx="108" cy="36" r="1.2" fill="#e5b75a" opacity="0.65" />
          <circle cx="42" cy="34" r="0.8" fill="#f4f1ea" opacity="0.5" />
        </>
      )}
      <rect x="6" y="8" width="16" height="3" rx="1.5" fill={holiday ? "#d94b4b" : p.line} />
      <rect
        x="6"
        y="16"
        width="18"
        height="3"
        rx="1.5"
        fill={p.line}
        opacity="0.7"
      />
      <rect
        x="6"
        y="23"
        width="14"
        height="3"
        rx="1.5"
        fill={p.line}
        opacity="0.7"
      />
      <rect x="78" y="10" width="34" height="9" rx="4.5" fill={p.bubble} />
      <rect x="38" y="26" width="56" height="3" rx="1.5" fill={p.line} />
      <rect x="38" y="32" width="46" height="3" rx="1.5" fill={p.line} />
      <rect
        x="38"
        y="38"
        width="52"
        height="3"
        rx="1.5"
        fill={p.line}
        opacity="0.7"
      />
      <rect
        x="38"
        y="56"
        width="74"
        height="13"
        rx="6.5"
        fill={p.composer}
        stroke={p.line}
        strokeWidth="0.75"
      />
      {holiday && <circle cx="105.5" cy="62.5" r="2.8" fill="#d94b4b" />}
    </svg>
  )
}

/** A tiny Orlon mobile screen: header bar, chat bubbles and bottom composer. */
function MiniMobile({ p, holiday }: { p: ThemeOption["palette"]; holiday?: boolean }) {
  return (
    <svg viewBox="0 0 80 116" className="block size-full" aria-hidden>
      <rect width="80" height="116" fill={p.bg} />
      <rect width="80" height="18" fill={p.side} />
      {holiday && (
        <>
          <circle cx="62" cy="30" r="14" fill="#d94b4b" opacity="0.2" />
          <circle cx="22" cy="70" r="16" fill="#3a8c57" opacity="0.2" />
          <circle cx="18" cy="34" r="1" fill="#f4f1ea" opacity="0.65" />
          <circle cx="48" cy="40" r="0.9" fill="#e5b75a" opacity="0.6" />
          <circle cx="64" cy="58" r="1.1" fill="#f4f1ea" opacity="0.55" />
        </>
      )}
      <rect y="18" width="80" height="0.75" fill={p.line} opacity="0.45" />
      <circle
        cx="10.5"
        cy="9"
        r="4"
        fill={p.composer}
        stroke={p.line}
        strokeWidth="0.6"
      />
      <rect x="8.5" y="7.8" width="4" height="0.9" rx="0.45" fill={p.line} />
      <rect x="8.5" y="9.6" width="2.8" height="0.9" rx="0.45" fill={p.line} />
      <rect
        x="31"
        y="7.5"
        width="18"
        height="3"
        rx="1.5"
        fill={p.line}
        opacity="0.65"
      />
      <circle
        cx="69.5"
        cy="9"
        r="4"
        fill={p.composer}
        stroke={p.line}
        strokeWidth="0.6"
      />
      <rect x="34" y="27" width="38" height="11" rx="5.5" fill={p.bubble} />
      <rect x="8" y="45" width="52" height="3" rx="1.5" fill={p.line} />
      <rect x="8" y="51" width="40" height="3" rx="1.5" fill={p.line} />
      <rect
        x="8"
        y="57"
        width="47"
        height="3"
        rx="1.5"
        fill={p.line}
        opacity="0.7"
      />
      <rect x="44" y="67" width="28" height="9" rx="4.5" fill={p.bubble} />
      <rect
        x="6"
        y="86"
        width="68"
        height="20"
        rx="8"
        fill={p.composer}
        stroke={p.line}
        strokeWidth="0.75"
      />
      <rect
        x="12"
        y="91"
        width="24"
        height="2.5"
        rx="1.25"
        fill={p.line}
        opacity="0.7"
      />
      <rect x="12" y="97.5" width="17" height="4.5" rx="2.25" fill={p.bubble} />
      <circle cx="66.5" cy="99.75" r="2.8" fill={p.line} />
      <rect
        x="28"
        y="110.5"
        width="24"
        height="2"
        rx="1"
        fill={p.line}
        opacity="0.55"
      />
    </svg>
  )
}

function ThemeCard({
  theme,
  active,
  onChoose,
}: {
  theme: ThemeOption
  active: boolean
  onChoose: (id: ThemeId) => void
}) {
  const reduceMotion = useReducedMotion()

  return (
    <motion.button
      type="button"
      onClick={() => onChoose(theme.id)}
      aria-pressed={active}
      whileTap={reduceMotion ? undefined : { scale: 0.985 }}
      className="group/theme focus-visible:ring-ring flex min-w-0 flex-col gap-1.5 rounded-xl text-left outline-none focus-visible:ring-[3px]"
    >
      <span
        className={cn(
          "border-border/70 ease-standard relative block w-full aspect-[80/116] overflow-hidden rounded-xl border transition-[translate,border-color] duration-(--duration-hover) group-hover/theme:-translate-y-px motion-reduce:transition-none motion-reduce:group-hover/theme:translate-y-0 md:aspect-[120/76] md:rounded-lg",
          active && "border-transparent"
        )}
      >
        <span className="relative block size-full md:hidden">
          {theme.kind === "system" ? (
            <>
              <MiniMobile p={PORCELAIN} />
              <span className="absolute inset-0 [clip-path:polygon(100%_0,100%_100%,0_100%)]">
                <MiniMobile p={GRAPHITE} />
              </span>
            </>
          ) : (
            <MiniMobile p={theme.palette} holiday={theme.id === "christmas"} />
          )}
        </span>
        <span className="relative hidden size-full md:block">
          {theme.kind === "system" ? (
            <>
              <Mini p={PORCELAIN} />
              <span className="absolute inset-0 [clip-path:polygon(100%_0,100%_100%,0_100%)]">
                <Mini p={GRAPHITE} />
              </span>
            </>
          ) : (
            <Mini p={theme.palette} holiday={theme.id === "christmas"} />
          )}
        </span>
        {active && (
          <motion.span
            layoutId={reduceMotion ? undefined : "theme-ring"}
            aria-hidden
            className="ring-accent-brand pointer-events-none absolute inset-0 rounded-xl ring-2 ring-inset md:rounded-lg"
            transition={{ type: "spring", stiffness: 520, damping: 40 }}
          />
        )}
        <AnimatePresence>
          {active && (
            <motion.span
              key="check"
              initial={reduceMotion ? false : { scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={reduceMotion ? undefined : { scale: 0.5, opacity: 0 }}
              transition={{ duration: 0.14, ease: EASE_STANDARD }}
              className="bg-foreground text-background absolute top-1.5 right-1.5 grid size-4.5 place-items-center rounded-full shadow-sm"
            >
              <Check className="size-2.5" strokeWidth={3} />
            </motion.span>
          )}
        </AnimatePresence>
      </span>
      <span className="px-0.5">
        <span
          className={cn(
            "block text-[12.5px] leading-tight font-medium transition-colors md:text-[13.5px]",
            active ? "text-foreground" : "text-foreground/85 group-hover/theme:text-foreground"
          )}
        >
          {theme.name}
        </span>
        <span className="text-muted-foreground mt-0.5 block text-[11px] leading-tight md:text-xs md:leading-snug">
          {theme.hint}
        </span>
      </span>
    </motion.button>
  )
}

function ThemeGroup({
  label,
  themes,
  current,
  onChoose,
  index,
}: {
  label: string
  themes: ThemeOption[]
  current: string | null
  onChoose: (id: ThemeId) => void
  index: number
}) {
  return (
    <Group
      label={label}
      index={index}
      className="overflow-visible rounded-none border-0 bg-transparent shadow-none dark:shadow-none"
    >
      <div className="grid grid-cols-3 gap-x-2.5 gap-y-4 md:gap-x-3">
        {themes.map((theme) => (
          <ThemeCard
            key={theme.id}
            theme={theme}
            active={current === theme.id}
            onChoose={onChoose}
          />
        ))}
      </div>
    </Group>
  )
}

export function ThemeSelection() {
  const { language } = useChatLanguage()
  const copy = settingsCopy[language]
  const appearance = language === "en" ? null : settingsAppearanceCopy[language]
  const { account } = useOrlonAccount()
  const signedIn = account.state === "signedIn"
  const { theme, setTheme } = useTheme()
  const { preferences, setThemePreference, setAccentPreference } =
    useUserPreferences()
  // The stored values are only known in the browser.
  const mounted = useSyncExternalStore(
    noop,
    () => true,
    () => false
  )
  const current = mounted ? theme || "system" : preferences.theme || "system"
  const [accent, setAccent] = useState<AccentId | null>(null)
  const savedAccent: AccentId = isAccentId(preferences.accent)
    ? preferences.accent
    : getStoredAccent()

  const chooseTheme = (id: ThemeId) => {
    beginThemeTransition()
    setTheme(id)
    startTransition(() => {
      setThemePreference(id)
    })
    if (signedIn) saveAccountAppearance({ theme: id })
  }

  const chooseAccent = (id: AccentId) => {
    beginThemeTransition()
    applyAccent(id)
    setAccent(id)
    startTransition(() => {
      setAccentPreference(id)
    })
    if (signedIn) saveAccountAppearance({ accent: id })
  }

  const [oruEnabled, setOruEnabled] = useDevicePreference("oru-companion")
  const [customizeOru, setCustomizeOru] = useState(false)
  const currentAccent = accent ?? savedAccent
  const localizedThemes = appearance ? THEMES.map((theme) => {
    const [name, hint] = appearance.themes[theme.id]
    return { ...theme, name, hint }
  }) : THEMES
  const systemAndLight = localizedThemes.filter((item) => item.kind !== "dark")
  const darkThemes = localizedThemes.filter((item) => item.kind === "dark" && !item.animated)
  const animatedThemes = localizedThemes.filter((item) => item.animated)

  return (
    <div className="flex flex-col gap-6 pb-4">
      <ThemeGroup
        label={copy.themeGroups[0]}
        themes={systemAndLight}
        current={current}
        onChoose={chooseTheme}
        index={0}
      />
      <ThemeGroup
        label={copy.themeGroups[1]}
        themes={darkThemes}
        current={current}
        onChoose={chooseTheme}
        index={1}
      />

      <ThemeGroup
        label={copy.themeGroups[2]}
        themes={animatedThemes}
        current={current}
        onChoose={chooseTheme}
        index={2}
      />
      <Group label={copy.accent[0]} index={3}>
        <div className="flex flex-col gap-3 px-4 py-3.5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {ACCENTS.map((item) => {
              const on = currentAccent === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => chooseAccent(item.id)}
                  className={cn(
                    "focus-visible:ring-ring ease-standard flex h-9 w-full items-center gap-2 rounded-xl border px-3 text-xs font-medium transition-colors duration-(--duration-select) outline-none focus-visible:ring-[3px] pointer-coarse:min-h-11",
                    on
                      ? "bg-selected text-foreground border-border/70"
                      : "border-border/60 text-muted-foreground hover:bg-accent hover:text-foreground"
                  )}
                >
                  <span
                    className="size-3.5 shrink-0 rounded-full ring-1 ring-black/10 dark:ring-white/15"
                    style={{ background: item.color }}
                    aria-hidden
                  />
                  <span className="truncate">{appearance?.accents[item.id] ?? item.name}</span>
                  {on && (
                    <Check
                      className="ml-auto size-3.5 shrink-0"
                      strokeWidth={2.4}
                    />
                  )}
                </button>
              )
            })}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-muted-foreground max-w-md text-xs leading-5">
              {copy.accent[1]}
            </p>
            {currentAccent !== "neutral" && (
              <button
                type="button"
                onClick={() => chooseAccent("neutral")}
                className="text-muted-foreground hover:text-foreground focus-visible:ring-ring ease-standard inline-flex min-h-8 items-center rounded-full px-2.5 text-xs transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] pointer-coarse:min-h-11"
              >
                {copy.resetAccent}
              </button>
            )}
          </div>
        </div>
      </Group>

      <AccessibilityPreferences />

      <Group label={copy.oru} index={5}>
        <ToggleRow
          title={copy.showOru[0]}
          description={copy.showOru[1]}
          checked={oruEnabled}
          onChange={setOruEnabled}
        />
        {oruEnabled && (
          <button
            type="button"
            onClick={() => setCustomizeOru((v) => !v)}
            aria-expanded={customizeOru}
            className="hover:bg-accent active:bg-selected flex min-h-12 w-full cursor-pointer items-center justify-between gap-4 px-4 py-2 text-left transition-colors duration-(--duration-hover)"
          >
            <span className="min-w-0">
              <span className="block text-[13.5px] font-medium">
                {copy.customizeOru[0]}
              </span>
              <span className="text-muted-foreground mt-0.5 block text-[12.5px]">
                {copy.customizeOru[1]}
              </span>
            </span>
            <ChevronDown
              className={cn(
                "text-muted-icon size-4 shrink-0 transition-transform duration-200",
                customizeOru && "rotate-180"
              )}
              strokeWidth={1.8}
            />
          </button>
        )}
      </Group>

      {oruEnabled && customizeOru && (
        <div lang="en" className="pt-1">
          <MascotSettings />
        </div>
      )}
    </div>
  )
}
