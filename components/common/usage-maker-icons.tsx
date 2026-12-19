"use client"

import { ModelIcon } from "@/components/common/model-icon"
import type { AvailableModelUsage } from "@/lib/orlon/account-provider"
import { cn } from "@/lib/utils"

/** A single maker's icon, falling back to the model icon's own placeholder. */
export function UsageMakerIcon({
  maker,
  name,
  className,
}: {
  maker: string
  name?: string
  className?: string
}) {
  return (
    <span
      className={cn("inline-flex size-3.5 shrink-0 items-center justify-center", className)}
      data-maker={maker}
      role="img"
      aria-label={name || maker}
      title={name || maker}
    >
      <ModelIcon
        model={{ icon: maker, iconUrl: `/api/orlon/logo/${maker}`, name: name || maker }}
        className="size-3.5"
      />
    </span>
  )
}

/** The makers of the models this person can use, as a compact cluster beside the shared allowance label. */
export function UsageMakerIcons({
  models,
  className,
}: {
  models?: AvailableModelUsage[]
  className?: string
}) {
  const seen = new Set<string>()
  const makers: { id: string; name: string }[] = []
  for (const model of models ?? []) {
    if (!model.maker || seen.has(model.maker)) continue
    seen.add(model.maker)
    makers.push({ id: model.maker, name: model.makerName || model.maker })
  }
  if (makers.length === 0) return null
  const shown = makers.slice(0, 5)
  const more = makers.length - shown.length
  const label = makers.map((maker) => maker.name).join(", ")

  return (
    <span
      className={cn("inline-flex shrink-0 items-center gap-1 align-middle", className)}
      role="img"
      aria-label={label}
      title={label}
    >
      {shown.map((maker) => (
        <UsageMakerIcon key={maker.id} maker={maker.id} name={maker.name} />
      ))}
      {more > 0 && (
        <span className="text-muted-foreground text-[10px] leading-none tabular-nums">
          +{more}
        </span>
      )}
    </span>
  )
}

/** Resolve a promo row's model by catalog id, or by display name when the server names it differently. */
export function findUsageModel(
  models: AvailableModelUsage[] | undefined,
  item: { id: string; name: string }
) {
  const name = item.name.trim().toLowerCase()
  return (
    models?.find((model) => model.id === item.id) ??
    models?.find((model) => model.name.trim().toLowerCase() === name)
  )
}
