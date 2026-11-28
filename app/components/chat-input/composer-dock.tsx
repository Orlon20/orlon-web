"use client"

import { cn } from "@/lib/utils"
import { COMPOSER_MAX_WIDTH } from "./composer-styles"

/**
 * The shared composer dock.
 *
 * Desktop: composer, then 12px, then the suggestion pills.
 * Mobile: the suggestion pills, then 8px, then the composer.
 *
 * Pills live in a fixed-height slot. The category panel opens as an overlay,
 * so choosing a suggestion never moves the composer or the greeting.
 */
export function ComposerDock({
  composer,
  suggestions,
  mobileExtra,
  fade = false,
  className,
}: {
  composer: React.ReactNode
  suggestions?: React.ReactNode
  /** Community images or saved models shown above the pills on phones. */
  mobileExtra?: React.ReactNode
  /** Soften the conversation boundary above an active composer. */
  fade?: boolean
  className?: string
}) {
  return (
    <div
      className={cn(
        "relative mx-auto flex w-full min-w-0 flex-col px-3 md:px-6",
        COMPOSER_MAX_WIDTH,
        className
      )}
    >
      {fade && (
        <div
          aria-hidden
          className="from-background pointer-events-none absolute inset-x-0 bottom-full h-6 bg-gradient-to-t to-transparent"
        />
      )}
      {mobileExtra && (
        <div className="order-0 mb-1 md:hidden">{mobileExtra}</div>
      )}
      {suggestions && (
        <div className="order-1 mb-2 max-md:in-data-[keyboard=open]:hidden md:order-2 md:mt-3 md:mb-0">
          <div className="relative h-8 w-full md:h-9">
            <div className="absolute inset-x-0 bottom-0 md:top-0 md:bottom-auto">
              {suggestions}
            </div>
          </div>
        </div>
      )}
      <div className="order-2 min-w-0 md:order-1">{composer}</div>
    </div>
  )
}
