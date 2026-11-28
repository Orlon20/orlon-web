"use client"

import { useDelayedLoading } from "@/app/hooks/use-delayed-loading"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { toast } from "@/components/ui/toast"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { EASE_STANDARD } from "@/lib/motion"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import {
  displayName,
  galleryApi,
  GalleryError,
  imageUrl,
  relativeDate,
  thumbUrl,
  type GalleryItem,
  type GalleryPage,
  type GallerySort,
} from "@/lib/orlon/gallery"
import { cn } from "@/lib/utils"
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query"
import {
  BadgeCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Ellipsis,
  ExternalLink,
  Heart,
  Sparkles,
  X,
} from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import { useRouter } from "next/navigation"
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"

const SORTS: { id: GallerySort; label: string }[] = [
  { id: "latest", label: "Latest" },
  { id: "popular", label: "Popular" },
]

const ICON = { className: "size-4", strokeWidth: 1.8 } as const

function initialsOf(name: string) {
  const words = name
    .trim()
    .split(/[\s._-]+/)
    .filter(Boolean)
  return ((words[0]?.[0] || "?") + (words[1]?.[0] || "")).toUpperCase()
}

function Author({
  item,
  className,
  size = "sm",
}: {
  item: GalleryItem
  className?: string
  size?: "sm" | "md"
}) {
  const name = displayName(item)
  return (
    <span className={cn("flex min-w-0 items-center gap-2", className)}>
      <Avatar className={size === "md" ? "size-6" : "size-5"}>
        {item.authorImage && <AvatarImage src={item.authorImage} alt="" />}
        <AvatarFallback
          className={cn(
            "bg-muted font-medium",
            size === "md" ? "text-[10px]" : "text-[9px]"
          )}
        >
          {initialsOf(name)}
        </AvatarFallback>
      </Avatar>
      <span className="truncate">{name}</span>
      {item.authorVerified && (
        <BadgeCheck
          className="text-info size-3.5 shrink-0"
          strokeWidth={2}
          aria-label="Verified creator"
        />
      )}
    </span>
  )
}

/** Hearts update in place (optimistically) in every loaded page. */
function useHeart() {
  const queryClient = useQueryClient()
  const { account } = useOrlonAccount()
  const signedIn = account.state === "signedIn"

  const patch = useCallback(
    (id: string, change: Partial<GalleryItem>) => {
      queryClient.setQueriesData<InfiniteData<GalleryPage>>(
        { queryKey: ["gallery"] },
        (data) =>
          data && {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              items: page.items.map((item) =>
                item.id === id ? { ...item, ...change } : item
              ),
            })),
          }
      )
    },
    [queryClient]
  )

  return useCallback(
    async (item: GalleryItem) => {
      if (!signedIn) {
        toast({ title: "Sign in to heart images.", status: "info" })
        return
      }
      const hearted = !item.hearted
      patch(item.id, {
        hearted,
        hearts: Math.max(0, item.hearts + (hearted ? 1 : -1)),
      })
      try {
        const saved = await galleryApi.heart(item.id, hearted)
        patch(item.id, saved)
      } catch (error) {
        patch(item.id, { hearted: item.hearted, hearts: item.hearts })
        toast({
          title: error instanceof Error ? error.message : "Couldn't save that.",
          status: "error",
        })
      }
    },
    [signedIn, patch]
  )
}

function HeartButton({
  item,
  onHeart,
  className,
  overlay = false,
}: {
  item: GalleryItem
  onHeart: (item: GalleryItem) => void
  className?: string
  overlay?: boolean
}) {
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation()
        onHeart(item)
      }}
      aria-pressed={item.hearted}
      aria-label={item.hearted ? "Remove heart" : "Heart this image"}
      className={cn(
        "focus-visible:ring-ring inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium tabular-nums outline-none focus-visible:ring-[3px]",
        "ease-standard transition-[background-color,color,scale] duration-(--duration-hover) active:scale-95",
        overlay
          ? "bg-black/45 text-white backdrop-blur-md hover:bg-black/60"
          : "bg-muted hover:bg-accent text-foreground",
        className
      )}
    >
      <motion.span
        key={item.hearted ? "on" : "off"}
        initial={{ scale: item.hearted ? 0.6 : 1 }}
        animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 600, damping: 18 }}
        className="grid place-items-center"
      >
        <Heart
          className={cn(
            "size-3.5",
            item.hearted && "fill-destructive text-destructive"
          )}
          strokeWidth={2}
        />
      </motion.span>
      {item.hearts}
    </button>
  )
}

function GalleryCard({
  item,
  index,
  onOpen,
  onHeart,
}: {
  item: GalleryItem
  index: number
  onOpen: () => void
  onHeart: (item: GalleryItem) => void
}) {
  const [loaded, setLoaded] = useState(false)
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.36,
        ease: EASE_STANDARD,
        delay: Math.min(index % 20, 12) * 0.03,
      }}
      className="group/card relative mb-2.5 break-inside-avoid"
    >
      <button
        type="button"
        onClick={onOpen}
        className="bg-muted focus-visible:ring-ring relative block w-full overflow-hidden rounded-xl text-left outline-none focus-visible:ring-[3px]"
        aria-label={`${item.title}, by ${displayName(item)}`}
      >
        {/* Holds a square until the image arrives so columns don't jump. */}
        {!loaded && (
          <span className="block aspect-square w-full animate-pulse" />
        )}
        {/* eslint-disable-next-line @next/next/no-img-element -- proxied gallery media */}
        <img
          src={thumbUrl(item.id)}
          alt=""
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          className={cn(
            "ease-standard block w-full transition-[opacity,scale] duration-500 group-hover/card:scale-[1.03] motion-reduce:group-hover/card:scale-100",
            loaded ? "opacity-100" : "absolute inset-0 opacity-0"
          )}
        />
        <span className="ease-standard pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-1.5 bg-gradient-to-t from-black/75 via-black/35 to-transparent p-3 pt-10 text-white opacity-0 transition-opacity duration-(--duration-select) group-focus-within/card:opacity-100 group-hover/card:opacity-100">
          <span className="line-clamp-2 text-[13px] leading-5 font-medium">
            {item.title}
          </span>
          <Author item={item} className="text-xs text-white/85" />
        </span>
      </button>
      <HeartButton
        item={item}
        onHeart={onHeart}
        overlay
        className={cn(
          "absolute top-2 right-2",
          !item.hearted &&
            "[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within/card:opacity-100 [@media(hover:hover)]:group-hover/card:opacity-100"
        )}
      />
    </motion.div>
  )
}

function SortToggle({
  value,
  onChange,
}: {
  value: GallerySort
  onChange: (sort: GallerySort) => void
}) {
  return (
    <div
      role="tablist"
      aria-label="Order"
      className="bg-muted/60 relative isolate inline-flex rounded-full p-0.5"
    >
      {SORTS.map((sort) => {
        const selected = value === sort.id
        return (
          <button
            key={sort.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(sort.id)}
            className={cn(
              "focus-visible:ring-ring relative h-8 rounded-full px-3.5 text-sm transition-colors duration-(--duration-select) outline-none focus-visible:ring-[3px]",
              selected
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {selected && (
              <motion.span
                layoutId="gallery-sort"
                aria-hidden
                className="bg-background dark:bg-selected absolute inset-0 -z-10 rounded-full shadow-[0_1px_2px_rgb(0_0_0/0.08)] dark:shadow-none"
                transition={{ type: "spring", stiffness: 520, damping: 40 }}
              />
            )}
            {sort.label}
          </button>
        )
      })}
    </div>
  )
}

async function copyImage(id: string) {
  // Hand the clipboard a promise so the click's user gesture survives the fetch (Safari).
  const png = (async () => {
    const response = await fetch(imageUrl(id))
    if (!response.ok) throw new Error("The image couldn't load.")
    const bitmap = await createImageBitmap(await response.blob())
    const canvas = document.createElement("canvas")
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0)
    bitmap.close()
    return new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("Couldn't copy."))),
        "image/png"
      )
    )
  })()
  await navigator.clipboard.write([new ClipboardItem({ "image/png": png })])
}

function CopyButton({ id }: { id: string }) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Copy image"
          className="text-muted-foreground hover:text-foreground size-8 rounded-full"
          onClick={async () => {
            try {
              await copyImage(id)
              setCopied(true)
              window.clearTimeout(timer.current)
              timer.current = window.setTimeout(() => setCopied(false), 1500)
            } catch {
              toast({ title: "Couldn't copy that image.", status: "error" })
            }
          }}
        >
          <AnimatePresence initial={false} mode="wait">
            <motion.span
              key={copied ? "done" : "copy"}
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.6 }}
              transition={{ duration: 0.12, ease: EASE_STANDARD }}
              className="grid place-items-center"
            >
              {copied ? (
                <Check className="text-success size-4" strokeWidth={2} />
              ) : (
                <Copy className="size-4" strokeWidth={1.8} />
              )}
            </motion.span>
          </AnimatePresence>
        </Button>
      </TooltipTrigger>
      <TooltipContent>{copied ? "Copied" : "Copy image"}</TooltipContent>
    </Tooltip>
  )
}

function Viewer({
  items,
  index,
  onIndex,
  onClose,
  onHeart,
  onRemix,
}: {
  items: GalleryItem[]
  index: number | null
  onIndex: (index: number) => void
  onClose: () => void
  onHeart: (item: GalleryItem) => void
  onRemix: (item: GalleryItem) => void
}) {
  const item = index === null ? null : items[index]
  const [direction, setDirection] = useState(0)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [clamped, setClamped] = useState(false)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const expanded = item !== null && expandedId === item.id
  const go = useCallback(
    (step: number) => {
      if (index === null) return
      const next = index + step
      if (next < 0 || next >= items.length) return
      setDirection(step)
      onIndex(next)
    },
    [index, items.length, onIndex]
  )

  // The prompt is clamped to two lines; measure whether it actually overflows.
  useLayoutEffect(() => {
    const el = titleRef.current
    if (!el) return
    const measure = () => setClamped(el.scrollHeight > el.clientHeight + 1)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [item?.id, expanded])

  return (
    <Dialog open={item !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        hasCloseButton={false}
        className="flex h-dvh max-h-none w-full max-w-none flex-col gap-0 overflow-hidden rounded-none border-0 p-0 sm:max-w-none md:h-auto md:max-h-[92dvh] md:w-[calc(100vw-1.5rem)] md:max-w-[1000px] md:flex-row md:rounded-2xl md:border"
        onKeyDown={(event) => {
          if (event.key === "ArrowRight") go(1)
          if (event.key === "ArrowLeft") go(-1)
        }}
      >
        {item && (
          <>
            <div className="relative flex min-h-0 flex-1 overflow-hidden bg-black md:min-h-[min(70dvh,640px)]">
              <div className="absolute inset-3 flex items-center justify-center md:inset-6">
                <AnimatePresence
                  initial={false}
                  custom={direction}
                  mode="popLayout"
                >
                  <motion.img
                    key={item.id}
                    src={imageUrl(item.id)}
                    alt={item.title}
                    draggable={false}
                    custom={direction}
                    initial={{ opacity: 0, x: direction * 24 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: direction * -24 }}
                    transition={{ duration: 0.22, ease: EASE_STANDARD }}
                    drag="x"
                    dragConstraints={{ left: 0, right: 0 }}
                    dragElastic={0.2}
                    onDragEnd={(_, { offset, velocity }) => {
                      if (offset.x < -60 || velocity.x < -400) go(1)
                      else if (offset.x > 60 || velocity.x > 400) go(-1)
                    }}
                    className="max-h-full max-w-full touch-pan-y rounded-xl object-contain select-none md:max-h-full"
                  />
                </AnimatePresence>
              </div>
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                transition={{ type: "spring", stiffness: 600, damping: 30 }}
                onClick={onClose}
                aria-label="Close"
                className="absolute top-[max(0.75rem,env(safe-area-inset-top))] right-3 z-10 grid size-8 place-items-center rounded-full bg-black/50 text-white ring-1 ring-white/10 backdrop-blur-md transition-colors hover:bg-black/70 md:top-3"
              >
                <X className="size-4" strokeWidth={2} />
              </motion.button>
              {index !== null && index > 0 && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  transition={{ type: "spring", stiffness: 600, damping: 30 }}
                  onClick={() => go(-1)}
                  aria-label="Previous image"
                  className="absolute top-1/2 left-3 z-10 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-white ring-1 ring-white/10 backdrop-blur-md transition-colors hover:bg-black/70"
                >
                  <ChevronLeft className="size-4" strokeWidth={2} />
                </motion.button>
              )}
              {index !== null && index < items.length - 1 && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  transition={{ type: "spring", stiffness: 600, damping: 30 }}
                  onClick={() => go(1)}
                  aria-label="Next image"
                  className="absolute top-1/2 right-3 z-10 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-white ring-1 ring-white/10 backdrop-blur-md transition-colors hover:bg-black/70"
                >
                  <ChevronRight className="size-4" strokeWidth={2} />
                </motion.button>
              )}
            </div>
            <div className="flex max-h-[42dvh] shrink-0 flex-col gap-3 overflow-y-auto overscroll-contain px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] md:max-h-none md:w-[300px] md:gap-4 md:overflow-visible md:p-5">
              <Author
                item={item}
                size="md"
                className="text-[13px] font-medium"
              />
              <motion.div
                layout
                transition={{ duration: 0.2, ease: EASE_STANDARD }}
                className="flex flex-col items-start gap-1"
              >
                <DialogTitle
                  ref={titleRef}
                  className={cn(
                    "text-[15px] leading-5 font-medium break-words",
                    !expanded && "line-clamp-2"
                  )}
                >
                  {item.title}
                </DialogTitle>
                {(clamped || expanded) && (
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => setExpandedId(expanded ? null : item.id)}
                    className="text-muted-foreground hover:text-foreground focus-visible:ring-ring rounded-lg text-xs font-medium outline-none focus-visible:ring-[3px]"
                  >
                    {expanded ? "Show less" : "Show more"}
                  </button>
                )}
                <DialogDescription className="text-muted-foreground text-[11px]">
                  {relativeDate(item.created)}
                </DialogDescription>
              </motion.div>
              <div className="flex items-center gap-1.5 md:mt-auto">
                <HeartButton item={item} onHeart={onHeart} />
                <Button
                  size="sm"
                  className="h-8 gap-1.5 rounded-full px-3 text-xs"
                  onClick={() => onRemix(item)}
                >
                  <Sparkles {...ICON} className="size-3.5" />
                  Remix
                </Button>
                <CopyButton id={item.id} />
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="More actions"
                      className="text-muted-foreground hover:text-foreground size-8 rounded-full"
                    >
                      <Ellipsis className="size-4" strokeWidth={1.8} />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="min-w-40">
                    <DropdownMenuItem asChild>
                      <a
                        href={imageUrl(item.id)}
                        download={`orlon-${item.id.slice(0, 8)}`}
                      >
                        <Download {...ICON} className="size-4" />
                        Download
                      </a>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <a
                        href={imageUrl(item.id)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <ExternalLink {...ICON} className="size-4" />
                        Full size
                      </a>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function Skeletons() {
  const heights = [220, 160, 280, 190, 240, 170, 260, 200]
  return (
    <div
      className="columns-2 gap-2.5 @2xl/gallery:columns-3 @4xl/gallery:columns-4"
      aria-busy="true"
    >
      {heights.map((h, i) => (
        <div
          key={i}
          className="bg-muted mb-2.5 animate-pulse break-inside-avoid rounded-xl"
          style={{ height: h }}
        />
      ))}
    </div>
  )
}

function Message({ title, body }: { title: string; body?: string }) {
  return (
    <div className="flex flex-col items-center py-20 text-center">
      <p className="text-sm font-medium">{title}</p>
      {body && (
        <p className="text-muted-foreground mt-1 max-w-sm text-sm">{body}</p>
      )}
    </div>
  )
}

export function GalleryView() {
  const [sort, setSort] = useState<GallerySort>("latest")
  const [open, setOpen] = useState<number | null>(null)
  const onHeart = useHeart()
  const router = useRouter()
  const sentinel = useRef<HTMLDivElement>(null)

  const feed = useInfiniteQuery<GalleryPage, GalleryError>({
    queryKey: ["gallery", sort],
    queryFn: ({ pageParam }) =>
      galleryApi.page(sort, pageParam as string | null),
    initialPageParam: null,
    getNextPageParam: (last) => last.cursor ?? undefined,
    staleTime: 60_000,
  })
  const spotlight = useQuery({
    queryKey: ["gallery-spotlight"],
    queryFn: galleryApi.spotlight,
    staleTime: 10 * 60_000,
    retry: false,
  })

  const items = useMemo(() => {
    // A post can appear on two pages if the feed moves while scrolling.
    const seen = new Set<string>()
    return (feed.data?.pages.flatMap((p) => p.items) ?? []).filter((item) =>
      seen.has(item.id) ? false : (seen.add(item.id), true)
    )
  }, [feed.data])
  const showSkeleton = useDelayedLoading(feed.isLoading && !feed.data)
  const closed = feed.data?.pages[0]?.closed
  const pick = spotlight.data?.item ?? null

  // Load the next page before the reader reaches the end.
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = feed
  useEffect(() => {
    const el = sentinel.current
    if (!el || !hasNextPage) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !isFetchingNextPage)
          void fetchNextPage()
      },
      { rootMargin: "800px 0px" }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage])

  return (
    <div className="@container/gallery mx-auto w-full max-w-[1080px] px-4 pb-16 md:px-6">
      {/* Backs the floating header, like Discover. */}
      <div
        aria-hidden
        className="bg-background pointer-events-none sticky top-0 z-30 -mx-4 h-[calc(var(--spacing-app-header)+env(safe-area-inset-top)+0.25rem)] mask-b-from-60% md:-mx-6 md:h-8"
      />

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl leading-7 font-medium tracking-tight">
            Community images
          </h1>
          <p className="text-muted-foreground text-[13px] leading-5">
            Images people made with Orlon and chose to share.
          </p>
        </div>
        <SortToggle
          value={sort}
          onChange={(next) => {
            setOpen(null)
            setSort(next)
          }}
        />
      </div>

      {pick && (
        <motion.button
          type="button"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, ease: EASE_STANDARD }}
          onClick={() => {
            const at = items.findIndex((i) => i.id === pick.id)
            if (at >= 0) setOpen(at)
            else window.open(imageUrl(pick.id), "_blank", "noreferrer")
          }}
          className="group/pick bg-card border-border/60 hover:bg-accent/40 focus-visible:ring-ring mt-5 flex w-full items-center gap-4 overflow-hidden rounded-2xl border p-2 text-left transition-colors outline-none focus-visible:ring-[3px]"
        >
          <span className="relative size-24 shrink-0 overflow-hidden rounded-xl sm:size-28">
            {/* eslint-disable-next-line @next/next/no-img-element -- proxied gallery media */}
            <img
              src={thumbUrl(pick.id)}
              alt=""
              className="ease-standard size-full object-cover transition-transform duration-500 group-hover/pick:scale-105"
            />
          </span>
          <span className="flex min-w-0 flex-col gap-1.5 pr-3">
            <span className="text-muted-foreground text-xs font-medium">
              Today&apos;s pick
            </span>
            <span className="line-clamp-2 text-sm font-medium">
              {pick.title}
            </span>
            <Author item={pick} className="text-muted-foreground text-xs" />
          </span>
        </motion.button>
      )}

      <div className="mt-5" aria-live="polite">
        {feed.isLoading && !feed.data ? (
          showSkeleton ? (
            <Skeletons />
          ) : (
            <div className="min-h-[320px]" aria-busy="true" />
          )
        ) : feed.isError ? (
          <Message
            title="The gallery couldn't load"
            body={feed.error.message}
          />
        ) : closed ? (
          <Message
            title="The gallery is taking a short break"
            body="Check back soon."
          />
        ) : items.length === 0 ? (
          <Message
            title="Nothing here yet"
            body="Images people share from Orlon will show up here."
          />
        ) : (
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={sort}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="columns-2 gap-2.5 @2xl/gallery:columns-3 @4xl/gallery:columns-4"
            >
              {items.map((item, i) => (
                <GalleryCard
                  key={item.id}
                  item={item}
                  index={i}
                  onOpen={() => setOpen(i)}
                  onHeart={onHeart}
                />
              ))}
            </motion.div>
          </AnimatePresence>
        )}
        <div ref={sentinel} aria-hidden className="h-px" />
        {isFetchingNextPage && (
          <p className="text-muted-foreground py-6 text-center text-xs">
            Loading more…
          </p>
        )}
      </div>

      <Viewer
        items={items}
        index={open}
        onIndex={setOpen}
        onClose={() => setOpen(null)}
        onHeart={onHeart}
        onRemix={(item) =>
          router.push(`/create/image?remix=${encodeURIComponent(item.id)}`)
        }
      />
    </div>
  )
}
