"use client"

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Loader2 } from "lucide-react"
import { useId, useState } from "react"

export function AdminConfirm({
  title,
  description,
  confirmLabel = "Confirm",
  requireText,
  destructive = false,
  onConfirm,
  children,
}: {
  title: string
  description: React.ReactNode
  confirmLabel?: string
  requireText?: string
  destructive?: boolean
  onConfirm: () => Promise<unknown>
  children: React.ReactNode
}) {
  const inputId = useId()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const allowed = !requireText || text.trim() === requireText

  const run = async () => {
    if (!allowed || busy) return
    setBusy(true)
    setError(null)
    try {
      await onConfirm()
      setText("")
      setOpen(false)
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "That action couldn't finish."
      )
      setOpen(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => {
      if (busy) return
      setError(null)
      if (!next) setText("")
      setOpen(next)
    }}>
      <AlertDialogTrigger asChild>{children}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div>{description}</div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <p role="alert" className="text-destructive text-xs">
            {error}
          </p>
        )}
        {requireText && (
          <div className="grid gap-1.5">
            <Label htmlFor={inputId} className="text-xs">
              Type <span className="font-mono">{requireText}</span> to confirm
            </Label>
            <Input
              id={inputId}
              value={text}
              onChange={(event) => setText(event.target.value)}
              autoComplete="off"
              disabled={busy}
            />
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <Button
            type="button"
            variant={destructive ? "destructive" : "default"}
            disabled={!allowed || busy}
            onClick={run}
            className="rounded-full"
          >
            {busy && <Loader2 className="size-3.5 animate-spin" />}
            {confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
