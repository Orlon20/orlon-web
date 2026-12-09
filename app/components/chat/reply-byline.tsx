"use client"

import { OrlonIcon } from "@/components/icons/orlon"
import { useModel } from "@/lib/model-store/provider"
import { modelDisplayName } from "@/lib/chat/model-name"
import { cn } from "@/lib/utils"

/**
 * The quiet line above a reply: Orlon's mark and the model that answered.
 * It separates turns at a glance and says who wrote what, and it reserves
 * its row from the first moment so the reply never shifts when the name
 * arrives with the stream.
 */
export function ReplyByline({
  model,
  className,
}: {
  model?: string | null
  className?: string
}) {
  const { models } = useModel()
  const name = modelDisplayName(model, models)
  return (
    <div
      className={cn(
        "text-muted-foreground flex h-6 items-center gap-2 text-[13px] leading-none select-none",
        className
      )}
    >
      <span
        aria-hidden
        className="bg-foreground text-background grid size-6 shrink-0 place-items-center rounded-full"
      >
        <OrlonIcon className="size-3.5" />
      </span>
      <span className="text-foreground/90 font-medium">Orlon</span>
      {name && name !== "Orlon" && (
        <span className="animate-in fade-in truncate duration-300">
          <span aria-hidden className="mr-1.5 opacity-50">
            ·
          </span>
          {name}
        </span>
      )}
    </div>
  )
}
