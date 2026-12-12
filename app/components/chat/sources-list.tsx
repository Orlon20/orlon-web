"use client"

import { cn } from "@/lib/utils"
import type { SourceUIPart } from "@ai-sdk/ui-utils"
import { CaretDown, Globe, Link } from "@phosphor-icons/react"
import { AnimatePresence, motion } from "motion/react"
import { useState } from "react"
import { addUTM, formatUrl, getFavicon } from "./utils"

type SourcesListProps = {
  sources: SourceUIPart["source"][]
  className?: string
}

const TRANSITION = {
  type: "spring",
  duration: 0.2,
  bounce: 0,
}

export function SourcesList({ sources, className }: SourcesListProps) {
  const [isExpanded, setIsExpanded] = useState(false)
  const [failedFavicons, setFailedFavicons] = useState<Set<string>>(new Set())

  const handleFaviconError = (url: string) => {
    setFailedFavicons((prev) => new Set(prev).add(url))
  }

  return (
    <div className={cn("my-3", className)}>
      <div className="border-border/50 flex flex-col gap-0 border-y">
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          type="button"
          className="text-muted-foreground hover:text-foreground flex min-h-11 w-full flex-row items-center px-1 py-2 transition-colors pointer-coarse:min-h-11"
        >
          <div className="flex min-w-0 flex-1 flex-row items-center gap-2 text-left text-sm">
            Sources
            <div className="flex min-w-0 -space-x-1">
              {sources?.slice(0, 3).map((source, index) => {
                const faviconUrl = getFavicon(source.url)
                const showFallback =
                  !faviconUrl || failedFavicons.has(source.url)

                return showFallback ? (
                  <Globe
                    key={`${source.url}-${index}`}
                    className="text-muted-foreground mr-1 size-3.5"
                    strokeWidth={1.8}
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element -- a 16px same-origin icon
                  <img
                    key={`${source.url}-${index}`}
                    src={faviconUrl}
                    alt=""
                    width={16}
                    height={16}
                    loading="lazy"
                    decoding="async"
                    className="border-background bg-white ring-black/5 h-4 w-4 rounded-[5px] ring-1 dark:ring-white/10"
                    onError={() => handleFaviconError(source.url)}
                  />
                )
              })}
              {sources.length > 3 && (
                <span className="text-muted-foreground ml-1 text-xs">
                  +{sources.length - 3}
                </span>
              )}
            </div>
          </div>
          <CaretDown
            className={cn(
              "h-4 w-4 shrink-0 transition-transform",
              isExpanded ? "rotate-180 transform" : ""
            )}
          />
        </button>

        <AnimatePresence initial={false}>
          {isExpanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={TRANSITION}
              className="overflow-hidden"
            >
              <ul className="space-y-2 px-1 pt-1 pb-3">
                {sources.map((source) => {
                  const faviconUrl = getFavicon(source.url)
                  const showFallback =
                    !faviconUrl || failedFavicons.has(source.url)

                  return (
                    <li key={source.id} className="hover:bg-accent flex items-center rounded-xl px-2 py-1.5 text-sm transition-colors">
                      <div className="min-w-0 flex-1 overflow-hidden">
                        <a
                          href={addUTM(source.url)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-primary group line-clamp-1 flex items-center gap-1 hover:underline"
                        >
                          {showFallback ? (
                            <span className="bg-muted text-muted-foreground grid size-4 shrink-0 place-items-center rounded-[5px]"><Globe className="size-3" /></span>
                          ) : (
                            // eslint-disable-next-line @next/next/no-img-element -- a 16px same-origin icon
                            <img
                              src={faviconUrl}
                              alt=""
                              width={16}
                              height={16}
                              loading="lazy"
                              decoding="async"
                              className="bg-white ring-black/5 h-4 w-4 shrink-0 rounded-[5px] ring-1 dark:ring-white/10"
                              onError={() => handleFaviconError(source.url)}
                            />
                          )}
                          <span className="truncate">{source.title}</span>
                          <Link className="inline h-3 w-3 flex-shrink-0 opacity-70 transition-opacity group-hover:opacity-100" />
                        </a>
                        <div className="text-muted-foreground line-clamp-1 text-xs">
                          {formatUrl(source.url)}
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
