"use client"

import { useKeyShortcut } from "@/app/hooks/use-key-shortcut"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { shortcutLabel } from "@/lib/shortcuts"
import { useEffect, useState } from "react"

const SHORTCUTS: Array<{ label: string; keys: string[] }> = [
  { label: "New chat", keys: ["mod", "shift", "U"] },
  { label: "Switch model", keys: ["mod", "shift", "P"] },
  { label: "Search chats", keys: ["mod", "K"] },
  { label: "Find in conversation", keys: ["mod", "shift", "F"] },
  { label: "Toggle sidebar", keys: ["mod", "B"] },
  { label: "Copy last response", keys: ["mod", "shift", "C"] },
  { label: "Focus composer", keys: ["shift", "Esc"] },
  { label: "Edit your last message (empty composer)", keys: ["↑"] },
  { label: "Stop the reply", keys: ["Esc"] },
  { label: "Keyboard shortcuts", keys: ["mod", "/"] },
]

export const OPEN_SHORTCUTS_EVENT = "orlon:open-shortcuts"

export function ShortcutsDialog() {
  const [open, setOpen] = useState(false)

  useKeyShortcut(
    (e) => (e.metaKey || e.ctrlKey) && e.key === "/",
    () => setOpen((prev) => !prev)
  )

  // Settings > Help opens the same list.
  useEffect(() => {
    const show = () => setOpen(true)
    window.addEventListener(OPEN_SHORTCUTS_EVENT, show)
    return () => window.removeEventListener(OPEN_SHORTCUTS_EVENT, show)
  }, [])

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>
            Quick navigation and actions across Orlon.
          </DialogDescription>
        </DialogHeader>
        <div className="divide-border/50 divide-y pt-1">
          {SHORTCUTS.map((item) => (
            <div
              key={item.label}
              className="flex items-center justify-between gap-4 py-2.5 text-sm first:pt-1 last:pb-0"
            >
              <span className="text-foreground/90">{item.label}</span>
              <kbd className="border-border/70 bg-muted/60 text-muted-foreground inline-flex min-w-6 items-center justify-center rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium">
                {shortcutLabel(item.keys)}
              </kbd>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
