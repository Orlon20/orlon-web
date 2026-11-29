"use client"

import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import {
  ACCENTS,
  ACCENT_STORAGE_KEY,
  applyAccent,
  beginThemeTransition,
  isAccentId,
  THEMES,
  type AccentId,
} from "@/lib/theme"
import { Check, Palette } from "lucide-react"
import { useTheme } from "next-themes"
import { useState } from "react"

/**
 * Appearance for the console. admin.orlon.org is a different origin from the
 * site, so it has its own local storage and cannot read the theme saved there.
 * This lets the console carry the same look without needing the app's key:
 * it starts from whatever this origin already has, and a choice made here is
 * remembered for the console only.
 */
export function AdminAppearance() {
  const { theme, setTheme } = useTheme()
  const [accent, setAccent] = useState<AccentId>(() => {
    // Read once on the client so the pressed accent is right on open; the
    // server render has no storage and falls back to the default.
    if (typeof window === "undefined") return "neutral"
    try {
      const stored = localStorage.getItem(ACCENT_STORAGE_KEY)
      return isAccentId(stored) ? stored : "neutral"
    } catch {
      return "neutral"
    }
  })

  const current = theme

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Console appearance"
          className="text-muted-foreground hover:text-foreground size-8 rounded-full"
        >
          <Palette className="size-4" strokeWidth={1.8} />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-60 p-3">
        <p className="text-muted-foreground/70 mb-2 text-[10px] font-medium tracking-[0.08em] uppercase">
          Theme
        </p>
        <div className="grid gap-0.5">
          {THEMES.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => {
                beginThemeTransition()
                setTheme(option.id)
              }}
              className={cn(
                "hover:bg-accent focus-visible:ring-ring ease-standard flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-[12px] transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px]",
                current === option.id && "bg-selected"
              )}
            >
              <span
                aria-hidden
                className="border-border/70 size-4 shrink-0 rounded-full border"
                style={{ backgroundColor: option.palette.bg }}
              />
              <span className="min-w-0 flex-1 truncate">{option.name}</span>
              {current === option.id && (
                <Check className="size-3.5 shrink-0" strokeWidth={2} />
              )}
            </button>
          ))}
        </div>

        <p className="text-muted-foreground/70 mt-3 mb-2 text-[10px] font-medium tracking-[0.08em] uppercase">
          Accent
        </p>
        <div className="flex items-center gap-1.5">
          {ACCENTS.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => {
                setAccent(option.id)
                applyAccent(option.id)
              }}
              aria-label={option.name}
              aria-pressed={accent === option.id}
              title={option.name}
              className={cn(
                "focus-visible:ring-ring grid size-6 place-items-center rounded-full outline-none transition-transform hover:scale-110 focus-visible:ring-[3px]",
                accent === option.id && "ring-foreground/40 ring-2 ring-offset-2 ring-offset-popover"
              )}
            >
              <span
                aria-hidden
                className="border-border/50 size-4 rounded-full border"
                style={{ backgroundColor: option.color }}
              />
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}
