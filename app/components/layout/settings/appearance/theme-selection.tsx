"use client"

import { fetchClient } from "@/lib/fetch"
import { EASE_STANDARD } from "@/lib/motion"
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
import { Check } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import { useTheme } from "next-themes"
import { startTransition, useState, useSyncExternalStore } from "react"
import { Group } from "../account/shared"
import { useDevicePreference } from "@/lib/user-preference-store/device"
import { ToggleRow } from "./interaction-preferences"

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

/** A tiny Orlon window: sidebar, a message pair and the composer. */
function Mini({ p }: { p: ThemeOption["palette"] }) {
  return (
    <svg viewBox="0 0 120 76" className="block size-full" aria-hidden>
      <rect width="120" height="76" fill={p.bg} />
      <rect width="30" height="76" fill={p.side} />
      <rect x="6" y="8" width="16" height="3" rx="1.5" fill={p.line} />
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
    </svg>
  )
}

function ThemeCard({
  theme,
  active,
  onChoose,
  horizontal = false,
}: {
  theme: ThemeOption
  active: boolean
  onChoose: (id: ThemeId) => void
  horizontal?: boolean
}) {
  return (
    <motion.button
      type="button"
      onClick={() => onChoose(theme.id)}
      aria-pressed={active}
      whileTap={{ scale: 0.985 }}
      className={cn(
        "group/theme focus-visible:ring-ring flex rounded-xl text-left transition-colors outline-none focus-visible:ring-[3px]",
        horizontal
          ? cn(
              "items-center gap-3.5 border p-2.5",
              active
                ? "border-border bg-accent/45"
                : "border-border/60 bg-card/70 hover:bg-accent/30 hover:border-border/80"
            )
          : "flex-col gap-1.5"
      )}
    >
      <span
        className={cn(
          "border-border/70 ease-standard relative block aspect-[120/76] overflow-hidden rounded-lg border transition-[translate,border-color] duration-(--duration-hover) group-hover/theme:-translate-y-px",
          horizontal ? "w-24 shrink-0" : "w-full",
          active && "border-transparent"
        )}
      >
        {theme.kind === "system" ? (
          <>
            <Mini p={PORCELAIN} />
            <span className="absolute inset-0 [clip-path:polygon(100%_0,100%_100%,0_100%)]">
              <Mini p={GRAPHITE} />
            </span>
          </>
        ) : (
          <Mini p={theme.palette} />
        )}
        {active && (
          <motion.span
            layoutId="theme-ring"
            aria-hidden
            className="ring-accent-brand pointer-events-none absolute inset-0 rounded-lg ring-2 ring-inset"
            transition={{ type: "spring", stiffness: 520, damping: 40 }}
          />
        )}
        <AnimatePresence>
          {active && !horizontal && (
            <motion.span
              key="check"
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.5, opacity: 0 }}
              transition={{ duration: 0.14, ease: EASE_STANDARD }}
              className="bg-foreground text-background absolute top-1.5 right-1.5 grid size-4.5 place-items-center rounded-full shadow-sm"
            >
              <Check className="size-2.5" strokeWidth={3} />
            </motion.span>
          )}
        </AnimatePresence>
      </span>
      <span className={cn("px-0.5", horizontal && "min-w-0 flex-1")}>
        <span
          className={cn(
            "block text-[13.5px] leading-tight font-medium transition-colors",
            active ? "text-foreground" : "text-foreground/85 group-hover/theme:text-foreground"
          )}
        >
          {theme.name}
        </span>
        <span className="text-muted-foreground mt-0.5 block text-xs leading-snug">
          {theme.hint}
        </span>
      </span>
      {horizontal && (
        <span
          aria-hidden
          className={cn(
            "grid size-5.5 shrink-0 place-items-center rounded-full border transition-colors",
            active
              ? "bg-foreground text-background border-transparent"
              : "border-border/70 text-transparent"
          )}
        >
          <Check className="size-3" strokeWidth={3} />
        </span>
      )}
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
  // A single System option reads as a full-width row instead of a lonely
  // half-empty grid cell.
  const horizontal = themes.length === 1
  return (
    <Group
      label={label}
      index={index}
      className="divide-y-0 overflow-visible border-0 bg-transparent"
    >
      <div
        className={cn(
          "grid gap-3",
          horizontal ? "grid-cols-1" : "grid-cols-2 sm:grid-cols-3"
        )}
      >
        {themes.map((theme) => (
          <ThemeCard
            key={theme.id}
            theme={theme}
            active={current === theme.id}
            onChoose={onChoose}
            horizontal={horizontal}
          />
        ))}
      </div>
    </Group>
  )
}

export function ThemeSelection() {
  const { account } = useOrlonAccount()
  const signedIn = account.state === "signedIn"
  const [themeMotion, setThemeMotion] = useDevicePreference("theme-motion")
  const { theme, setTheme } = useTheme()
  const { preferences, setThemePreference, setAccentPreference } =
    useUserPreferences()
  // The stored values are only known in the browser.
  const mounted = useSyncExternalStore(
    noop,
    () => true,
    () => false
  )
  const current = mounted ? theme || "system" : null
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

  const currentAccent = accent ?? (mounted ? savedAccent : "neutral")
  const systemThemes = THEMES.filter((item) => item.kind === "system")
  const lightThemes = THEMES.filter((item) => item.kind === "light")
  const darkThemes = THEMES.filter((item) => item.kind === "dark" && !item.animated)
  const animatedThemes = THEMES.filter((item) => item.animated)

  return (
    <div className="flex flex-col gap-6 pb-10">
      <ThemeGroup
        label="System"
        themes={systemThemes}
        current={current}
        onChoose={chooseTheme}
        index={0}
      />
      <ThemeGroup
        label="Light"
        themes={lightThemes}
        current={current}
        onChoose={chooseTheme}
        index={1}
      />
      <ThemeGroup
        label="Dark"
        themes={darkThemes}
        current={current}
        onChoose={chooseTheme}
        index={2}
      />

      <ThemeGroup
        label="Animated"
        themes={animatedThemes}
        current={current}
        onChoose={chooseTheme}
        index={3}
      />
      <Group label="Theme motion" index={4}>
        <ToggleRow
          title="Animate theme backgrounds"
          description="Play the background motion on animated themes when system motion is allowed."
          checked={themeMotion}
          onChange={setThemeMotion}
        />
      </Group>

      <Group label="Accent" index={5}>
        <div className="flex flex-col gap-3 px-4 py-3.5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {ACCENTS.map((item) => {
              const on = mounted && currentAccent === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => chooseAccent(item.id)}
                  className={cn(
                    "focus-visible:ring-ring ease-standard flex h-9 w-full items-center gap-2 rounded-xl border px-3 text-xs font-medium transition-colors duration-(--duration-select) outline-none focus-visible:ring-[3px]",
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
                  <span className="truncate">{item.name}</span>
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
              Accent is used for selected states and focus rings. Surfaces stay
              neutral.
            </p>
            {currentAccent !== "neutral" && (
              <button
                type="button"
                onClick={() => chooseAccent("neutral")}
                className="text-muted-foreground hover:text-foreground focus-visible:ring-ring ease-standard h-7 rounded-full px-2 text-xs transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px]"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </Group>
    </div>
  )
}
