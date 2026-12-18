"use client"

import {
  OrlonAuthDialog,
  type AuthMode,
} from "@/app/components/layout/account/orlon-auth-dialog"
import { useDelayedLoading } from "@/app/hooks/use-delayed-loading"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { GUEST_OWNER, switchLocalOwner } from "@/lib/chat-store/account-vault"
import { useChats } from "@/lib/chat-store/chats/provider"
import { useMessages } from "@/lib/chat-store/messages/provider"
import { clearGuestChatId } from "@/lib/chat-store/new-chat"
import { fetchClient } from "@/lib/fetch"
import { EASE_STANDARD } from "@/lib/motion"
import { PLAN_LABELS, useOrlonAccount } from "@/lib/orlon/account-provider"
import { hasActiveKoFiMembership } from "@/lib/orlon/billing"
import { READ_ONLY_STAGING } from "@/lib/orlon/read-only"
import { cn } from "@/lib/utils"
import { useQueryClient } from "@tanstack/react-query"
import {
  BadgeCheck,
  Camera,
  ChevronRight,
  Loader2,
  LogOut,
  UserRound,
} from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import Link from "next/link"
import { useId, useRef, useState } from "react"
import { useSettingsAuth } from "../settings-auth-context"
import { DeleteAccount } from "./delete-account"
import { MfaSettings } from "./mfa-settings"
import {
  Group,
  initials,
  Row,
  Section,
  SETTINGS_ACTION,
  SETTINGS_CARD,
  SettingsSkeleton,
  SettingsUnavailable,
} from "./shared"

const MAX_PHOTO = 500_000
// The profile endpoint's limit for display names.
const MAX_NAME = 24

// A draft name survives switching Settings sections (which unmounts this
// panel) until it is saved or cancelled. It is tied to one account, so it
// never shows up under a different signed-in user.
let pendingDraft: { owner: string; value: string } | null = null

/** Square-crop and downscale to a 256px JPEG, the format Orlon stores. */
async function toJpeg(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const size = Math.min(bitmap.width, bitmap.height)
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new Error("Couldn't read that image.")
  ctx.drawImage(
    bitmap,
    (bitmap.width - size) / 2,
    (bitmap.height - size) / 2,
    size,
    size,
    0,
    0,
    256,
    256
  )
  bitmap.close()
  for (const quality of [0.86, 0.72, 0.6]) {
    const url = canvas.toDataURL("image/jpeg", quality)
    if (url.length <= MAX_PHOTO) return url
  }
  throw new Error("That photo is too large.")
}

async function saveProfile(update: { name?: string; image?: string }) {
  const response = await fetchClient("/api/orlon/account/profile", {
    method: "POST",
    body: JSON.stringify(update),
  })
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    throw new Error(data?.error || "Couldn't save your profile.")
  }
}

/** Orlon profile and session. Only real account data is shown. */
export function AccountSettings({
  onNavigate,
}: { onNavigate?: () => void } = {}) {
  const { account, isInitializing, profile, refresh, signOut, verify } =
    useOrlonAccount()
  const showSkeleton = useDelayedLoading(isInitializing)
  const queryClient = useQueryClient()
  const { resetChats } = useChats()
  const { resetMessages } = useMessages()
  const [authMode, setAuthMode] = useState<AuthMode | null>(null)
  const requestAuth = useSettingsAuth()
  const draftOwner = account.state === "signedIn" ? account.user.username : null
  const [name, setName] = useState<string | null>(() =>
    pendingDraft && pendingDraft.owner === draftOwner
      ? pendingDraft.value
      : null
  )
  const [saving, setSaving] = useState<"name" | "photo" | null>(null)
  const [sendingVerify, setSendingVerify] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const id = useId()

  const openAuth = (mode: AuthMode) =>
    requestAuth ? requestAuth(mode) : setAuthMode(mode)

  const sendVerifyCode = async () => {
    if (sendingVerify) return
    setSendingVerify(true)
    try {
      await verify("send")
      openAuth("verify")
    } catch (error) {
      toast({
        title: error instanceof Error ? error.message : "Couldn't send a code.",
        status: "error",
      })
    } finally {
      setSendingVerify(false)
    }
  }

  // Inside Settings the sidebar hosts sign-in, so two modals never stack.
  const authDialog = requestAuth ? null : (
    <OrlonAuthDialog
      open={authMode !== null}
      onOpenChange={(open) => !open && setAuthMode(null)}
      initialMode={authMode ?? "login"}
    />
  )

  if (isInitializing) {
    return showSkeleton ? (
      <SettingsSkeleton />
    ) : (
      <div className="min-h-40" aria-busy="true" />
    )
  }
  if (account.state === "unsure") {
    return (
      <SettingsUnavailable
        onRetry={() => void refresh()}
        body="Orlon couldn't confirm your account. Check your connection and try again."
      />
    )
  }

  if (account.state === "pending") {
    return (
      <div className="flex flex-col gap-6">
        <Section
          title="Verify your email"
          description="Finish setting up your account with the code we emailed you."
        >
          <div>
            <Button size="sm" onClick={() => openAuth("verify")}>
              Enter code
            </Button>
          </div>
        </Section>
        {authDialog}
      </div>
    )
  }

  if (account.state !== "signedIn") {
    return (
      <div className="flex flex-col gap-6 pb-8">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: EASE_STANDARD }}
          className={cn(
            SETTINGS_CARD,
            "flex flex-col items-start gap-3 p-4 sm:p-5"
          )}
        >
          <span className="bg-muted text-muted-icon grid size-9 place-items-center rounded-lg">
            <UserRound className="size-5" strokeWidth={1.7} />
          </span>
          <p className="text-base font-medium">
            You&apos;re using Orlon as a guest
          </p>
          <p className="text-muted-foreground max-w-sm text-sm leading-5">
            Sign in to sync your chats, models, and plan across devices.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              className={SETTINGS_ACTION}
              onClick={() => openAuth("login")}
            >
              Sign in
            </Button>
            {!READ_ONLY_STAGING && (
              <Button
                size="sm"
                variant="outline"
                className={SETTINGS_ACTION}
                onClick={() => openAuth("signup")}
              >
                Create account
              </Button>
            )}
          </div>
        </motion.div>
        {authDialog}
      </div>
    )
  }

  const { user } = account
  const displayName = profile?.name?.trim() || user.username
  const draft = name ?? displayName
  const trimmed = draft.trim()
  const dirty = name !== null && trimmed !== displayName
  const nameError =
    name === null
      ? null
      : !trimmed
        ? "Enter a name."
        : trimmed.length > MAX_NAME
          ? `Keep it under ${MAX_NAME + 1} characters.`
          : null
  const profileKey = ["orlon-profile", user.username]

  // Optimistic: the sidebar, menus and this page all read this query, so the
  // change shows everywhere at once and rolls back if the save fails.
  const patchProfile = (patch: { name?: string; image?: string }) => {
    const previous = queryClient.getQueryData(profileKey) as
      | { name?: string | null; color?: string | null; image?: string | null }
      | null
      | undefined
    // Seed from the profile already on screen when the query has no data
    // yet, so an optimistic photo/name patch never starts from an empty
    // object that would drop the other fields.
    const base = previous ?? {
      name: profile?.name ?? null,
      color: profile?.color ?? null,
      image: profile?.image ?? null,
    }
    const next = { ...base, ...patch }
    queryClient.setQueryData(profileKey, next)
    // Persist immediately: a refetch racing this save must merge against
    // the patched values, not the pre-save localStorage cache.
    try {
      localStorage.setItem(
        `orlon-profile:${user.username}`,
        JSON.stringify(next)
      )
    } catch {
      // ignore storage quota errors
    }
    return () => {
      queryClient.setQueryData(profileKey, previous)
      try {
        if (previous) {
          localStorage.setItem(
            `orlon-profile:${user.username}`,
            JSON.stringify(previous)
          )
        }
      } catch {
        // ignore storage quota errors
      }
    }
  }

  const setDraft = (value: string | null) => {
    pendingDraft =
      value === null || !draftOwner ? null : { owner: draftOwner, value }
    setName(value)
  }

  // Clears only if the field still holds what was saved, so text typed
  // while the request was in flight is kept.
  const clearSaved = (saved: string) => {
    if (pendingDraft?.value === saved) setDraft(null)
  }

  const submitName = async (event?: React.FormEvent) => {
    event?.preventDefault()
    if (!dirty || nameError || saving) return
    setSaving("name")
    const rollback = patchProfile({ name: trimmed })
    try {
      await saveProfile({ name: trimmed })
      clearSaved(trimmed)
      toast({ title: "Name updated", status: "success" })
      void queryClient.invalidateQueries({ queryKey: ["orlon-profile"] })
    } catch (error) {
      rollback()
      // The typed name stays in the field so nothing is lost.
      toast({
        title: error instanceof Error ? error.message : "Couldn't save.",
        status: "error",
      })
    } finally {
      setSaving(null)
    }
  }

  const choosePhoto = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file || saving) return
    if (!file.type.startsWith("image/")) {
      toast({ title: "Choose an image file.", status: "error" })
      return
    }
    setSaving("photo")
    let rollback: (() => void) | null = null
    try {
      const image = await toJpeg(file)
      rollback = patchProfile({ image })
      await saveProfile({ image })
      toast({ title: "Photo updated", status: "success" })
      void queryClient.invalidateQueries({ queryKey: ["orlon-profile"] })
    } catch (error) {
      rollback?.()
      toast({
        title: error instanceof Error ? error.message : "Couldn't save.",
        status: "error",
      })
    } finally {
      setSaving(null)
    }
  }

  const handleSignOut = async () => {
    setDraft(null)
    try {
      // Move the live store to the guest vault before the account session
      // ends. Waiting for the provider after sign-out races the reload, and
      // an interrupted switch can leave the account's chats visible.
      await switchLocalOwner(GUEST_OWNER)
      clearGuestChatId()
      // The provider vaults this account's history before another person
      // signs in, so unsynchronized chats are not lost.
      await Promise.allSettled([resetChats(), resetMessages()])
      await signOut()
    } catch (error) {
      toast({
        title: error instanceof Error ? error.message : "Couldn't sign out.",
        status: "error",
      })
    }
  }

  const plan = user.plan ? PLAN_LABELS[user.plan] : null

  return (
    <div className="flex flex-col gap-6 pb-8">
      <div
        className={cn(
          SETTINGS_CARD,
          "flex min-w-0 items-center gap-4 p-4 sm:p-5"
        )}
      >
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={saving === "photo"}
          aria-label="Change photo"
          aria-busy={saving === "photo" || undefined}
          className="group/avatar focus-visible:ring-ring relative shrink-0 rounded-full outline-none focus-visible:ring-[3px]"
        >
          <Avatar
            supporter={hasActiveKoFiMembership(user)}
            className="size-14 sm:size-16"
          >
            {profile?.image && <AvatarImage src={profile.image} alt="" />}
            <AvatarFallback className="bg-muted text-xl font-medium">
              {initials(displayName)}
            </AvatarFallback>
          </Avatar>
          {saving === "photo" ? (
            <span className="absolute inset-0 grid place-items-center rounded-full bg-black/50 text-white">
              <Loader2
                aria-hidden
                className="size-5 animate-spin motion-reduce:animate-none"
              />
            </span>
          ) : (
            <span
              aria-hidden
              className="bg-card border-border text-muted-icon absolute right-0 bottom-0 grid size-6 place-items-center rounded-full border"
            >
              <Camera className="size-3.5" strokeWidth={1.8} />
            </span>
          )}
        </button>
        <div className="min-w-0">
          <p className="text-lg font-semibold tracking-tight wrap-anywhere">
            {displayName}
          </p>
          <p className="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <span className="truncate">@{user.username}</span>
            {plan && (
              <span className="bg-muted rounded-md px-2 py-0.5 text-xs">
                {plan} plan
              </span>
            )}
          </p>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={choosePhoto}
          aria-hidden
        />
      </div>

      <Group label="Profile" index={1}>
        <form
          onSubmit={submitName}
          onKeyDown={(e) => {
            if (e.key === "Escape" && dirty) {
              e.stopPropagation()
              setDraft(null)
            }
          }}
          className="focus-within:bg-accent transition-colors duration-(--duration-hover)"
        >
          <label
            htmlFor={`${id}-name`}
            className="text-muted-foreground block px-4 pt-3 text-xs"
          >
            Display name
          </label>
          <div className="relative flex items-center px-4 pb-3">
            <input
              id={`${id}-name`}
              value={draft}
              maxLength={MAX_NAME + 8}
              onChange={(e) => setDraft(e.target.value)}
              aria-invalid={Boolean(nameError) || undefined}
              aria-describedby={`${id}-name-hint`}
              autoComplete="nickname"
              className="h-8 min-w-0 flex-1 bg-transparent pr-12 text-base outline-none"
            />
            <span
              className={cn(
                "pointer-events-none absolute right-4 text-xs tabular-nums transition-colors",
                trimmed.length > MAX_NAME
                  ? "text-destructive"
                  : "text-muted-foreground"
              )}
            >
              {trimmed.length}/{MAX_NAME}
            </span>
          </div>
          <AnimatePresence initial={false}>
            {(dirty || nameError) && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2, ease: EASE_STANDARD }}
                className="overflow-hidden"
              >
                <div className="border-border/60 flex items-center justify-between gap-3 border-t px-4 py-2.5">
                  <p
                    id={`${id}-name-hint`}
                    className={cn(
                      "text-xs",
                      nameError ? "text-destructive" : "text-muted-foreground"
                    )}
                  >
                    {nameError ?? "Unsaved changes"}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="rounded-full"
                      onClick={() => setDraft(null)}
                      disabled={saving === "name"}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      className="min-w-16 rounded-full"
                      disabled={
                        !dirty || Boolean(nameError) || saving === "name"
                      }
                    >
                      {saving === "name" ? (
                        <Loader2
                          className="size-4 animate-spin"
                          strokeWidth={2}
                        />
                      ) : (
                        "Save"
                      )}
                    </Button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </form>
      </Group>

      <Group
        label="Details"
        index={2}
        footer="Your username and email are set when you create your account."
      >
        {plan && (
          <Row label="Plan">
            <span className="truncate">{plan}</span>
            <Link
              href="/upgrade"
              onClick={onNavigate}
              className="text-muted-foreground hover:text-foreground ease-standard inline-flex shrink-0 items-center gap-1 rounded-full text-xs font-medium transition-colors duration-(--duration-hover)"
            >
              {user.plan && user.plan !== "free" ? "Manage" : "Upgrade"}
              <ChevronRight className="size-3.5" strokeWidth={1.8} />
            </Link>
          </Row>
        )}
        <Row label="Username">
          <span className="truncate">@{user.username}</span>
        </Row>
        {user.email && (
          <Row label="Email">
            <span className="min-w-0 truncate">{user.email}</span>
            <span
              className={cn(
                "inline-flex h-5 shrink-0 items-center gap-1 rounded-full px-2 text-[11px] font-medium",
                user.verified
                  ? "bg-success/12 text-success"
                  : "bg-warning/12 text-warning"
              )}
            >
              {user.verified && (
                <BadgeCheck className="size-3" strokeWidth={2} />
              )}
              {user.verified ? "Verified" : "Not verified"}
            </span>
            {user.membershipEmailVerificationAvailable &&
              !user.membershipEmailVerified && (
                <button
                  type="button"
                  onClick={() => void sendVerifyCode()}
                  disabled={sendingVerify}
                  aria-busy={sendingVerify || undefined}
                  className="bg-accent hover:bg-selected text-foreground focus-visible:ring-ring inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] disabled:opacity-60 pointer-coarse:min-h-11"
                >
                  {sendingVerify && (
                    <Loader2 className="size-3 animate-spin" strokeWidth={2} />
                  )}
                  {sendingVerify ? "Sending…" : "Verify"}
                </button>
              )}
          </Row>
        )}
      </Group>

      <MfaSettings />

      <Group
        label="Session"
        index={4}
        footer="Signs Orlon out on this device only."
      >
        <button
          type="button"
          onClick={handleSignOut}
          className="group/out hover:bg-accent active:bg-accent focus-visible:bg-accent flex min-h-12 w-full items-center gap-3 px-4 text-left text-[15px] transition-colors duration-(--duration-hover) outline-none"
        >
          <LogOut
            className="text-muted-icon size-[18px] transition-transform duration-(--duration-hover) group-hover/out:translate-x-0.5"
            strokeWidth={1.8}
          />
          Sign out
        </button>
      </Group>

      <DeleteAccount username={user.username} index={5} />
    </div>
  )
}
