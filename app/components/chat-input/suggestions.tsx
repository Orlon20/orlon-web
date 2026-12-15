"use client"

import { edgeMask, useScrollEdges } from "@/app/hooks/use-scroll-edges"
import { PromptSuggestion } from "@/components/prompt-kit/prompt-suggestion"
import { Button } from "@/components/ui/button"
import { rememberGreetingMode } from "@/lib/greetings"
import { TRANSITION_EXIT, TRANSITION_SUGGESTIONS } from "@/lib/motion"
import { pickSuggestions } from "@/lib/suggestions"
import { useChatLanguage } from "@/lib/user-preference-store/device-values"
import { cn } from "@/lib/utils"
import { Cube } from "@phosphor-icons/react"
import { AnimatePresence, motion } from "motion/react"
import Link from "next/link"
import React, { memo, useCallback, useMemo, useRef, useState } from "react"
import { SUGGESTIONS as SUGGESTIONS_CONFIG } from "../../../lib/config"

/** One category: its pill, the words it fills in, and its prompt pool. */
export type SuggestionGroup = {
  label: string
  highlight: string
  prompt: string
  items: readonly string[]
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>
}

type SuggestionsProps = {
  onValueChange: (value: string) => void
  onSuggestion: (suggestion: string) => void
  value?: string
  /** Defaults to chat's categories; 3D Creator passes its own. */
  config?: readonly SuggestionGroup[]
  showCreate3D?: boolean
  /** Extra classes for each pill, e.g. a page's own hover treatment. */
  pillClassName?: string
}

/**
 * The tint each pill's glyph takes on hover.
 *
 * Deliberately muted: these are small glyphs on a dark surface, so the colour
 * has to read at low chroma or it looks like a badge. Every pill has one, in a
 * hue that means something: emerald for Code (the same green as the Orlon Code
 * indicator), violet for images, blue for 3D, amber for writing, and teal for
 * research. They share a lightness so the row reads as one set rather than a
 * rainbow.
 */
const PILL_TINT: Record<string, string> = {
  Writing: "group-hover/pill:text-amber-300/90",
  Code: "group-hover/pill:text-emerald-400/90",
  Research: "group-hover/pill:text-teal-300/90",
  "Create image": "group-hover/pill:text-violet-400/90",
  "3D Studio": "group-hover/pill:text-blue-400/90",
}

const MotionPromptSuggestion = motion.create(PromptSuggestion)
const pillStyle = "orlon-suggestion-pill border-0 bg-(--chip) text-foreground/82 hover:text-foreground hover:bg-(--chip-hover) active:bg-(--chip-active) active:scale-[0.975] h-10 shrink-0 gap-1.5 rounded-full px-4 text-sm font-medium transition-[background-color,color,transform] duration-(--duration-hover) motion-reduce:transition-none md:h-9 md:text-[13px]"

export const Suggestions = memo(function Suggestions({
  onValueChange,
  onSuggestion,
  value,
  config = SUGGESTIONS_CONFIG,
  showCreate3D = false,
  pillClassName,
}: SuggestionsProps) {
  const { controls, language } = useChatLanguage()
  const categoryLabels = new Map([
    ["Writing", controls.writing], ["Code", controls.code],
    ["Research", controls.research], ["Create image", controls.image],
  ])
  const [activeCategory, setActiveCategory] = useState<string | null>(null)
  // Picked once per opening and kept stable while the user types or moves
  // through them with the keyboard.
  const [selection, setSelection] = useState<{ id: number; items: string[] }>({
    id: 0,
    items: [],
  })

  if (!value && activeCategory !== null) {
    setActiveCategory(null)
  }

  const activeCategoryData = config.find(
    (group) => group.label === activeCategory
  )

  const showCategorySuggestions =
    activeCategoryData && selection.items.length > 0

  const rowRef = useRef<HTMLDivElement>(null)
  const edges = useScrollEdges(rowRef, [Boolean(showCategorySuggestions)])

  const handleSuggestionClick = useCallback(
    (suggestion: string) => {
      setActiveCategory(null)
      onSuggestion(suggestion)
      onValueChange("")
    },
    [onSuggestion, onValueChange]
  )

  const handleCategoryClick = useCallback(
    (suggestion: SuggestionGroup) => {
      // Picked here, not inside the updater: updaters may run twice in
      // development, which would record the wrong "previously shown" set.
      const items = pickSuggestions(suggestion.label, suggestion.items)
      setSelection((previous) => ({ id: previous.id + 1, items }))
      setActiveCategory(suggestion.label)
      rememberGreetingMode(suggestion.label)
      onValueChange(suggestion.prompt)
    },
    [onValueChange]
  )

  const suggestionsGrid = useMemo(
    () => (
      <motion.div
        key="suggestions-grid"
        // Tight layouts scroll sideways: each edge fades only while more pills
        // sit past it, so nothing reads as clipped at rest or at the end.
        ref={rowRef}
        className="flex w-full max-w-full min-w-0 flex-nowrap justify-start gap-2 overflow-x-auto overscroll-x-contain px-2 [mask-image:var(--edge-mask)] [&::-webkit-scrollbar]:hidden md:mx-auto md:flex-wrap md:justify-center md:overflow-visible md:px-0 md:[mask-image:none]"
        initial="initial"
        animate="animate"
        exit="exit"
        variants={{
          initial: { opacity: 0, y: 4 },
          animate: { opacity: 1, y: 0 },
          exit: { opacity: 0, y: -4, transition: TRANSITION_EXIT },
        }}
        transition={TRANSITION_SUGGESTIONS}
        style={
          {
            scrollbarWidth: "none",
            "--edge-mask": edgeMask(edges, "1.75rem") ?? "none",
          } as React.CSSProperties
        }
      >
        {config.map((suggestion, index) => (
          <MotionPromptSuggestion
            key={suggestion.label}
            onClick={() => handleCategoryClick(suggestion)}
            className={cn("group/pill", pillStyle, pillClassName)}
            initial="initial"
            animate="animate"
            transition={{
              ...TRANSITION_SUGGESTIONS,
              delay: index * 0.02,
            }}
            variants={{
              initial: { opacity: 0, scale: 0.96 },
              animate: { opacity: 1, scale: 1 },
            }}
          >
            <suggestion.icon
              className={cn(
                "text-muted-icon ease-standard size-3.5 transition-colors duration-(--duration-hover)",
                PILL_TINT[suggestion.label]
              )}
              strokeWidth={1.8}
            />
            <span lang={language}>{categoryLabels.get(suggestion.label) ?? suggestion.label}</span>
          </MotionPromptSuggestion>
        ))}
        {showCreate3D && (
          <Button
            asChild
            variant="outline"
            size="lg"
            className={cn("group/pill", pillStyle)}
          >
            <Link href="/create/3d">
              <Cube
                aria-hidden
                className={cn(
                  "text-muted-icon ease-standard size-3.5 transition-colors duration-(--duration-hover)",
                  PILL_TINT["3D Studio"]
                )}
              />
              3D Studio
            </Link>
          </Button>
        )}
        <span aria-hidden className="w-1.5 shrink-0 md:hidden" />
      </motion.div>
    ),
    [handleCategoryClick, edges, config, pillClassName, showCreate3D]
  )

  const suggestionsList = useMemo(
    () => (
      <motion.div
        className="flex w-full flex-col space-y-1 px-2"
        key={`${activeCategoryData?.label}-${selection.id}`}
        initial="initial"
        animate="animate"
        exit="exit"
        variants={{
          initial: { opacity: 0, y: 4 },
          animate: { opacity: 1, y: 0 },
          exit: { opacity: 0, y: -4, transition: TRANSITION_EXIT },
        }}
        transition={TRANSITION_SUGGESTIONS}
      >
        {selection.items.map((suggestion: string, index: number) => (
          <MotionPromptSuggestion
            key={`${selection.id}-${suggestion}`}
            highlight={activeCategoryData?.highlight}
            type="button"
            onClick={() => handleSuggestionClick(suggestion)}
            className="block h-full text-left"
            initial="initial"
            animate="animate"
            variants={{
              initial: { opacity: 0, y: 4 },
              animate: { opacity: 1, y: 0 },
            }}
            transition={{
              ...TRANSITION_SUGGESTIONS,
              delay: index * 0.035,
            }}
          >
            {suggestion}
          </MotionPromptSuggestion>
        ))}
      </motion.div>
    ),
    [
      handleSuggestionClick,
      activeCategoryData?.highlight,
      activeCategoryData?.label,
      selection,
    ]
  )

  return (
    <AnimatePresence mode="wait">
      {showCategorySuggestions ? suggestionsList : suggestionsGrid}
    </AnimatePresence>
  )
})
