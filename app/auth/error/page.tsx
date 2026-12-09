"use client"

import { Button } from "@/components/ui/button"
import { ArrowLeft } from "@phosphor-icons/react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { Suspense } from "react"

export const dynamic = "force-dynamic"

// Create a separate component that uses useSearchParams
function AuthErrorContent() {
  const searchParams = useSearchParams()
  // Provider text never reaches the page. Guests only need to know what
  // happened and what they can do next; the server keeps the diagnostic.
  const reason = (searchParams.get("message") || "").toLowerCase()
  const message = /cancel|denied/.test(reason)
    ? "Sign-in was cancelled. Try again when you're ready."
    : /expired|invalid|already used|missing authentication code/.test(reason)
      ? "That sign-in link has expired or was already used. Try again."
      : /supabase|not enabled|configuration|missing user info/.test(reason)
        ? "Sign-in isn't available right now. Try again in a moment."
        : "That sign-in didn't finish. Try again."

  return (
    <div className="w-full max-w-md space-y-8">
      <div className="text-center">
        <h1 className="text-foreground text-3xl font-medium tracking-tight sm:text-4xl">
          Couldn&apos;t sign you in
        </h1>
        <div className="bg-destructive/10 mt-6 rounded-2xl p-4">
          <p className="text-destructive text-sm leading-5">{message}</p>
        </div>
        <div className="mt-8">
          <Button
            variant="secondary"
            className="w-full rounded-full text-base sm:text-base"
            size="lg"
            asChild
          >
            <Link href="/auth">Try again</Link>
          </Button>
        </div>
      </div>
    </div>
  )
}

export default function AuthErrorPage() {
  return (
    <div className="bg-background text-foreground flex h-dvh w-full flex-1 flex-col">
      {/* Header */}
      <header className="p-4">
        <Link
          href="/"
          className="hover:bg-accent inline-flex items-center gap-1 rounded-xl px-2 py-1 transition-colors"
        >
          <ArrowLeft className="text-muted-icon size-5" />
          <span className="font-base ml-2 hidden text-sm sm:inline-block">
            Back to Chat
          </span>
        </Link>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-4 sm:px-6">
        <Suspense fallback={<div>Loading...</div>}>
          <AuthErrorContent />
        </Suspense>
      </main>

      <footer className="text-muted-foreground py-6 text-center text-sm">
        <p>
          Need help? {/* @todo */}
          <a
            href="mailto:support@orlon.org"
            className="text-foreground/80 hover:underline"
          >
            Contact Support
          </a>
        </p>
      </footer>
    </div>
  )
}
