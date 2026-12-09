"use client"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { confirmAdult, isAdultConfirmed } from "@/lib/orlon/adult"
import { useEffect, useState } from "react"

/**
 * The 18+ confirmation for uncensored models.
 *
 * It appears once, the first time someone actually picks one of those models —
 * not at sign-up, not on the home screen, and never as a banner. Confirming is
 * remembered in this browser; declining leaves the app exactly as it was.
 *
 * The server enforces the same rule independently, so this is a courtesy, not
 * the guard.
 */
export function AdultConfirm({
  model,
  onDecline,
}: {
  /** The uncensored model the person just chose, if any. */
  model: { name: string }
  /** Called when they would rather pick something else. */
  onDecline?: () => void
}) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    setOpen(!isAdultConfirmed())
  }, [])

  const accept = () => {
    confirmAdult()
    setOpen(false)
  }

  const decline = () => {
    setOpen(false)
    onDecline?.()
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) decline()
      }}
    >
      <DialogContent className="gap-0 sm:max-w-[400px]">
        <DialogHeader className="text-left">
          <DialogTitle className="text-lg font-medium tracking-tight">
            This model is for adults
          </DialogTitle>
          <DialogDescription>
            {model.name} is an uncensored model. Confirm you
            are 18 or older to use it.
          </DialogDescription>
        </DialogHeader>

        <p className="text-muted-foreground mt-3 text-[12.5px] leading-5">
          The confirmation is kept in this browser and sent with your messages
          to these models. Orlon still blocks a small set of the most harmful
          requests on them.
        </p>

        <DialogFooter className="mt-5 flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" className="min-h-9 rounded-full pointer-coarse:min-h-11" onClick={decline}>
            Choose another model
          </Button>
          <Button className="min-h-9 rounded-full pointer-coarse:min-h-11" onClick={accept}>
            I am 18 or older
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
