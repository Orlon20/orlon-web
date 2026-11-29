"use client"

import {
  dateLabel,
  initialsOf,
  logoUrl,
  moneyInfo,
  placeLabel,
  type MoneyKind,
  type Opportunity,
} from "@/lib/orlon/discover"
import { cn } from "@/lib/utils"
import { CalendarClock, Landmark, MapPin, Trophy, Wallet } from "lucide-react"
import { useState } from "react"

const META_ICON = { className: "size-3.5 shrink-0", strokeWidth: 1.8 } as const
const MONEY_ICON: Record<MoneyKind, typeof Wallet> = {
  pay: Wallet,
  prize: Trophy,
  grant: Landmark,
}

export function OrgLogo({
  item,
  className,
}: {
  item: Pick<Opportunity, "id" | "organization" | "hasLogo">
  className?: string
}) {
  const [failedId, setFailedId] = useState<string | null>(null)
  return (
    <span
      className={cn(
        "bg-muted text-muted-foreground ease-standard grid size-8 shrink-0 place-items-center overflow-hidden rounded-md text-[11px] font-medium transition-transform duration-(--duration-hover) group-hover/card:scale-105 motion-reduce:group-hover/card:scale-100",
        className
      )}
      aria-hidden
    >
      {item.hasLogo && failedId !== item.id ? (
        // eslint-disable-next-line @next/next/no-img-element -- proxied logo, sized by the box
        <img
          src={logoUrl(item.id)}
          alt=""
          loading="lazy"
          className="size-full object-cover"
          onError={() => setFailedId(item.id)}
        />
      ) : (
        initialsOf(item.organization)
      )}
    </span>
  )
}

export function OpportunityCard({
  item,
  categoryLabel,
  onOpen,
  summaryClassName,
}: {
  item: Opportunity
  categoryLabel?: string
  onOpen: (item: Opportunity) => void
  /** Set on wide (featured) cards, which show the listing's summary. */
  summaryClassName?: string
}) {
  const place = placeLabel(item)
  const money = moneyInfo(item)
  const when = dateLabel(item)
  const reason = item.reasons?.[0]
  const MoneyIcon = money ? MONEY_ICON[money.kind] : null

  return (
    <button
      type="button"
      data-opportunity-id={item.id}
      onClick={() => onOpen(item)}
      className="group/card bg-card border-border/70 hover:bg-accent active:bg-selected focus-visible:ring-ring ease-standard flex h-full w-full min-w-0 flex-col gap-1.5 rounded-xl border p-3 text-left shadow-xs transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] sm:gap-2 sm:p-3.5 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.045),0_4px_20px_-6px_rgba(0,0,0,0.45)]"
    >
      <div className="flex min-w-0 items-start gap-2.5">
        <OrgLogo item={item} />
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-[0.9375rem] leading-5 font-medium text-pretty [overflow-wrap:anywhere]">
            {item.title}
          </p>
          <p className="text-muted-foreground mt-0.5 truncate text-[0.8125rem] leading-4">
            {[item.organization, categoryLabel].filter(Boolean).join(" · ")}
          </p>
        </div>
      </div>

      {summaryClassName && (item.summary || item.tags.length > 0) && (
        // The wrapper owns visibility (it only shows while the card is wide),
        // so the text keeps its line clamp and the tags keep their flex row.
        <div className={cn("pl-[42px]", summaryClassName)}>
          {item.summary ? (
            <p className="text-muted-foreground line-clamp-2 text-[0.875rem] leading-5">
              {item.summary}
            </p>
          ) : (
            // No summary from the source: the listing's own tags fill the room.
            <ul className="flex flex-wrap gap-1.5" aria-label="Tags">
              {item.tags.slice(0, 3).map((tag) => (
                <li
                  key={tag}
                  className="bg-muted text-foreground/75 inline-flex h-6 items-center rounded-md px-2 text-[0.8125rem]"
                >
                  {tag}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {(place || money || when) && (
        <div className="text-muted-foreground mt-auto flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 pl-[42px] text-xs sm:gap-x-2.5 sm:text-[0.8125rem] leading-4 tabular-nums">
          {place && (
            <span className="flex min-w-0 items-center gap-1">
              <MapPin {...META_ICON} />
              <span className="truncate">{place}</span>
            </span>
          )}
          {money && MoneyIcon && (
            <span className="flex min-w-0 items-center gap-1">
              <MoneyIcon {...META_ICON} />
              <span className="truncate">{money.text}</span>
            </span>
          )}
          {when && (
            <span className="flex items-center gap-1 whitespace-nowrap">
              <CalendarClock {...META_ICON} />
              {when}
            </span>
          )}
        </div>
      )}

      {reason && (
        <p className="text-foreground/80 pl-[42px] text-[0.8125rem] leading-4">
          {reason}
        </p>
      )}
    </button>
  )
}

export function CardSkeleton() {
  // The same proportions as a real card, in a very quiet tone: a placeholder
  // that is barely there reads as the page settling, where solid grey blocks
  // read as a broken image.
  return (
    <div
      className="bg-card border-border/40 skeleton-in flex flex-col gap-2.5 rounded-xl border p-3 sm:p-3.5"
      aria-hidden
    >
      <div className="flex gap-2.5">
        <div className="bg-muted/50 size-8 shrink-0 rounded-md" />
        <div className="flex flex-1 flex-col gap-1.5 pt-0.5">
          <div className="bg-muted/55 h-3.5 w-3/4 rounded-full" />
          <div className="bg-muted/40 h-3 w-1/3 rounded-full" />
        </div>
      </div>
      <div className="bg-muted/40 ml-[42px] h-3 w-1/2 rounded-full" />
    </div>
  )
}
