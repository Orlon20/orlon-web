"use client"

import { cn } from "@/lib/utils"

export const MIN_WEIGHT = 0.1
export const MAX_WEIGHT = 500
export const SLIDER_MAX = 1000

export function clampWeight(value: number): number {
  if (!Number.isFinite(value)) return 1
  return (
    Math.round(Math.min(MAX_WEIGHT, Math.max(MIN_WEIGHT, value)) * 100) / 100
  )
}

export function weightToSlider(weight: number): number {
  const w = clampWeight(weight)
  const ratio = Math.log(w / MIN_WEIGHT) / Math.log(MAX_WEIGHT / MIN_WEIGHT)
  return Math.round(ratio * SLIDER_MAX)
}

export function sliderToWeight(pos: number): number {
  const t = Math.min(1, Math.max(0, pos / SLIDER_MAX))
  const raw = MIN_WEIGHT * Math.pow(MAX_WEIGHT / MIN_WEIGHT, t)
  return clampWeight(raw < 10 ? Math.round(raw * 10) / 10 : Math.round(raw))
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
  const trimmedDraft = draftValue?.trim() ?? ""
  const draftNum =
    draftValue !== undefined && trimmedDraft !== "" ? Number(trimmedDraft) : NaN
  const displayWeight = Number.isFinite(draftNum)
    ? clampWeight(draftNum)
    : activeWeight

  const commitSliderValue = (rawSlider: string) => {
    const next = sliderToWeight(Number(rawSlider))
    if (next !== activeWeight) onCommit(next)
  }

  return (
    <div
      className={cn(
        "border-border/60 bg-background flex h-7 pointer-coarse:min-h-11 items-center gap-1.5 rounded-full border px-2",
        unlimited && "opacity-50"
      )}
      title={
        unlimited
          ? "Disabled while Unlimited is enabled"
          : "Usage weight multiplier (0.1× to 500×)"
      }
    >
      <input
        type="range"
        min={0}
        max={SLIDER_MAX}
        step={1}
        disabled={disabled || unlimited}
        aria-label={`Usage weight slider for ${modelName}`}
        value={weightToSlider(displayWeight)}
        onChange={(e) => {
          onDraftChange(String(sliderToWeight(Number(e.target.value))))
        }}
        onPointerDown={(e) => {
          try {
            e.currentTarget.setPointerCapture(e.pointerId)
          } catch {
            // Pointer capture not available on synthetic events.
          }
        }}
        onPointerUp={(e) => {
          try {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId)
            }
          } catch {
            // ignore
          }
          commitSliderValue(e.currentTarget.value)
        }}
        onPointerCancel={(e) => commitSliderValue(e.currentTarget.value)}
        onKeyUp={(e) => commitSliderValue(e.currentTarget.value)}
        className="accent-foreground h-1 w-20 cursor-pointer disabled:cursor-not-allowed pointer-coarse:h-2 pointer-coarse:w-28"
      />
      <input
        type="number"
        min={MIN_WEIGHT}
        max={MAX_WEIGHT}
        step="0.1"
        disabled={disabled || unlimited}
        aria-label={`Usage weight for ${modelName}`}
        value={draftValue ?? String(activeWeight)}
        onChange={(e) => onDraftChange(e.target.value)}
        onBlur={() => {
          if (draftValue === undefined) return
          const trimmed = draftValue.trim()
          if (trimmed !== "") {
            const parsed = Number(trimmed)
            if (Number.isFinite(parsed)) {
              const next = clampWeight(parsed)
              if (next !== activeWeight) {
                onCommit(next)
                return
              }
            }
          }
          onDraftClear()
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            ;(e.target as HTMLInputElement).blur()
          }
        }}
        className="text-foreground w-12 bg-transparent text-right text-xs tabular-nums outline-none disabled:cursor-not-allowed pointer-coarse:w-16 pointer-coarse:text-base"
      />
      <span className="text-muted-foreground text-[11px]">×</span>
      {activeWeight !== 1 && !unlimited && (
        <button
          type="button"
          disabled={disabled || busy}
          onClick={() => onCommit(1)}
          title="Reset weight to 1×"
          className="text-muted-foreground hover:text-foreground ml-0.5 text-[11px] font-medium transition-colors disabled:opacity-50 pointer-coarse:min-h-11 pointer-coarse:px-2"
        >
          Reset
        </button>
      )}
    </div>
  )
}
