"use client"

import { ORLON_ATTACHMENT_LIMIT } from "@/lib/orlon/attachments"
import { EASE_STANDARD } from "@/lib/motion"
import { FileUp } from "lucide-react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"

const hasFiles = (event: DragEvent) =>
  Array.from(event.dataTransfer?.types ?? []).includes("Files")

/**
 * Drop files anywhere on the page, not only on the composer. While files are
 * dragged over the window a quiet overlay says where they will go; a drop
 * hands them to the composer's own checks (count, type, size). Dropping on
 * the composer itself is left to the composer, so nothing is added twice.
 */
export function PageDropZone({
  onFiles,
  disabled = false,
}: {
  onFiles: (files: File[]) => void
  disabled?: boolean
}) {
  const [active, setActive] = useState(false)
  const depth = useRef(0)
  const reduce = useReducedMotion()
  const onFilesRef = useRef(onFiles)
  useEffect(() => {
    onFilesRef.current = onFiles
  }, [onFiles])

  useEffect(() => {
    if (disabled) return
    const enter = (event: DragEvent) => {
      if (!hasFiles(event)) return
      event.preventDefault()
      depth.current += 1
      setActive(true)
    }
    const over = (event: DragEvent) => {
      if (!hasFiles(event)) return
      // Without this the browser opens the file in place of the app.
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy"
    }
    const leave = (event: DragEvent) => {
      if (!hasFiles(event)) return
      depth.current = Math.max(0, depth.current - 1)
      if (depth.current === 0) setActive(false)
    }
    const drop = (event: DragEvent) => {
      if (!hasFiles(event)) return
      event.preventDefault()
      depth.current = 0
      setActive(false)
      // The composer handles drops on itself.
      if ((event.target as HTMLElement | null)?.closest("[data-composer-drop]")) return
      const files = Array.from(event.dataTransfer?.files ?? [])
      if (files.length) onFilesRef.current(files)
    }
    window.addEventListener("dragenter", enter)
    window.addEventListener("dragover", over)
    window.addEventListener("dragleave", leave)
    window.addEventListener("drop", drop)
    return () => {
      window.removeEventListener("dragenter", enter)
      window.removeEventListener("dragover", over)
      window.removeEventListener("dragleave", leave)
      window.removeEventListener("drop", drop)
    }
  }, [disabled])

  if (typeof document === "undefined") return null
  return createPortal(
    <AnimatePresence>
      {active && (
        <motion.div
          key="page-drop"
          aria-hidden
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0 : 0.16, ease: EASE_STANDARD }}
          className="bg-background/75 pointer-events-none fixed inset-0 z-(--z-overlay) grid place-items-center p-6 backdrop-blur-[3px]"
        >
          <motion.div
            initial={reduce ? false : { scale: 0.96, y: 6 }}
            animate={{ scale: 1, y: 0 }}
            transition={{ duration: 0.22, ease: EASE_STANDARD }}
            className="border-foreground/25 bg-card/90 flex w-full max-w-md flex-col items-center gap-3 rounded-[28px] border-2 border-dashed px-8 py-12 text-center"
          >
            <span className="bg-foreground text-background grid size-12 place-items-center rounded-2xl">
              <FileUp className="size-6" strokeWidth={1.8} />
            </span>
            <p className="text-foreground text-lg font-medium">Drop to attach</p>
            <p className="text-muted-foreground text-sm">
              Images, PDFs, docs and code, up to {ORLON_ATTACHMENT_LIMIT} per message
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  )
}
