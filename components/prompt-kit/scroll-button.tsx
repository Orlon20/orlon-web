"use client"

import { Button } from "@/components/ui/button"
import { ArrowDownIcon } from "@phosphor-icons/react"
import { AnimatePresence, motion } from "motion/react"
import { useEffect } from "react"
import { useStickToBottomContext } from "use-stick-to-bottom"

export type ScrollToBottomState = {
  isAtBottom: boolean
  scrollToBottom: () => void
}

/**
 * Renders inside the stick-to-bottom container and lifts its scroll state out,
 * so the button can sit above the composer instead of inside the scroller.
 */
function ScrollStateReporter({
  onChange,
}: {
  onChange: (state: ScrollToBottomState | null) => void
}) {
  const { isAtBottom, scrollToBottom } = useStickToBottomContext()

  useEffect(() => {
    onChange({ isAtBottom, scrollToBottom })
  }, [onChange, isAtBottom, scrollToBottom])

  useEffect(() => () => onChange(null), [onChange])

  return null
}

const ENTER_EASE = [0.22, 1, 0.36, 1] as const
const EXIT_EASE = [0.4, 0, 1, 1] as const

type ScrollButtonProps = {
  visible: boolean
  onClick: () => void
}

/**
 * Floating jump-to-latest control. The parent positions it relative to the
 * composer; `bottom-full` keeps it clear of the input at any height. It stays
 * a plain arrow while generating: the status line carries the animation, so
 * there is never a second spinner.
 */
function ScrollButton({ visible, onClick }: ScrollButtonProps) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-full z-(--z-nav) flex justify-center pb-2.5">
      <AnimatePresence>
        {visible && (
          <motion.div
            key="scroll-to-bottom"
            className="pointer-events-auto"
            initial={{ opacity: 0, y: 8, scale: 0.92 }}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
              transition: { duration: 0.2, ease: ENTER_EASE },
            }}
            exit={{
              opacity: 0,
              y: 8,
              scale: 0.92,
              transition: { duration: 0.15, ease: EXIT_EASE },
            }}
          >
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Scroll to bottom"
              className="bg-popover/90 border-black/[0.08] text-foreground/85 hover:bg-accent hover:text-foreground focus-visible:ring-ring size-8.5 rounded-full shadow-[0_6px_18px_rgba(0,0,0,0.2)] backdrop-blur-xl transition-[background-color,color,transform] outline-none hover:scale-105 focus-visible:ring-[3px] active:scale-95 pointer-coarse:size-11 dark:border-white/[0.12] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.08),0_8px_24px_-4px_rgba(0,0,0,0.65)]"
              onClick={onClick}
            >
              <ArrowDownIcon className="size-4" />
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export { ScrollButton, ScrollStateReporter }
