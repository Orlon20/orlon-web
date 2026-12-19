"use client"

import { cn } from "@/lib/utils"

// Matches the gateway: an expensive model only fits a plan's per-message limit when it can count for well under a tenth
// of its price.
export const MIN_WEIGHT = 0.01
export const MAX_WEIGHT = 500

/** The rates most models need; anything else is a custom value. */
export const WEIGHT_PRESETS = [
  { label: "Light", weight: 0.25 },
  { label: "Standard", weight: 1 },
  { label: "Premium", weight: 2 },
] as const

export function clampWeight(value: number): number {
  if (!Number.isFinite(value)) return 1
  return (
    Math.round(Math.min(MAX_WEIGHT, Math.max(MIN_WEIGHT, value)) * 100) / 100
  )
}

export function formatWeight(weight: number): string {
  const w = clampWeight(weight)
  return `${Number.isInteger(w) ? w : Number(w.toFixed(2))}×`
}

/**
 * Formats a per-token USD price as per-1M USD with enough precision to show
 * sub-cent model rates (`$0.0158`, `$0.004`) accurately rather than `$0.00`.
 */
export function formatMoneyPerMillion(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value) || value < 0) return "—"
  const perMillion = value * 1_000_000
  if (perMillion === 0) return "$0.00"
  if (perMillion < 0.01) return `$${Number(perMillion.toFixed(4))}`
  if (perMillion < 1) {
    const rounded = Number(perMillion.toFixed(4))
    const fixed2 = rounded.toFixed(2)
    return `$${Number(fixed2) === rounded ? fixed2 : rounded}`
  }
  const rounded = Number(perMillion.toFixed(3))
  const fixed2 = rounded.toFixed(2)
  return `$${Number(fixed2) === rounded ? fixed2 : rounded}`
}

export function formatPriceInput(perToken: number | undefined): string {
  if (perToken === undefined || !Number.isFinite(perToken)) return ""
  return String(parseFloat((perToken * 1_000_000).toFixed(4)))
}

export function modelPriceIn(model: {
  in?: number
  inputUsd?: number
}): number | undefined {
  return model.in ?? (model.inputUsd !== undefined ? model.inputUsd / 1_000_000 : undefined)
}

export function modelPriceOut(model: {
  out?: number
  outputUsd?: number
}): number | undefined {
  return model.out ?? (model.outputUsd !== undefined ? model.outputUsd / 1_000_000 : undefined)
}

export function estimatedChargeLabel(
  model: { in?: number; out?: number; inputUsd?: number; outputUsd?: number; unlimited?: boolean },
  weight: number,
  unlimitedOverride?: boolean
): string {
  if (unlimitedOverride ?? model.unlimited) return "Est. $0 (Unlimited)"
  const w = clampWeight(weight)
  const pin = modelPriceIn(model)
  const pout = modelPriceOut(model)
  if ((pin === undefined || pin === 0) && (pout === undefined || pout === 0)) {
    return pin === 0 || pout === 0
      ? `Free × ${formatWeight(w)}`
      : `Est. — (${formatWeight(w)})`
  }
  return `Est. ${formatMoneyPerMillion(pin !== undefined ? pin * w : undefined)} / ${formatMoneyPerMillion(pout !== undefined ? pout * w : undefined)}`
}

const DIRECT_SOURCE_API: Record<string, string> = {
  cloudflare: "via Cloudflare",
  refuseless: "via Refuseless",
  groq: "via Groq",
  cerebras: "via Cerebras",
  gemini: "via Gemini",
  mistral: "via Mistral",
  sambanova: "via SambaNova",
  nim: "via NVIDIA NIM",
  huggingface: "via Hugging Face",
  github: "via GitHub Models",
  openrouter: "via OpenRouter",
}

/** Canonical serving API pill for Admin model lists and filters. */
export function sourceApiOf(model: {
  id: string
  provider?: string
  sourceApi?: string
}): string {
  if (model.sourceApi) return model.sourceApi
  if (model.id.startsWith("martllm:")) return "via MartLLM"
  if (model.id.startsWith("gpurouter:")) return "via GPU Router"
  if (model.id.startsWith("tokenrouter:")) return "via TokenRouter"
  const norm = model.provider?.trim().toLowerCase()
  if (norm && DIRECT_SOURCE_API[norm]) return DIRECT_SOURCE_API[norm]
  const idVendor = model.id.includes("/") ? model.id.split("/")[0].toLowerCase() : ""
  if (norm && norm === idVendor) return "via OpenRouter"
  return model.provider ? `via ${model.provider}` : "via OpenRouter"
}

export function UsageWeightControl({
  modelName,
  weight,
  draftValue,
  disabled,
  unlimited,
  busy,
  onDraftChange,
  onDraftClear,
  onCommit,
}: {
  modelName: string
  weight: number
  draftValue: string | undefined
  disabled?: boolean
  unlimited?: boolean
  busy?: boolean
  onDraftChange: (value: string) => void
  onDraftClear: () => void
  onCommit: (nextWeight: number) => void
}) {
  const activeWeight = clampWeight(weight)
  const off = disabled || unlimited || busy

  return (
    <div
      role="group"
      aria-label={`Usage rate for ${modelName}`}
      className={cn(
        "border-border/60 bg-background flex h-auto min-h-7 flex-wrap items-center gap-0.5 rounded-2xl border p-0.5 pointer-coarse:min-h-11",
        unlimited && "opacity-50"
      )}
      title={
        unlimited
          ? "Disabled while Unlimited is enabled"
          : "How much of this model's real cost counts against a plan's allowance"
      }
    >
      {WEIGHT_PRESETS.map((preset) => (
        <button
          key={preset.label}
          type="button"
          disabled={off}
          aria-pressed={activeWeight === preset.weight}
          onClick={() => {
            onDraftClear()
            if (activeWeight !== preset.weight) onCommit(preset.weight)
          }}
          title={`${preset.label}: counts ${formatWeight(preset.weight)} of the real cost`}
          className={cn(
            "h-6 shrink-0 rounded-full px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed pointer-coarse:min-h-10",
            activeWeight === preset.weight
              ? "bg-foreground text-background"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          {preset.label}
        </button>
      ))}
      <label className="flex items-center gap-0.5 pr-1.5 pl-1">
        <input
          type="number"
          min={MIN_WEIGHT}
          max={MAX_WEIGHT}
          step="0.01"
          disabled={disabled || unlimited}
          aria-label={`Custom usage rate for ${modelName}`}
          value={draftValue ?? String(activeWeight)}
          onChange={(e) => onDraftChange(e.target.value)}
          onBlur={() => {
            if (draftValue === undefined) return
            const parsed = Number(draftValue.trim())
            if (draftValue.trim() !== "" && Number.isFinite(parsed)) {
              const next = clampWeight(parsed)
              if (next !== activeWeight) {
                onCommit(next)
                return
              }
            }
            onDraftClear()
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur()
          }}
          className="text-foreground w-14 shrink-0 bg-transparent text-right text-xs tabular-nums outline-none disabled:cursor-not-allowed pointer-coarse:w-16 pointer-coarse:text-base"
        />
        <span className="text-muted-foreground text-[11px]">×</span>
      </label>
    </div>
  )
}

/** A typical Orlon Code message: a long conversation, most of it sent last turn, and a short reply. */
const TYPICAL_CODE_MESSAGE = { inputTokens: 40_000, earlierTokens: 32_000, outputTokens: 1_500 }
// Matches the gateway's assumption about how much of the earlier turns come back from the cache.
const CACHE_HIT_ESTIMATE = 0.8
// Admin rows carry no cached price; Claude, DeepSeek and OpenAI all bill cached input at about a tenth of input.
const CACHED_PRICE_SHARE = 0.1
const PLAN_ORDER = ["free", "plus", "pro"] as const

type PlanAllowance = { name: string; now: { daily: number; requestMax: number } }

/** What a typical Orlon Code message counts against an allowance at this rate, or undefined when it is free. */
export function typicalMessageCharge(
  model: { in?: number; out?: number; inputUsd?: number; outputUsd?: number },
  weight: number
): number | undefined {
  const pin = modelPriceIn(model)
  const pout = modelPriceOut(model)
  if (!pin && !pout) return undefined
  const cached = TYPICAL_CODE_MESSAGE.earlierTokens * CACHE_HIT_ESTIMATE
  const fresh = TYPICAL_CODE_MESSAGE.inputTokens - cached
  const cost =
    fresh * (pin ?? 0) +
    cached * (pin ?? 0) * CACHED_PRICE_SHARE +
    TYPICAL_CODE_MESSAGE.outputTokens * (pout ?? 0)
  return cost * clampWeight(weight)
}

/**
 * How a model at this rate fits each plan: about how many typical Orlon Code messages a day allows, or a warning when
 * one message is already over the plan's per-message limit, which is the case that made pricey models fail outright.
 */
export function PlanFit({
  model,
  weight,
  unlimited,
  plans,
}: {
  model: { in?: number; out?: number; inputUsd?: number; outputUsd?: number }
  weight: number
  unlimited?: boolean
  plans: Partial<Record<(typeof PLAN_ORDER)[number], PlanAllowance>> | undefined
}) {
  const charge = typicalMessageCharge(model, weight)
  if (unlimited || charge === undefined || !plans) return null

  return (
    <div role="group" className="flex flex-wrap items-center gap-1" aria-label="Typical Orlon Code messages per day by plan">
      {PLAN_ORDER.map((id) => {
        const plan = plans[id]
        if (!plan) return null
        const over = charge > plan.now.requestMax
        const perDay = Math.floor(plan.now.daily / charge)
        return (
          <span
            key={id}
            title={
              over
                ? `A typical Orlon Code message counts $${charge.toFixed(3)}, over ${plan.name}'s $${plan.now.requestMax} per-message limit. Lower the rate for this model to make it usable on ${plan.name}.`
                : `About ${perDay} typical Orlon Code messages a day on ${plan.name} ($${charge.toFixed(3)} each, cached turns assumed at a tenth of input).`
            }
            className={cn(
              "rounded-full px-1.5 py-0.5 text-[11px] tabular-nums",
              over ? "bg-destructive/15 text-destructive" : "bg-muted text-muted-foreground"
            )}
          >
            {plan.name} {over ? "too costly" : perDay >= 1000 ? "999+/day" : `${perDay}/day`}
          </span>
        )
      })}
    </div>
  )
}
