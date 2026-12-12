"use client"

import { EMPTY_PRIMARY, EmptyState } from "@/app/components/layout/empty-state"
import { useBreakpoint } from "@/app/hooks/use-breakpoint"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer"
import { toast } from "@/components/ui/toast"
import { create3dApi, type Create3DError } from "@/lib/create3d/api"
import type { Library, SavedModel } from "@/lib/create3d/types"
import { EASE_STANDARD } from "@/lib/motion"
import { cn } from "@/lib/utils"
import { useQueryClient, type QueryKey, type UseQueryResult } from "@tanstack/react-query"
import { Box, Loader2, Plus, Trash2 } from "lucide-react"
import { motion } from "motion/react"
import { useState } from "react"

function dateOf(value: string) {
  const d = new Date(value)
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString(undefined, { month: "short", day: "numeric" })
}

function ModelCard({
  item,
  index,
  current,
  onOpen,
  onDelete,
}: {
  item: SavedModel
  index: number
  current: boolean
  onOpen: () => Promise<void>
  onDelete: () => void
}) {
  const [opening, setOpening] = useState(false)
  const [broken, setBroken] = useState(false)
  return (
    <motion.li
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.28,
        ease: EASE_STANDARD,
        delay: Math.min(index, 12) * 0.025,
      }}
      className="group/card relative"
    >
      <button
        type="button"
        onClick={async () => {
          setOpening(true)
          await onOpen()
          setOpening(false)
        }}
        aria-busy={opening || undefined}
        aria-label={`Open ${item.name}`}
        className={cn(
          "bg-card border-border/60 hover:border-border focus-visible:ring-ring ease-standard flex w-full flex-col overflow-hidden rounded-xl border text-left transition-[border-color,translate] duration-(--duration-hover) outline-none hover:-translate-y-0.5 focus-visible:ring-[3px]",
          current && "border-ring/50"
        )}
      >
        <span className="bg-muted/50 dark:bg-muted/30 relative grid aspect-square place-items-center overflow-hidden">
          {item.thumb && !broken ? (
            // eslint-disable-next-line @next/next/no-img-element -- a stored data URL
            <img
              src={item.thumb}
              alt=""
              loading="lazy"
              onError={() => setBroken(true)}
              className="ease-standard size-full object-cover transition-transform duration-500 group-hover/card:scale-[1.04]"
            />
          ) : (
            <Box className="text-muted-icon size-8" strokeWidth={1.4} />
          )}
          {opening && (
            <span className="bg-background/50 absolute inset-0 grid place-items-center backdrop-blur-sm">
              <Loader2 className="size-5 animate-spin" strokeWidth={2} />
            </span>
          )}
        </span>
        <span className="flex flex-col gap-0.5 px-2.5 py-2">
          <span className="truncate text-[13px] font-medium">{item.name}</span>
          <span className="text-muted-foreground text-[11px]">
            {dateOf(item.created_at)}
          </span>
        </span>
      </button>
      <button
        type="button"
        onClick={onDelete}
        aria-label={`Delete ${item.name}`}
        className="bg-background/85 border-border/70 text-muted-foreground hover:text-destructive focus-visible:ring-ring absolute top-2 right-2 grid size-7 place-items-center rounded-full border backdrop-blur-sm transition-[opacity,color] outline-none focus-visible:ring-[3px] pointer-coarse:size-11 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within/card:opacity-100 [@media(hover:hover)]:group-hover/card:opacity-100"
      >
        <Trash2 className="size-3.5" strokeWidth={1.8} />
      </button>
    </motion.li>
  )
}

const GRID = {
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-3",
  4: "sm:grid-cols-3 md:grid-cols-4",
} as const
const WIDTH = {
  2: "sm:max-w-[460px]",
  3: "sm:max-w-[640px]",
  4: "sm:max-w-[800px]",
} as const

export function LibraryDialog({
  open,
  onOpenChange,
  library,
  libraryKey,
  onOpen,
  currentId,
  onDeleted,
  onNew,
}: {
  onNew: () => void
  open: boolean
  onOpenChange: (open: boolean) => void
  library: UseQueryResult<Library, Create3DError>
  /** The account-scoped cache key of `library`, for optimistic updates. */
  libraryKey: QueryKey
  onOpen: (id: string) => Promise<void>
  currentId: string | null
  onDeleted: (id: string) => void
}) {
  const isMobile = useBreakpoint(768)
  const queryClient = useQueryClient()
  // The dialog fits its grid: a few models get a compact window, not a
  // wide one with empty space beside them. The New tile counts as one.
  const [deleting, setDeleting] = useState<SavedModel | null>(null)
  const models = library.data?.models ?? []
  const left = library.data?.left
  const cols = Math.min(4, Math.max(2, models.length + 1)) as 2 | 3 | 4

  const remove = async () => {
    const item = deleting
    setDeleting(null)
    if (!item) return
    const previous = queryClient.getQueryData<Library>(libraryKey)
    queryClient.setQueryData<Library>(libraryKey, (old) =>
      old ? { ...old, models: old.models.filter((m) => m.id !== item.id) } : old
    )
    try {
      await create3dApi.remove(item.id)
      onDeleted(item.id)
    } catch (error) {
      queryClient.setQueryData(libraryKey, previous)
      toast({
        title: error instanceof Error ? error.message : "Couldn't delete that.",
        status: "error",
      })
    }
  }

  const body = (
    <div className="min-h-0 overflow-y-auto px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] md:px-5 md:pb-5">
      {library.isLoading ? (
        <ul
          className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4"
          aria-busy
        >
          {Array.from({ length: 8 }, (_, i) => (
            <li
              key={i}
              className="bg-muted/60 skeleton-in aspect-[4/5] rounded-xl"
            />
          ))}
        </ul>
      ) : library.isError ? (
        <p className="text-muted-foreground py-12 text-center text-sm">
          {library.error.message}
        </p>
      ) : models.length === 0 ? (
        <EmptyState
          headingLevel={2}
          className="py-10"
          icon={<Box strokeWidth={1.6} />}
          title="No models yet"
          description="Everything you build is saved here, ready to reopen and keep editing."
        >
          <button type="button" className={EMPTY_PRIMARY} onClick={onNew}>
            <Plus className="size-4" strokeWidth={1.8} />
            Build your first model
          </button>
        </EmptyState>
      ) : (
        <ul className={cn("grid grid-cols-2 gap-2.5", GRID[cols])}>
          <motion.li
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: EASE_STANDARD }}
          >
            <button
              type="button"
              onClick={onNew}
              className="group/new border-foreground/25 hover:border-foreground/40 hover:bg-foreground/[0.03] focus-visible:ring-ring ease-standard flex size-full min-h-40 flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed text-sm transition-[background-color,border-color] duration-(--duration-hover) outline-none focus-visible:ring-[3px]"
            >
              <span className="bg-foreground/[0.07] text-foreground/80 group-hover/new:bg-foreground/[0.12] ease-standard grid size-10 place-items-center rounded-full transition-[background-color,scale] duration-(--duration-hover) group-hover/new:scale-105">
                <Plus className="size-5" strokeWidth={1.8} />
              </span>
              <span className="text-foreground/85 group-hover/new:text-foreground">
                New model
              </span>
            </button>
          </motion.li>
          {models.map((item, i) => (
            <ModelCard
              key={item.id}
              item={item}
              index={i}
              current={item.id === currentId}
              onOpen={() => onOpen(item.id)}
              onDelete={() => setDeleting(item)}
            />
          ))}
        </ul>
      )}
    </div>
  )

  const subtitle =
    typeof left === "number"
      ? `${left} high quality build${left === 1 ? "" : "s"} left today`
      : "Everything you've built in 3D Creator."

  return (
    <>
      {isMobile ? (
        <Drawer open={open} onOpenChange={onOpenChange}>
          <DrawerContent className="max-h-[88dvh]">
            <DrawerHeader className="px-4 pt-2 pb-3 text-left">
              <DrawerTitle className="text-base font-medium">
                Your models
              </DrawerTitle>
              <DrawerDescription className="text-xs">
                {subtitle}
              </DrawerDescription>
            </DrawerHeader>
            {body}
          </DrawerContent>
        </Drawer>
      ) : (
        <Dialog open={open} onOpenChange={onOpenChange}>
          <DialogContent
            className={cn(
              "flex max-h-[80dvh] flex-col gap-0 p-0",
              library.isSuccess && models.length > 0
                ? WIDTH[cols]
                : "sm:max-w-[560px]"
            )}
          >
            <DialogHeader className="px-5 pt-5 pb-4">
              <DialogTitle className="text-base font-medium">
                Your models
              </DialogTitle>
              <DialogDescription className="text-xs">
                {subtitle}
              </DialogDescription>
            </DialogHeader>
            {body}
          </DialogContent>
        </Dialog>
      )}
      <AlertDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this model?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting?.name} will be deleted. This can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={remove}
              className="bg-destructive hover:bg-destructive/90 text-white"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
