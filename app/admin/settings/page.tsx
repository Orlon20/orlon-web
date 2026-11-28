"use client"

import { AdminConfirm } from "@/app/admin/admin-confirm"
import { useAdminPermissions } from "@/app/admin/admin-permissions"
import { AdminQueryError, AdminSkeleton } from "@/app/admin/admin-state"
import { SectionLocked } from "@/app/admin/admin-ui"
import { useAdminAction, useAdminControls } from "@/app/admin/use-admin"
import { Button } from "@/components/ui/button"
import { SpecularButton } from "@/components/ui/specular-button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import type { AdminControls } from "@/lib/admin/types"
import { cn } from "@/lib/utils"
import { Loader2, Megaphone, RefreshCw, ShieldAlert, Users } from "lucide-react"
import { useState } from "react"

const SWITCHES = [
  {
    key: "signupsOpen",
    title: "New accounts",
    body: "People can create accounts. Existing people can always sign in.",
    confirmOff: false,
  },
  {
    key: "guestOpen",
    title: "Guest mode",
    body: "People can try Orlon without creating an account.",
    confirmOff: false,
  },
  {
    key: "voiceOpen",
    title: "Voice",
    body: "Speaking and listening in supported clients.",
    confirmOff: false,
  },
  {
    key: "imagesOpen",
    title: "Image generation",
    body: "Making and editing pictures. Turn off to stop image spending immediately.",
    confirmOff: true,
  },
  {
    key: "galleryOpen",
    title: "Community images",
    body: "Show and accept images generated in Orlon.",
    confirmOff: true,
  },
  {
    key: "webPaused",
    title: "Pause the website",
    body: "Show your pause message on the website while the app keeps working.",
    confirmOn: true,
    danger: true,
  },
  {
    key: "chatPaused",
    title: "Pause all chat",
    body: "Everyone sees your pause message instead of an answer. For emergencies.",
    confirmOn: true,
    danger: true,
  },
] as const

type ControlKey = (typeof SWITCHES)[number]["key"]

function ControlsPanel({
  data,
  readOnly = false,
}: {
  data: AdminControls
  readOnly?: boolean
}) {
  const action = useAdminAction()
  const [pauseMessage, setPauseMessage] = useState(
    data.controls.pauseMessage ?? ""
  )
  const [announcement, setAnnouncement] = useState(
    data.announcement?.text ?? ""
  )
  const [level, setLevel] = useState(data.announcement?.level ?? "info")
  const [saved, setSaved] = useState<string | null>(null)

  const on = (key: ControlKey) =>
    key === "chatPaused" || key === "webPaused"
      ? data.controls[key] === true
      : data.controls[key] !== false

  const setControl = async (key: ControlKey, value: boolean) => {
    setSaved(null)
    try {
      await action.mutateAsync({
        path: "/controls",
        body: { controls: { [key]: value } },
      })
      setSaved("Saved.")
    } catch {
      // The action error is rendered below.
    }
  }

  const savePauseMessage = async () => {
    setSaved(null)
    try {
      await action.mutateAsync({
        path: "/controls",
        body: { controls: { pauseMessage } },
      })
      setSaved("Pause message saved.")
    } catch {
      // The action error is rendered below.
    }
  }

  const publish = async (text: string) => {
    setSaved(null)
    await action.mutateAsync({
      path: "/controls",
      body: { announcement: { text, level } },
    })
    setSaved(text ? "Announcement published." : "Announcement cleared.")
  }

  return (
    <div className="space-y-4">
      <section className="border-border/60 bg-card overflow-hidden rounded-lg border">
        <div className="border-border/60 border-b px-3.5 py-2.5">
          <h2 className="text-[13px] font-semibold tracking-tight">
            What people can use
          </h2>
          <p className="text-muted-foreground mt-0.5 text-[10px]">
            Changes apply to new requests immediately.
          </p>
        </div>
        <div className="divide-border/60 divide-y">
          {SWITCHES.map((item) => {
            const checked = on(item.key)
            const needsConfirm =
              ("confirmOn" in item && item.confirmOn && !checked) ||
              ("confirmOff" in item && item.confirmOff && checked)
            const switchButton = (
              <Switch
                checked={checked}
                disabled={readOnly || action.isPending}
                onCheckedChange={
                  needsConfirm
                    ? () => undefined
                    : (next) => void setControl(item.key, next)
                }
                aria-label={item.title}
                className={cn(
                  "danger" in item &&
                    item.danger &&
                    checked &&
                    "data-[state=checked]:bg-destructive"
                )}
              />
            )
            return (
              <div
                key={item.key}
                className="flex items-center gap-3 px-3.5 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-medium">{item.title}</p>
                  <p className="text-muted-foreground mt-0.5 text-[10px] leading-4">
                    {item.body}
                  </p>
                </div>
                {readOnly ? (
                  switchButton
                ) : needsConfirm ? (
                  <AdminConfirm
                    title={`${checked ? "Turn off" : "Turn on"} ${item.title.toLowerCase()}?`}
                    description={
                      <p>
                        This changes the experience for everyone in Orlon. You
                        can reverse it from this page.
                      </p>
                    }
                    confirmLabel={checked ? "Turn off" : "Turn on"}
                    destructive={"danger" in item && Boolean(item.danger)}
                    onConfirm={() => setControl(item.key, !checked)}
                  >
                    <span>{switchButton}</span>
                  </AdminConfirm>
                ) : (
                  switchButton
                )}
              </div>
            )
          })}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="border-border/60 bg-card rounded-lg border p-3.5">
          <h2 className="text-[13px] font-semibold tracking-tight">
            Pause message
          </h2>
          <p className="text-muted-foreground mt-0.5 text-[10px] leading-5">
            Shown when chat or the website is paused.
          </p>
          <Input
            value={pauseMessage}
            onChange={(event) => setPauseMessage(event.target.value)}
            maxLength={160}
            placeholder="Orlon is taking a short break. Try again soon."
            className="mt-3 h-9 text-[12px]"
            disabled={readOnly}
          />
          {!readOnly && (
            <SpecularButton
              className="bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:ring-ring ease-standard mt-3 inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] disabled:pointer-events-none disabled:opacity-50"
              onClick={savePauseMessage}
              disabled={action.isPending}
            >
              {action.isPending && (
                <Loader2 className="size-3.5 animate-spin" />
              )}
              Save message
            </SpecularButton>
          )}
        </section>

        <section className="border-border/60 bg-card rounded-lg border p-3.5">
          <h2 className="flex items-center gap-1.5 text-[13px] font-semibold tracking-tight">
            <Megaphone className="size-3.5" strokeWidth={1.8} />
            Announcement
          </h2>
          <p className="text-muted-foreground mt-0.5 text-[10px] leading-5">
            A short banner shown in Orlon.
          </p>
          <Input
            value={announcement}
            onChange={(event) => setAnnouncement(event.target.value)}
            maxLength={200}
            placeholder="New models are available"
            className="mt-3 h-9 text-[12px]"
            disabled={readOnly}
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <select
              value={level}
              onChange={(event) => setLevel(event.target.value)}
              className="border-input bg-background focus-visible:ring-ring h-8 rounded-full border px-3 text-[11px] outline-none focus-visible:ring-[3px]"
              aria-label="Announcement style"
              disabled={readOnly}
            >
              <option value="info">Info</option>
              <option value="warn">Heads-up</option>
            </select>
            {!readOnly && (
              <AdminConfirm
                title={
                  announcement
                    ? "Publish this announcement?"
                    : "Clear the announcement?"
                }
                description={
                  <p>
                    {announcement
                      ? "Everyone using Orlon will see this banner."
                      : "The current banner will be removed."}
                  </p>
                }
                confirmLabel={announcement ? "Publish" : "Clear"}
                onConfirm={() => publish(announcement.trim())}
              >
                <Button
                  size="sm"
                  className="h-8 rounded-full px-3"
                  disabled={action.isPending}
                >
                  {announcement ? "Publish" : "Clear"}
                </Button>
              </AdminConfirm>
            )}
            {data.announcement?.text &&
              announcement === data.announcement.text && (
                <span className="text-muted-foreground text-[10px]">
                  Live now
                </span>
              )}
          </div>
        </section>
      </div>

      {!readOnly && saved && (
        <p className="text-muted-foreground text-[10px]">{saved}</p>
      )}
      {!readOnly && action.isError && (
        <p className="text-destructive text-[11px]">{action.error.message}</p>
      )}
    </div>
  )
}

function MaintenancePanel() {
  const action = useAdminAction()
  const [message, setMessage] = useState<string | null>(null)

  const run = async (path: string, done: string) => {
    setMessage(null)
    await action.mutateAsync({ path, body: {} })
    setMessage(done)
  }

  return (
    <section className="border-border/60 bg-card rounded-lg border p-3.5">
      <h2 className="text-[13px] font-semibold tracking-tight">Maintenance</h2>
      <p className="text-muted-foreground mt-0.5 text-[10px] leading-5">
        Run these after a settings change or when guests need their trial
        messages back.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <AdminConfirm
          title="Give every guest their messages back?"
          description="Every device gets the full guest allowance again. Existing conversations are not deleted."
          confirmLabel="Reset guests"
          onConfirm={() => run("/guests/reset", "Guest messages reset.")}
        >
          <Button
            size="sm"
            variant="outline"
            className="h-8 rounded-full px-3 text-[11px]"
            disabled={action.isPending}
          >
            <Users className="size-3.5" strokeWidth={1.8} />
            Reset guest messages
          </Button>
        </AdminConfirm>
        <AdminConfirm
          title="Clear the settings cache?"
          description="All Workers reload the latest plans and controls on the next request. Nothing is deleted."
          confirmLabel="Clear cache"
          onConfirm={() => run("/caches/clear", "Settings cache cleared.")}
        >
          <Button
            size="sm"
            variant="outline"
            className="h-8 rounded-full px-3 text-[11px]"
            disabled={action.isPending}
          >
            <RefreshCw className="size-3.5" strokeWidth={1.8} />
            Clear settings cache
          </Button>
        </AdminConfirm>
      </div>
      {message && (
        <p className="text-muted-foreground mt-2 text-[10px]">{message}</p>
      )}
      {action.isError && (
        <p className="text-destructive mt-2 text-[11px]">
          {action.error.message}
        </p>
      )}
    </section>
  )
}

export default function ControlsPage() {
  const { can, isOwner } = useAdminPermissions()
  const allowed = can("controls.view")
  const canManage = can("controls.manage")
  const canMaintain = isOwner || can("models.manage")
  const controls = useAdminControls(allowed)

  if (!allowed) {
    return (
      <SectionLocked
        title="Controls"
        detail="Ask the owner to add Controls to your admin access. Viewing is enough to see the switches; managing is needed to change them."
      />
    )
  }
  if (controls.isPending) {
    return <AdminSkeleton rows={4} />
  }
  if (controls.isError || !controls.data) {
    return (
      <AdminQueryError
        error={controls.error}
        onRetry={() => controls.refetch()}
      />
    )
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Controls</h1>
        <p className="text-muted-foreground mt-0.5 text-[12px] leading-5">
          Feature switches, maintenance messages, and announcements.
        </p>
      </div>
      <div className="border-warning/30 bg-warning/5 text-muted-foreground flex items-start gap-2 rounded-lg border px-3 py-2.5 text-[11px] leading-5">
        <ShieldAlert
          className="text-warning mt-0.5 size-3.5 shrink-0"
          strokeWidth={1.8}
        />
        {canManage
          ? "These controls affect everyone. Pausing chat or the website is reversible from this page."
          : "View-only access. Ask the owner for controls management to change these switches."}
      </div>
      <ControlsPanel data={controls.data} readOnly={!canManage} />
      {canMaintain && <MaintenancePanel />}
    </div>
  )
}
