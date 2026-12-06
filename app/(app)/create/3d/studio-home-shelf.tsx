"use client"

import { COMPOSER_MAX_WIDTH } from "@/app/components/chat-input/composer-styles"
import type { SavedModel } from "@/lib/create3d/types"
import { EASE_STANDARD } from "@/lib/motion"
import { cn } from "@/lib/utils"
import {
  ArrowRight,
  Bot,
  Box,
  Building2,
  Lamp,
  Loader2,
  Rocket,
} from "lucide-react"
import { motion } from "motion/react"
import { useState, type ComponentType } from "react"

type StudioStarter = {
  id: string
  category: string
  title: string
  prompt: string
  icon: ComponentType<{ className?: string; strokeWidth?: number }>
  tint: string
}

const STUDIO_STARTERS: readonly StudioStarter[] = [
  {
    id: "cabin",
    category: "Architecture",
    title: "Alpine Glass Cabin",
    prompt: "Build a small modern cabin with a sloped roof and a wide glass front",
    icon: Building2,
    tint: "oklch(0.72 0.12 240)",
  },
  {
    id: "rocket",
    category: "Vehicles",
    title: "Retro Finned Rocket",
    prompt: "Design a small classic rocket with smooth fins and a round window",
    icon: Rocket,
    tint: "oklch(0.74 0.14 28)",
  },
  {
    id: "lamp",
    category: "Objects",
    title: "Modern Desk Lamp",
    prompt: "Model a clean modern desk lamp with a warm shade and a slim metal base",
    icon: Lamp,
    tint: "oklch(0.78 0.13 80)",
  },
  {
    id: "robot",
    category: "Characters",
    title: "Antenna Bot",
    prompt: "Create a friendly round robot with antenna ears",
    icon: Bot,
    tint: "oklch(0.72 0.13 160)",
  },
]

function shortDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString(undefined, { month: "short", day: "numeric" })
}

export function StudioHomeShelf({
  models,
  onOpenModel,
  onBrowseAll,
  onPickStarter,
}: {
  models: readonly SavedModel[]
  onOpenModel: (id: string) => Promise<void>
  onBrowseAll: () => void
  onPickStarter: (prompt: string) => void
}) {
  const [openingId, setOpeningId] = useState<string | null>(null)
  const [brokenThumbs, setBrokenThumbs] = useState<Record<string, true>>({})
  const recent = models.slice(0, 4)

  if (recent.length > 0) {
    return (
      <section
        aria-label="Recent 3D models"
        className={cn(
          "mx-auto mt-5 w-full px-4 max-md:in-data-[keyboard=open]:hidden md:mt-7 md:px-6",
          COMPOSER_MAX_WIDTH
        )}
      >
        <div className="mb-2.5 flex items-center justify-between px-0.5">
          <span className="text-muted-foreground text-xs font-medium tracking-tight">
            Recent models
          </span>
          <button
            type="button"
            onClick={onBrowseAll}
            className="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs transition-colors outline-none focus-visible:ring-[3px]"
          >
            <span>Browse all</span>
            <ArrowRight className="size-3" strokeWidth={1.8} />
          </button>
        </div>

        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {recent.map((item, index) => {
            const busy = openingId === item.id
            const showThumb = Boolean(item.thumb) && !brokenThumbs[item.id]
            return (
              <motion.li
                key={item.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.24,
                  ease: EASE_STANDARD,
                  delay: index * 0.03,
                }}
              >
                <button
                  type="button"
                  disabled={openingId !== null}
                  onClick={async () => {
                    setOpeningId(item.id)
                    await onOpenModel(item.id)
                    setOpeningId(null)
                  }}
                  aria-label={`Open ${item.name}`}
                  className="group/tile bg-card/55 border-border/55 hover:bg-card/85 hover:border-border focus-visible:ring-ring ease-standard flex w-full flex-col overflow-hidden rounded-2xl border text-left backdrop-blur-sm transition-[background-color,border-color,translate] duration-(--duration-hover) outline-none hover:-translate-y-0.5 focus-visible:ring-[3px] active:scale-[0.985] disabled:pointer-events-none disabled:opacity-70"
                >
                  <span className="bg-muted/35 relative grid aspect-[16/10] w-full place-items-center overflow-hidden">
                    {showThumb ? (
                      // eslint-disable-next-line @next/next/no-img-element -- stored snapshot thumbnail
                      <img
                        src={item.thumb!}
                        alt=""
                        loading="lazy"
                        onError={() =>
                          setBrokenThumbs((prev) => ({
                            ...prev,
                            [item.id]: true,
                          }))
                        }
                        className="ease-standard size-full object-cover transition-transform duration-500 group-hover/tile:scale-[1.05]"
                      />
                    ) : (
                      <span className="orlon-3d-tile-grid grid size-full place-items-center">
                        <Box
                          className="text-muted-foreground/60 size-6"
                          strokeWidth={1.5}
                        />
                      </span>
                    )}
                    {busy && (
                      <span className="bg-background/60 absolute inset-0 grid place-items-center backdrop-blur-xs">
                        <Loader2 className="size-4 animate-spin" />
                      </span>
                    )}
                  </span>
                  <span className="flex flex-col gap-0.5 px-2.5 py-2">
                    <span className="truncate text-[12.5px] font-medium">
                      {item.name || "Untitled model"}
                    </span>
                    <span className="text-muted-foreground/75 text-[11px] tabular-nums">
                      {shortDate(item.created_at) || "Saved model"}
                    </span>
                  </span>
                </button>
              </motion.li>
            )
          })}
        </ul>
      </section>
    )
  }

  return (
    <section
      aria-label="3D Studio starters"
      className={cn(
        "mx-auto mt-5 w-full px-4 max-md:in-data-[keyboard=open]:hidden md:mt-7 md:px-6",
        COMPOSER_MAX_WIDTH
      )}
    >
      <div className="mb-2.5 flex items-center justify-between px-0.5">
        <span className="text-muted-foreground text-xs font-medium tracking-tight">
          Quick studio starters
        </span>
        <span className="text-muted-foreground/70 hidden text-[11px] sm:inline">
          Editable multi-part WebGL scenes
        </span>
      </div>

      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {STUDIO_STARTERS.map((starter, index) => {
          const Icon = starter.icon
          return (
            <motion.li
              key={starter.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.24,
                ease: EASE_STANDARD,
                delay: index * 0.03,
              }}
            >
              <button
                type="button"
                onClick={() => onPickStarter(starter.prompt)}
                className="group/starter bg-card/45 border-border/50 hover:bg-card/80 hover:border-border focus-visible:ring-ring ease-standard flex h-full w-full flex-col justify-between gap-2.5 rounded-2xl border p-3 text-left transition-[background-color,border-color,translate] duration-(--duration-hover) outline-none hover:-translate-y-0.5 focus-visible:ring-[3px] active:scale-[0.985]"
              >
                <span className="flex items-center justify-between gap-2">
                  <span
                    className="grid size-7 place-items-center rounded-xl border border-white/10"
                    style={{
                      background: `color-mix(in oklab, ${starter.tint} 15%, transparent)`,
                      color: starter.tint,
                    }}
                  >
                    <Icon className="size-3.5" strokeWidth={1.8} />
                  </span>
                  <ArrowRight
                    className="text-muted-foreground/40 group-hover/starter:text-foreground/70 size-3.5 transition-transform duration-(--duration-hover) group-hover/starter:translate-x-0.5"
                    strokeWidth={1.8}
                  />
                </span>
                <span className="flex flex-col gap-0.5">
                  <span className="text-[12.5px] leading-snug font-medium">
                    {starter.title}
                  </span>
                  <span className="text-muted-foreground/75 text-[11px]">
                    {starter.category}
                  </span>
                </span>
              </button>
            </motion.li>
          )
        })}
      </ul>
    </section>
  )
}
