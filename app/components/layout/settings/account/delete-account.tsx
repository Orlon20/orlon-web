"use client"

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ownerKey } from "@/lib/chat-store/account-vault"
import { eraseDeletedAccount } from "@/lib/chat-store/persist"
import { fetchClient } from "@/lib/fetch"
import { Trash2 } from "lucide-react"
import { useId, useState } from "react"
import { Group } from "./shared"

const CONFIRM_WORD = "DELETE"

/**
 * Delete the account for good, from Settings > Account. Orlon's account API
 * removes the account, its public images and its synced chats. A password
 * account confirms with its password; an account made with Google confirms
 * with the typed word alone (Orlon decides which it needs). Afterwards this
 * device forgets the account's chats too and returns to the guest app.
 */
export function DeleteAccount({
  username,
  index = 5,
}: {
  username: string
  index?: number
}) {
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState("")
  const [typed, setTyped] = useState("")
  const [error, setError] = useState<string | null>(null)
  // Which field a field-specific error belongs to (401 = wrong password).
  const [errorField, setErrorField] = useState<"password" | null>(null)
  const [busy, setBusy] = useState(false)
  const [accountDeleted, setAccountDeleted] = useState(false)
  const passwordId = useId()
  const confirmId = useId()
  const passwordHintId = useId()
  const errorId = useId()
  const ready =
    (accountDeleted || typed.trim().toUpperCase() === CONFIRM_WORD) && !busy

  const reset = () => {
    setPassword("")
    setTyped("")
    setError(null)
    setErrorField(null)
  }

  const handleDelete = async () => {
    if (!ready) return
    setBusy(true)
    setError(null)
    setErrorField(null)
    const deleteOnServer = async () => {
      const response = await fetchClient("/api/orlon/account/delete", {
        method: "POST",
        body: JSON.stringify({ username, ...(password ? { password } : {}) }),
      })
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          error?: string
        } | null
        setError(
          data?.error ||
            (response.status === 401
              ? "That password isn't right."
              : "Your account couldn't be deleted. Try again.")
        )
        if (response.status === 401) setErrorField("password")
        return false
      }
      if ((await response.json()).deleted !== true)
        throw new Error("Deletion not confirmed")
      setAccountDeleted(true)
      setPassword("")
      return true
    }
    try {
      if (!accountDeleted && !(await deleteOnServer())) return
      try {
        await eraseDeletedAccount(ownerKey(username))
      } catch {
        setError(
          "Your account was deleted, but this browser still has local data. Retry cleanup before leaving."
        )
        return
      }
      // A full load, not a client navigation: every in-memory store (chats,
      // account, models) must start again as a guest.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/")
    } catch {
      setError("Orlon couldn't be reached. Try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Group
        label="Delete account"
        index={index}
        footer="Deletes your account, chats, memories and public images for good."
      >
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="text-destructive hover:bg-accent active:bg-accent focus-visible:bg-accent flex min-h-12 w-full items-center gap-3 px-4 text-left text-[15px] transition-colors duration-(--duration-hover) outline-none"
        >
          <Trash2 className="size-[18px]" strokeWidth={1.8} />
          Delete account
        </button>
      </Group>

      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          if (busy || accountDeleted) return
          setOpen(next)
          if (!next) reset()
        }}
      >
        <AlertDialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {accountDeleted
                ? "Clear this browser’s copy"
                : "Delete your account?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {accountDeleted ? (
                "Your account was deleted. Finish removing its data from this device."
              ) : (
                <>
                  @{username} and everything in it will be deleted: chats,
                  memories, usage history and images you shared. Your plan ends
                  without a refund. This can’t be undone.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              void handleDelete()
            }}
          >
            {!accountDeleted && (
              <>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={passwordId} className="text-sm font-medium">
                    Password
                  </label>
                  <Input
                    id={passwordId}
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    aria-invalid={errorField === "password" ? true : undefined}
                    aria-describedby={
                      error ? `${passwordHintId} ${errorId}` : passwordHintId
                    }
                    onChange={(event) => {
                      setPassword(event.target.value)
                      if (errorField === "password") {
                        setErrorField(null)
                        setError(null)
                      }
                    }}
                    className="h-10"
                  />
                  <p
                    id={passwordHintId}
                    className="text-muted-foreground text-xs"
                  >
                    Leave blank if you sign in with Google.
                  </p>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={confirmId} className="text-sm font-medium">
                    Type {CONFIRM_WORD} to confirm
                  </label>
                  <Input
                    id={confirmId}
                    value={typed}
                    autoComplete="off"
                    autoCapitalize="characters"
                    aria-describedby={
                      error && errorField !== "password" ? errorId : undefined
                    }
                    onChange={(event) => setTyped(event.target.value)}
                    className="h-10"
                  />
                </div>
              </>
            )}
            {error && (
              <p id={errorId} role="alert" className="text-destructive text-sm">
                {error}
              </p>
            )}
            <AlertDialogFooter>
              <AlertDialogCancel
                type="button"
                disabled={busy || accountDeleted}
              >
                Cancel
              </AlertDialogCancel>
              <Button
                type="submit"
                disabled={!ready}
                className="bg-destructive hover:bg-destructive/90 text-white"
              >
                {accountDeleted
                  ? busy
                    ? "Clearing…"
                    : "Retry cleanup"
                  : busy
                    ? "Deleting…"
                    : "Delete account"}
              </Button>
            </AlertDialogFooter>
          </form>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
