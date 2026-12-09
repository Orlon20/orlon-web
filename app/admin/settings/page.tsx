"use client"

import { AdminConfirm } from "@/app/admin/admin-confirm"
import { useAdminPermissions } from "@/app/admin/admin-permissions"
import { AdminQueryError, AdminSkeleton } from "@/app/admin/admin-state"
import { AdminSelect, PageHead, Panel, SectionLocked } from "@/app/admin/admin-ui"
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
      <Panel
        title="What people can use"
        hint="Changes apply to new requests immediately."
        flush
      >
        <div className="divide-border/45 divide-y">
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
                className="hover:bg-accent/30 flex items-center gap-3 px-4 py-3 transition-colors sm:px-5"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium">{item.title}</p>
                  <p className="text-muted-foreground mt-0.5 text-xs leading-4.5">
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
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel
          title="Pause message"
          hint="Shown when chat or the website is paused."
        >
          <Input
            value={pauseMessage}
            onChange={(event) => setPauseMessage(event.target.value)}
            maxLength={160}
            placeholder="Orlon is taking a short break. Try again soon."
            aria-label="Pause message"
            className="h-9 text-[12.5px]"
            disabled={readOnly}
          />
          {!readOnly && (
            <SpecularButton
              className="bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:ring-ring ease-standard mt-3 inline-flex h-8 pointer-coarse:min-h-11 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] disabled:pointer-events-none disabled:opacity-50"
              onClick={savePauseMessage}
              disabled={action.isPending}
            >
              {action.isPending && (
                <Loader2 className="size-3.5 animate-spin" />
              )}
              Save message
            </SpecularButton>
          )}
        </Panel>

        <Panel
          title="Announcement"
          hint="A short banner shown across Orlon."
          action={<Megaphone className="text-muted-foreground size-4" strokeWidth={1.8} />}
        >
          <Input
            value={announcement}
            onChange={(event) => setAnnouncement(event.target.value)}
            maxLength={200}
            placeholder="New models are available"
            aria-label="Announcement"
            className="h-9 text-[12.5px]"
            disabled={readOnly}
          />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <AdminSelect
              value={level}
              onValueChange={setLevel}
              options={[
                { value: "info", label: "Info" },
                { value: "warn", label: "Heads-up" },
              ]}
              className="w-auto rounded-full px-3 text-xs pointer-coarse:text-base"
              aria-label="Announcement style"
              disabled={readOnly}
            />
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
                  className="h-8 pointer-coarse:min-h-11 rounded-full px-3"
                  disabled={action.isPending}
                >
                  {announcement ? "Publish" : "Clear"}
                </Button>
              </AdminConfirm>
            )}
            {data.announcement?.text &&
              announcement === data.announcement.text && (
                <span className="text-muted-foreground text-xs">
                  Live now
                </span>
              )}
          </div>
        </Panel>
      </div>

      {!readOnly && saved && (
        <p className="text-muted-foreground text-xs">{saved}</p>
      )}
      {!readOnly && action.isError && (
        <p className="text-destructive text-xs">{action.error.message}</p>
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
    <Panel
      title="Maintenance"
      hint="Run these after a settings change or when guests need their trial messages back."
    >
      <div className="flex flex-wrap gap-2">
        <AdminConfirm
          title="Give every guest their messages back?"
          description="Every device gets the full guest allowance again. Existing conversations are not deleted."
          confirmLabel="Reset guests"
          onConfirm={() => run("/guests/reset", "Guest messages reset.")}
        >
          <Button
            size="sm"
            variant="outline"
            className="h-8 pointer-coarse:min-h-11 rounded-full px-3 text-xs"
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
            className="h-8 pointer-coarse:min-h-11 rounded-full px-3 text-xs"
            disabled={action.isPending}
          >
            <RefreshCw className="size-3.5" strokeWidth={1.8} />
            Clear settings cache
          </Button>
        </AdminConfirm>
      </div>
      {message && (
        <p className="text-muted-foreground mt-2.5 text-xs">{message}</p>
      )}
      {action.isError && (
        <p className="text-destructive mt-2.5 text-xs">
          {action.error.message}
        </p>
      )}
    </Panel>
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
      <PageHead
        title="Controls"
        description="Feature switches, maintenance messages, and announcements."
      />
      <div className="border-warning/30 bg-warning/8 text-muted-foreground flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs leading-5">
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
