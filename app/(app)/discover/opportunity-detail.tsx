"use client"

import { useBreakpoint } from "@/app/hooks/use-breakpoint"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from "@/components/ui/drawer"
import { toast } from "@/components/ui/toast"
import { EASE_STANDARD } from "@/lib/motion"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import {
  dateLabel,
  discoverApi,
  DiscoverError,
  moneyInfo,
  placeLabel,
  type OpportunityDetail as Detail,
  type Opportunity,
} from "@/lib/orlon/discover"
import { cn } from "@/lib/utils"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  CalendarClock,
  CalendarDays,
  Check,
  Clock,
  Landmark,
  MapPin,
  MessageSquareText,
  PenLine,
  Trophy,
  Wallet,
} from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { AiExposureCard } from "./ai-exposure-card"
import { OrgLogo } from "./opportunity-card"

const ICON = { className: "size-4", strokeWidth: 1.8 } as const

function fmtDate(iso: string | null) {
  return iso
    ? new Date(iso).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : null
}

/** Facts only: what the listing states, nothing about the person. */
function factsFor(d: Opportunity) {
  return [
    `Title: ${d.title}`,
    d.organization && `Organization: ${d.organization}`,
    placeLabel(d) && `Location: ${placeLabel(d)}`,
    moneyInfo(d) &&
      `${moneyInfo(d)!.kind === "prize" ? "Prizes" : moneyInfo(d)!.kind === "grant" ? "Funding" : "Pay"}: ${moneyInfo(d)!.text}`,
    d.deadline && `Deadline: ${fmtDate(d.deadline)}`,
    d.eligibility?.length && `Eligibility: ${d.eligibility.join("; ")}`,
    d.sourceName && `Source: ${d.sourceName}`,
    (d.applicationUrl || d.sourceUrl) &&
      `Link: ${d.applicationUrl || d.sourceUrl}`,
  ]
    .filter(Boolean)
    .join("\n")
}

function Body({
  item,
  savedIds,
  categoryLabel,
}: {
  item: Opportunity
  savedIds: Set<string>
  categoryLabel?: string
}) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { account } = useOrlonAccount()
  const signedIn = account.state === "signedIn"
  const [saving, setSaving] = useState(false)
  // When the details opened, for "closes within a week".
  const [openedAt] = useState(() => Date.now())

  const { data, error, isLoading } = useQuery<Detail, DiscoverError>({
    queryKey: ["discover-item", item.id],
    queryFn: () => discoverApi.item(item.id),
    staleTime: 5 * 60_000,
    retry: false,
  })
  // The card's fields show immediately; the full record fills in.
  const d: Opportunity & Partial<Detail> = { ...item, ...data }
  const saved = savedIds.has(item.id)
  const link = d.applicationUrl || d.sourceUrl
  const closed = d.status === "expired"

  const ask = (prefix: string) => {
    const prompt = `${prefix}\n\n${factsFor(d)}`
    router.push(`/?prompt=${encodeURIComponent(prompt)}`)
  }

  const toggleSave = async () => {
    if (saving) return
    setSaving(true)
    try {
      if (saved) await discoverApi.unsave(item.id)
      else await discoverApi.save(item.id)
      await queryClient.invalidateQueries({ queryKey: ["discover-saved"] })
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : "Couldn't update saved.",
        status: "error",
      })
    } finally {
      setSaving(false)
    }
  }

  const money = moneyInfo(d)
  const place = placeLabel(d)
  // Key facts as tiles; only what the listing states.
  const facts: { icon: typeof MapPin; label: string; value: string }[] = [
    place && { icon: MapPin, label: "Location", value: place },
    money && {
      icon:
        money.kind === "prize"
          ? Trophy
          : money.kind === "grant"
            ? Landmark
            : Wallet,
      label:
        money.kind === "prize"
          ? "Prizes"
          : money.kind === "grant"
            ? "Funding"
            : "Pay",
      value: money.text,
    },
    fmtDate(d.deadline) && {
      icon: CalendarClock,
      label: "Deadline",
      value: fmtDate(d.deadline)!,
    },
    fmtDate(d.startsAt) && {
      icon: CalendarDays,
      label: "Starts",
      value: fmtDate(d.startsAt)!,
    },
    fmtDate(d.endsAt) && {
      icon: CalendarDays,
      label: "Ends",
      value: fmtDate(d.endsAt)!,
    },
    fmtDate(d.publishedAt) && {
      icon: Clock,
      label: "Posted",
      value: fmtDate(d.publishedAt)!,
    },
  ].filter(Boolean) as { icon: typeof MapPin; label: string; value: string }[]

  const daysLeft = d.deadline
    ? Math.ceil((Date.parse(d.deadline) - openedAt) / 86_400_000)
    : null
  const urgent = !closed && daysLeft !== null && daysLeft >= 0 && daysLeft <= 7
  const when = closed ? "Closed" : dateLabel(d)
  const isJob = d.category === "jobs" || d.category === "internships"
  const reveal = (i: number) => ({
    initial: { opacity: 0, y: 6 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.26, ease: EASE_STANDARD, delay: 0.04 + i * 0.04 },
  })

  return (
    <div className="flex flex-col gap-5">
      <motion.div {...reveal(0)} className="flex items-start gap-4 pr-8">
        <OrgLogo item={d} className="size-14 rounded-2xl text-sm" />
        <div className="min-w-0 flex-1">
          <h2 className="text-[1.375rem] leading-7 font-semibold tracking-tight text-pretty">
            {d.title}
          </h2>
          <p className="text-muted-foreground mt-0.5 text-[0.9375rem]">
            {[d.organization, categoryLabel].filter(Boolean).join(" · ")}
          </p>
          {when && (
            <span
              className={cn(
                "mt-2 inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium",
                closed
                  ? "bg-muted text-muted-foreground"
                  : urgent
                    ? "bg-warning/12 text-warning"
                    : "bg-selected text-foreground/85"
              )}
            >
              <CalendarClock className="size-3.5" strokeWidth={1.8} />
              {when}
            </span>
          )}
        </div>
      </motion.div>

      {/* One primary action on its own line, then the two helpers. Cramming
          all of it into a single row left the labels truncated on a phone. */}
      <motion.div {...reveal(1)} className="flex flex-col gap-2">
        {link && !closed && (
          <Button className="group/apply h-10 rounded-full px-5" asChild>
            <a href={link} target="_blank" rel="noopener noreferrer">
              {d.applicationUrl ? "Apply" : "Visit website"}
              <ArrowUpRight
                className="size-4 transition-transform duration-(--duration-hover) group-hover/apply:translate-x-0.5 group-hover/apply:-translate-y-0.5"
                strokeWidth={2}
              />
            </a>
          </Button>
        )}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            className="h-10 min-w-0 flex-1 rounded-full sm:flex-none"
            onClick={() =>
              ask("Tell me about this opportunity and whether it's a good fit.")
            }
          >
            <MessageSquareText {...ICON} />
            <span className="truncate">Ask Orlon</span>
          </Button>
          <Button
            variant="outline"
            className="h-10 min-w-0 flex-1 rounded-full sm:flex-none"
            onClick={() => ask("Help me apply for this opportunity.")}
          >
            <PenLine {...ICON} />
            <span className="truncate">Help me apply</span>
          </Button>
          {signedIn && (
            <motion.button
              type="button"
              onClick={toggleSave}
              disabled={saving}
              aria-pressed={saved}
              aria-label={saved ? "Remove from Saved" : "Save this opportunity"}
              title={saved ? "Saved" : "Save"}
              whileTap={{ scale: 0.9 }}
              className={cn(
                "border-input hover:bg-accent focus-visible:ring-ring grid size-10 shrink-0 place-items-center rounded-full border transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] sm:ml-auto",
                saved &&
                  "bg-foreground text-background hover:bg-foreground/90 border-transparent"
              )}
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={saved ? "on" : "off"}
                  initial={{ scale: 0.5, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.5, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 520, damping: 26 }}
                >
                  {saved ? (
                    <BookmarkCheck className="size-4" strokeWidth={2} />
                  ) : (
                    <Bookmark className="size-4" strokeWidth={1.8} />
                  )}
                </motion.span>
              </AnimatePresence>
            </motion.button>
          )}
        </div>
      </motion.div>

      {error?.code === "not_listed" ? (
        <p className="text-muted-foreground text-sm">{error.message}</p>
      ) : (
        <>
          {facts.length > 0 && (
            <motion.div {...reveal(2)}>
              <h3 className="mb-1.5 text-[0.9375rem] font-medium">
                The details
              </h3>
              <dl className="border-border/60 bg-card divide-border/50 divide-y overflow-hidden rounded-xl border">
                {facts.map(({ icon: Icon, label, value }) => (
                  <div
                    key={label}
                    className="flex min-w-0 items-baseline gap-3 px-3 py-2"
                  >
                    <dt className="text-muted-foreground flex w-24 shrink-0 items-center gap-2 text-[0.8125rem]">
                      <Icon
                        className="size-3.5 shrink-0"
                        strokeWidth={1.8}
                      />
                      {label}
                    </dt>
                    <dd className="min-w-0 flex-1 text-[0.875rem] leading-5 font-medium">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
            </motion.div>
          )}

          {isJob && (
            <motion.div {...reveal(3)}>
              <AiExposureCard id={item.id} />
            </motion.div>
          )}

          <motion.section {...reveal(4)}>
            <h3 className="mb-1.5 text-[0.9375rem] font-medium">Requirements</h3>
            {d.eligibility?.length ? (
              <ul className="flex flex-col gap-1.5">
                {d.eligibility.map((e) => (
                  <li
                    key={e}
                    className="flex items-start gap-2.5 text-[0.9375rem] leading-6"
                  >
                    <span className="bg-foreground/[0.07] mt-1 grid size-4 shrink-0 place-items-center rounded-full">
                      <Check className="size-3" strokeWidth={2.6} />
                    </span>
                    {e}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground text-[0.9375rem] leading-6">
                Not stated in the listing. Check with the source before
                applying.
              </p>
            )}
          </motion.section>

          {(d.description || d.summary) && (
            <motion.section {...reveal(5)}>
              <h3 className="mb-1.5 text-[0.9375rem] font-medium">Overview</h3>
              <p className="text-muted-foreground text-[0.9375rem] leading-6 whitespace-pre-line">
                {isLoading && !d.description
                  ? d.summary
                  : d.description || d.summary}
              </p>
            </motion.section>
          )}

          {d.tags?.length ? (
            <motion.div {...reveal(6)} className="flex flex-wrap gap-1.5">
              {d.tags.map((t) => (
                <span
                  key={t}
                  className="bg-muted text-foreground/75 inline-flex h-6 items-center rounded-md px-2 text-[0.8125rem]"
                >
                  {t}
                </span>
              ))}
            </motion.div>
          ) : null}

          {(d.source?.name || d.sourceName) && (
            <p className="text-muted-foreground border-border/60 border-t pt-4 text-[0.8125rem] leading-5">
              Listed by{" "}
              {d.source?.homepage ? (
                <a
                  href={d.source.homepage}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-foreground underline-offset-4 hover:underline"
                >
                  {d.source.name}
                </a>
              ) : (
                d.source?.name || d.sourceName
              )}
              . Orlon doesn&apos;t verify listings; check details with the
              source.
            </p>
          )}
        </>
      )}
    </div>
  )
}

export function OpportunityDetail({
  item,
  onOpenChange,
  savedIds,
  categoryLabel,
}: {
  item: Opportunity | null
  onOpenChange: (open: boolean) => void
  savedIds: Set<string>
  categoryLabel?: string
}) {
  const isMobile = useBreakpoint(768)
  const open = item !== null
  // Keep the last listing while the dialog animates closed, so it never
  // fades out as an empty shell.
  const [shown, setShown] = useState<Opportunity | null>(item)
  if (item && item !== shown) setShown(item)
  const view = item ?? shown

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent className="max-h-[88dvh]">
          <DrawerTitle className="sr-only">
            {view?.title ?? "Opportunity"}
          </DrawerTitle>
          <DrawerDescription className="sr-only">
            Opportunity details
          </DrawerDescription>
          <div className="overflow-y-auto px-5 pt-2 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
            {view && (
              <Body
                item={view}
                savedIds={savedIds}
                categoryLabel={categoryLabel}
              />
            )}
          </div>
        </DrawerContent>
      </Drawer>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[86dvh] overflow-y-auto p-6 sm:max-w-[620px]">
        <DialogTitle className="sr-only">
          {view?.title ?? "Opportunity"}
        </DialogTitle>
        <DialogDescription className="sr-only">
          Opportunity details
        </DialogDescription>
        {view && (
          <Body item={view} savedIds={savedIds} categoryLabel={categoryLabel} />
        )}
      </DialogContent>
    </Dialog>
  )
}
