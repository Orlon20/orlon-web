"use client"

import { Button } from "@/components/ui/button"
import { ColorPicker } from "@/components/ui/color-picker"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { FINISHES } from "@/lib/create3d/engine"
import type { Part } from "@/lib/create3d/types"
import { EASE_STANDARD } from "@/lib/motion"
import { X } from "lucide-react"
import { motion } from "motion/react"

const MATERIALS = Object.keys(FINISHES) as (keyof typeof FINISHES)[]
const label = (m: string) => m.charAt(0).toUpperCase() + m.slice(1)

/**
 * Direct edits for the parts picked in the viewport. Only colour and
 * material: both are real fields of a part, saved with the model.
 */
export function PartPanel({
  parts,
  palette = [],
  onChange,
  onClear,
}: {
  parts: Part[]
  /** Colours used elsewhere in the model, offered as swatches. */
  palette?: string[]
  onChange: (change: Partial<Part>) => void
  onClear: () => void
}) {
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
      <div className="border-border/60 bg-card mt-2 flex flex-col gap-3 rounded-2xl border p-3">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-sm font-medium">
            {parts.length === 1
              ? first.name || "Selected part"
              : `${parts.length} parts selected`}
          </p>
          <Button
            variant="ghost"
            size="icon"
            className="text-muted-icon hover:text-foreground size-7 rounded-full"
            onClick={onClear}
            aria-label="Clear selection"
          >
            <X className="size-3.5" strokeWidth={2} />
          </Button>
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
            <SelectTrigger size="sm" className="h-8 w-full">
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
        </div>
        <p className="text-muted-foreground text-xs">
          Or describe a change below to edit only{" "}
          {parts.length === 1 ? "this part" : "these parts"}.
        </p>
      </div>
    </motion.section>
  )
}
