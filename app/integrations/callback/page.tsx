"use client"

import { OrlonIcon } from "@/components/icons/orlon"
import { Button } from "@/components/ui/button"
import { AlertCircle, ArrowLeft, Blocks, Check } from "lucide-react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { Suspense, useEffect, useState } from "react"

const TOOLKIT_LABELS: Record<string, string> = {
  gmail: "Gmail",
  googlecalendar: "Google Calendar",
  googledrive: "Google Drive",
  googlesheets: "Google Sheets",
  github: "GitHub",
  slack: "Slack",
  notion: "Notion",
  linear: "Linear",
  discord: "Discord",
  jira: "Jira",
  figma: "Figma",
  hubspot: "HubSpot",
  asana: "Asana",
  airtable: "Airtable",
}

function formatToolkitName(slug: string) {
  const normalized = slug.trim().toLowerCase()
  if (TOOLKIT_LABELS[normalized]) return TOOLKIT_LABELS[normalized]
  return normalized
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ") || "App"
}

function CallbackContent() {
  const params = useSearchParams()
  const toolkit = params.get("toolkit")?.trim().toLowerCase() || ""
  const status = params.get("status")?.toLowerCase() || "unknown"
  const isError =
    params.has("error") || ["error", "failed", "cancelled", "canceled"].includes(status)
  const [verification, setVerification] = useState<"checking" | "connected" | "unconfirmed">("checking")

  useEffect(() => {
    if (isError || !toolkit) return
    const controller = new AbortController()
    async function verifyConnection() {
      try {
        const response = await fetch("/api/integrations?refresh=1", { signal: controller.signal, cache: "no-store" })
        const data = response.ok ? await response.json() : null
        if (controller.signal.aborted) return
        const connected = Array.isArray(data?.connected) && data.connected.some(
          (app: { toolkitSlug?: string }) => app.toolkitSlug === toolkit
        )
        setVerification(connected ? "connected" : "unconfirmed")
        if (!connected) return
        const payload = { type: "orlon:integration-connected", toolkit, status }
        window.opener?.postMessage(payload, window.location.origin)
        const channel = new BroadcastChannel("orlon-integrations")
        channel.postMessage(payload)
        channel.close()
      } catch {
        if (!controller.signal.aborted) setVerification((current) => current === "connected" ? current : "unconfirmed")
      }
    }
    void verifyConnection()
    return () => controller.abort()
  }, [toolkit, status, isError])

  const appName = formatToolkitName(toolkit || "app")
  const connected = !isError && verification === "connected"
  const checking = Boolean(toolkit) && verification === "checking"

  return (
    <main className="bg-background text-foreground flex min-h-dvh w-full flex-1 flex-col items-center justify-center px-4 py-8 sm:p-6">
      <div className="border-border/70 bg-card w-full max-w-[380px] rounded-2xl border p-6 text-center shadow-[0_12px_36px_-16px_rgb(0_0_0/0.45)] sm:p-7">
        <div className="mb-4 flex items-center justify-center">
          <div className="relative grid size-14 place-items-center rounded-2xl border border-border/60 bg-muted/40">
            <OrlonIcon className="text-foreground size-6" />
            <span
              className={
                isError
                  ? "bg-destructive text-white border-card absolute -right-1.5 -bottom-1.5 grid size-6 place-items-center rounded-full border-2"
                  : connected
                    ? "bg-success text-white border-card absolute -right-1.5 -bottom-1.5 grid size-6 place-items-center rounded-full border-2"
                    : "hidden"
              }
            >
              {isError ? (
                <AlertCircle className="size-3.5" strokeWidth={2.2} />
              ) : (
                <Check className="size-3.5" strokeWidth={2.5} />
              )}
            </span>
          </div>
        </div>

        <h1 className="text-lg font-semibold tracking-tight">
          {isError ? `${appName} couldn't connect` : connected ? `${appName} connected` : checking ? `Checking ${appName} connection…` : "Connection not yet confirmed"}
        </h1>
        <p role="status" className="text-muted-foreground mt-1.5 text-[13.5px] leading-5">
          {isError
            ? "Authorization wasn't completed. Return to Orlon Apps to try again."
            : connected
              ? `You can close this window or manage ${appName} in Orlon Apps.`
              : checking
                ? "Orlon is checking whether authorization finished."
                : "Open Apps to check the connection before using it in chat."}
        </p>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button asChild className="min-h-10 rounded-full px-5 font-medium pointer-coarse:min-h-11 sm:min-h-9">
            <Link href="/">
              <ArrowLeft className="mr-1.5 size-4" strokeWidth={1.8} />
              Back to Orlon
            </Link>
          </Button>
          <Button
            asChild
            variant="secondary"
            className="min-h-10 rounded-full px-4 font-medium pointer-coarse:min-h-11 sm:min-h-9"
          >
            <Link href="/apps">
              <Blocks className="mr-1.5 size-4" strokeWidth={1.8} />
              Manage apps
            </Link>
          </Button>
        </div>
      </div>
    </main>
  )
}

export default function IntegrationCallbackPage() {
  return (
    <Suspense fallback={<main className="bg-background min-h-dvh w-full flex-1" />}>
      <CallbackContent />
    </Suspense>
  )
}
