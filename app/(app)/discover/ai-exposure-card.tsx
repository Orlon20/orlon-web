"use client"

import { Button } from "@/components/ui/button"
import { fetchClient } from "@/lib/fetch"
import { EASE_STANDARD } from "@/lib/motion"
import type { AiExposure } from "@/lib/orlon/ai-exposure"
import { cn } from "@/lib/utils"
import { useQuery } from "@tanstack/react-query"
import { Gauge, RotateCcw } from "lucide-react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { useState } from "react"

const TONE = {
  low: { text: "text-success", label: "Low exposure" },
  moderate: { text: "text-warning", label: "Moderate exposure" },
  high: { text: "text-destructive", label: "High exposure" },
} as const

async function estimate(id: string): Promise<AiExposure> {
  const response = await fetchClient("/api/discover/ai-exposure", {
    method: "POST",
    body: JSON.stringify({ id }),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data?.exposure)
    throw new Error(data?.error || "Couldn't estimate this one. Try again.")
  return data.exposure
}

/** A half-circle meter whose arc sweeps to the score. */
function Meter({ value, tone }: { value: number; tone: string }) {
  const reduce = useReducedMotion()
  const arc = "M 12 60 A 48 48 0 0 1 108 60"
  return (
    <div className="relative w-[120px] shrink-0">
      <svg viewBox="0 0 120 66" className="block w-full" aria-hidden>
        <path
          d={arc}
          fill="none"
          className="stroke-muted"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <motion.path
          d={arc}
          fill="none"
          className={cn("stroke-current", tone)}
          strokeWidth="10"
          strokeLinecap="round"
          initial={reduce ? false : { pathLength: 0 }}
          animate={{ pathLength: Math.max(0.02, value / 100) }}
          transition={{ duration: 0.9, ease: EASE_STANDARD }}
        />
      </svg>
      <span className="absolute inset-x-0 bottom-0 text-center text-2xl leading-none font-semibold tabular-nums">
        {value}
        <span className="text-muted-foreground text-sm font-normal">%</span>
      </span>
    </div>
  )
}

/**
 * Orlon's estimate of how much of this role's described work AI could do or
 * speed up. Nothing runs until the person asks; it is labelled as an
 * estimate from the listing, never presented as a measured fact.
 */
export function AiExposureCard({ id }: { id: string }) {
  const [asked, setAsked] = useState(false)
  const q = useQuery({
    queryKey: ["ai-exposure", id],
    queryFn: () => estimate(id),
    enabled: asked,
    staleTime: Infinity,
    retry: false,
  })
  const result = q.data
  const tone = result ? TONE[result.level] : null

  return (
    <section
      aria-label="AI exposure"
      className="bg-card border-border/60 overflow-hidden rounded-2xl border"
    >
      <AnimatePresence mode="wait" initial={false}>
        {result && tone ? (
          <motion.div
            key="result"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: EASE_STANDARD }}
            className="flex flex-col gap-4 p-4"
          >
            <div className="flex items-center gap-4">
              <Meter value={result.score} tone={tone.text} />
              <div className="min-w-0">
                <p className="text-sm font-medium">
                  <span className={tone.text}>●</span> {tone.label}
                </p>
                <p className="text-muted-foreground mt-1 text-[13px] leading-5">
                  {result.summary}
                </p>
              </div>
            </div>
            {(result.atRisk.length > 0 || result.durable.length > 0) && (
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  { title: "Likely to change", items: result.atRisk },
                  { title: "Stays human", items: result.durable },
                ]
                  .filter((g) => g.items.length)
                  .map((g, gi) => (
                    <div
                      key={g.title}
                      className="bg-muted/40 rounded-xl px-3 py-2.5"
                    >
                      <p className="text-muted-foreground mb-1.5 text-xs font-medium">
                        {g.title}
                      </p>
                      <ul className="flex flex-col gap-1">
                        {g.items.map((t, i) => (
                          <motion.li
                            key={t}
                            initial={{ opacity: 0, x: -4 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{
                              duration: 0.2,
                              delay: 0.25 + gi * 0.1 + i * 0.04,
                            }}
                            className="text-[13px] leading-5"
                          >
                            {t}
                          </motion.li>
                        ))}
                      </ul>
                    </div>
                  ))}
              </div>
            )}
            <p className="text-muted-foreground text-[11px] leading-4">
              Orlon&apos;s estimate from this listing&apos;s tasks over the next
              few years, not a prediction about the job or the people in it.
            </p>
          </motion.div>
        ) : (
          <motion.div
            key="ask"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex items-center gap-3 p-4"
          >
            <span className="bg-muted text-foreground/80 grid size-10 shrink-0 place-items-center rounded-xl">
              <Gauge
                className={cn("size-5", q.isFetching && "animate-pulse")}
                strokeWidth={1.8}
              />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">
                How exposed is this role to AI?
              </p>
              <p className="text-muted-foreground text-xs leading-5">
                {q.isFetching ? (
                  <span className="shimmer-text">Reading the listing…</span>
                ) : q.isError ? (
                  (q.error as Error).message
                ) : (
                  "Orlon reads this listing and estimates it. Uses one message."
                )}
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="shrink-0 rounded-full"
              disabled={q.isFetching}
              onClick={() => (q.isError ? void q.refetch() : setAsked(true))}
            >
              {q.isError ? (
                <>
                  <RotateCcw className="size-3.5" strokeWidth={1.8} />
                  Retry
                </>
              ) : (
                "Estimate"
              )}
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}
