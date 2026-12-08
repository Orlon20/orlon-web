"use client"

import { Button } from "@/components/ui/button"
import { CheckCircle2, ArrowLeft } from "lucide-react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { Suspense, useEffect, useState } from "react"

function CallbackContent() {
  const params = useSearchParams()
  const toolkit = params.get("toolkit") || "app"
  const status = params.get("status") || "connected"
  const [closed, setClosed] = useState(false)

  useEffect(() => {
    const payload = { type: "orlon:integration-connected", toolkit, status }
    try {
      if (window.opener && !window.opener.closed) {
        window.opener.postMessage(payload, window.location.origin)
      }
    } catch {
      // Ignore cross-window access issues.
    }
    try {
      const channel = new BroadcastChannel("orlon-integrations")
      channel.postMessage(payload)
      channel.close()
    } catch {
      // Ignore BroadcastChannel unavailability.
    }

    const timer = window.setTimeout(() => {
      try {
        if (window.opener && !window.opener.closed) {
          window.close()
          setClosed(true)
        }
      } catch {
        // Browsers may block closing non-script-opened tabs.
      }
    }, 900)
    return () => window.clearTimeout(timer)
  }, [toolkit, status])

  const titleCase = toolkit.charAt(0).toUpperCase() + toolkit.slice(1)

  return (
    <main className="bg-background text-foreground flex min-h-dvh items-center justify-center p-6">
      <div className="border-border bg-card w-full max-w-sm rounded-2xl border p-6 text-center shadow-sm">
        <div className="bg-success/10 text-success mx-auto mb-3 grid size-11 place-items-center rounded-full">
          <CheckCircle2 className="size-6" strokeWidth={1.8} />
        </div>
        <h1 className="text-base font-semibold">{titleCase} connected</h1>
        <p className="text-muted-foreground mt-1.5 text-sm leading-5">
          {closed
            ? "You can close this tab and return to Orlon."
            : "Returning to Orlon… Your connected app is ready to use in chat."}
        </p>
        <div className="mt-5 flex justify-center">
          <Button asChild size="sm" className="rounded-lg">
            <Link href="/">
              <ArrowLeft className="mr-1.5 size-4" />
              Back to Orlon
            </Link>
          </Button>
        </div>
      </div>
    </main>
  )
}

export default function IntegrationCallbackPage() {
  return (
    <Suspense fallback={<main className="bg-background min-h-dvh" />}>
      <CallbackContent />
    </Suspense>
  )
}
