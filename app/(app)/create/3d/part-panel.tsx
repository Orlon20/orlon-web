"use client"

import { Button } from "@/components/ui/button"
import { ColorPicker } from "@/components/ui/color-picker"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { FINISHES } from "@/lib/create3d/finishes"
import { STUDIO_FINISH_PRESETS } from "@/lib/create3d/inspect"
import type { Part } from "@/lib/create3d/types"
import { EASE_STANDARD } from "@/lib/motion"
import { cn } from "@/lib/utils"
import { Copy, FlipHorizontal2, SlidersHorizontal, Trash2, X } from "lucide-react"
import { motion } from "motion/react"
import { useState } from "react"

const MATERIALS = Object.keys(FINISHES) as (keyof typeof FINISHES)[]
const label = (m: string) => m.charAt(0).toUpperCase() + m.slice(1)
const roundTo = (value: number, step: number) =>
  Math.round(value / step) * step

function Vec3Row({
  title,
  values,
  step,
  min,
  max,
  onChange,
}: {
  title: string
  values: [number, number, number]
  step: number
  min: number
  max: number
  onChange: (next: [number, number, number]) => void
}) {
  const axes = ["X", "Y", "Z"] as const
  return (
    <div className="grid grid-cols-[4.5rem_1fr] items-center gap-x-2 gap-y-1">
      <span className="text-muted-foreground text-xs">{title}</span>
      <div className="grid grid-cols-3 gap-1">
        {axes.map((axis, i) => (
          <label key={axis} className="relative flex items-center">
            <span className="text-muted-foreground/65 pointer-events-none absolute left-1.5 text-[10px] font-medium">
              {axis}
            </span>
            <input
              type="number"
              step={step}
              min={min}
              max={max}
              value={Number(values[i].toFixed(2))}
              aria-label={`${title} ${axis}`}
              onChange={(e) => {
                const parsed = Number(e.target.value)
                if (!Number.isFinite(parsed)) return
                const clamped = Math.min(max, Math.max(min, roundTo(parsed, 0.001)))
                const next: [number, number, number] = [...values] as [
                  number,
                  number,
                  number,
                ]
                next[i] = clamped
                onChange(next)
              }}
              className="bg-background/70 border-border/60 focus-visible:border-ring h-7 w-full rounded-lg border pr-1 pl-4.5 text-[11.5px] tabular-nums outline-none pointer-coarse:h-11 pointer-coarse:text-base"
            />
          </label>
        ))}
      </div>
    </div>
  )
}

/**
 * Direct edits for the parts picked in the viewport: colour, material, name,
 * free 3D transforms (position/rotation/scale), duplicate, mirror, and delete.
 */
export function PartPanel({
  parts,
  palette = [],
  onChange,
  onDuplicate,
  onMirror,
  onDelete,
  onClear,
}: {
  parts: Part[]
  /** Colours used elsewhere in the model, offered as swatches. */
  palette?: string[]
  onChange: (change: Partial<Part>) => void
  onDuplicate?: () => void
  onMirror?: () => void
  onDelete?: () => void
  onClear: () => void
}) {
  const [transformOpen, setTransformOpen] = useState(false)
  if (!parts.length) return null
  const first = parts[0]
  const same = <K extends keyof Part>(key: K) =>
    parts.every((p) => p[key] === first[key]) ? first[key] : undefined
  const color = (same("color") as string | undefined) ?? first.color
  const material = same("material") as string | undefined

  return (
    <motion.section
      initial={{ opacity: 0, y: 8, height: 0 }}
      animate={{ opacity: 1, y: 0, height: "auto" }}
      exit={{ opacity: 0, y: 8, height: 0 }}
      transition={{ duration: 0.2, ease: EASE_STANDARD }}
      className="overflow-hidden"
      aria-label="Selected parts"
    >
      <div className="border-black/[0.08] bg-card mt-2 flex flex-col gap-3 rounded-2xl border p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] dark:border-white/[0.1] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.055),0_12px_28px_-16px_rgba(0,0,0,0.65)]">
        <div className="flex items-center justify-between gap-2">
          {parts.length === 1 ? (
            <Input
              value={first.name || ""}
              maxLength={60}
              placeholder="Part name"
              aria-label="Part name"
              onChange={(e) => onChange({ name: e.target.value })}
              className="border-transparent bg-transparent px-1.5 text-sm font-medium shadow-none focus-visible:border-border/70 focus-visible:bg-background/60 h-7 pointer-coarse:min-h-11 pointer-coarse:text-base"
            />
          ) : (
            <p className="truncate px-1 text-sm font-medium">
              {parts.length} parts selected
            </p>
          )}
          <div className="flex shrink-0 items-center gap-0.5">
            {onDuplicate && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-muted-icon hover:text-foreground size-7 rounded-full pointer-coarse:size-11"
                onClick={onDuplicate}
                title="Duplicate"
                aria-label="Duplicate selected"
              >
                <Copy className="size-3.5" strokeWidth={1.8} />
              </Button>
            )}
            {onMirror && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-muted-icon hover:text-foreground size-7 rounded-full pointer-coarse:size-11"
                onClick={onMirror}
                title="Mirror across X"
                aria-label="Mirror selected"
              >
                <FlipHorizontal2 className="size-3.5" strokeWidth={1.8} />
              </Button>
            )}
            {onDelete && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-muted-icon hover:text-destructive size-7 rounded-full pointer-coarse:size-11"
                onClick={onDelete}
                title="Delete part"
                aria-label="Delete selected"
              >
                <Trash2 className="size-3.5" strokeWidth={1.8} />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="text-muted-icon hover:text-foreground size-7 rounded-full pointer-coarse:size-11"
              onClick={onClear}
              aria-label="Clear selection"
            >
              <X className="size-3.5" strokeWidth={2} />
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 text-sm">
          <span className="text-muted-foreground text-xs">Colour</span>
          <ColorPicker
            value={color}
            onChange={(hex) => onChange({ color: hex })}
            suggestions={palette}
            label="Part colour"
          />
          <span className="text-muted-foreground text-xs">Material</span>
          <Select
            value={material ?? ""}
            onValueChange={(value) => {
              const [metalness, roughness] =
                FINISHES[value as keyof typeof FINISHES]
              onChange({
                material: value,
                metalness,
                roughness,
                opacity: value === "glass" ? 0.25 : 1,
              })
            }}
          >
            <SelectTrigger size="sm" className="h-8 w-full pointer-coarse:min-h-11">
              <SelectValue placeholder="Mixed" />
            </SelectTrigger>
            <SelectContent>
              {MATERIALS.map((m) => (
                <SelectItem key={m} value={m}>
                  {label(m)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="text-muted-foreground text-xs">Presets</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {STUDIO_FINISH_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                title={preset.label}
                aria-label={`Apply ${preset.label} finish`}
                onClick={() =>
                  onChange({
                    color: preset.color,
                    material: preset.material,
                    metalness: preset.metalness,
                    roughness: preset.roughness,
                    opacity: preset.opacity,
                  })
                }
                className="border-border/80 hover:border-foreground focus-visible:ring-ring inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors outline-none focus-visible:ring-[2px] pointer-coarse:min-h-11 pointer-coarse:py-2"
              >
                <span
                  className="size-2.5 shrink-0 rounded-full border border-black/15 dark:border-white/20"
                  style={{
                    backgroundColor: preset.color,
                    opacity: preset.opacity < 1 ? 0.55 : 1,
                  }}
                />
                <span>{preset.label}</span>
              </button>
            ))}
          </div>
        </div>
        {parts.length === 1 && (
          <div className="border-border/50 flex flex-col gap-2 border-t pt-2">
            <button
              type="button"
              onClick={() => setTransformOpen((v) => !v)}
              aria-expanded={transformOpen}
              className={cn(
                "text-muted-foreground hover:text-foreground inline-flex items-center justify-between text-xs font-medium transition-colors pointer-coarse:min-h-11"
              )}
            >
              <span className="inline-flex items-center gap-1.5">
                <SlidersHorizontal className="size-3" strokeWidth={1.8} />
                <span>Position, Rotation &amp; Scale</span>
              </span>
              <span>{transformOpen ? "Hide" : "Edit"}</span>
            </button>
            {transformOpen && (
              <div className="flex flex-col gap-1.5 pt-0.5">
                <Vec3Row
                  title="Position"
                  values={first.position}
                  step={0.05}
                  min={-50}
                  max={50}
                  onChange={(position) => onChange({ position })}
                />
                <Vec3Row
                  title="Rotation"
                  values={first.rotation}
                  step={15}
                  min={-360}
                  max={360}
                  onChange={(rotation) => onChange({ rotation })}
                />
                <Vec3Row
                  title="Scale"
                  values={first.scale}
                  step={0.1}
                  min={0.05}
                  max={20}
                  onChange={(scale) => onChange({ scale })}
                />
              </div>
            )}
          </div>
        )}
        <p className="text-muted-foreground text-xs">
          Or describe a change below to edit only{" "}
          {parts.length === 1 ? "this part" : "these parts"}.
        </p>
      </div>
    </motion.section>
  )
}
