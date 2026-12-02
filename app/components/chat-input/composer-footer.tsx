"use client"

import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { PRIVACY_URL, TERMS_URL } from "@/lib/orlon/terms"
import { useTermsAcceptance } from "@/lib/orlon/terms-provider"
import { cn } from "@/lib/utils"
import Link from "next/link"
import { COMPOSER_MAX_WIDTH } from "./composer-styles"

/**
 * The terms line, directly under the quick-action pills.
 *
 * It used to sit in a strip pinned to the bottom of the window, which put a
 * permanent band under the composer and made the bottom edge feel cramped. It
 * belongs with the pills: same block, immediately beneath them, so the space
 * below the composer stays empty and the page breathes.
 *
 * It shows until terms are accepted. Sending a first message records
 * acceptance, and a signed-in session carries its own, so it then disappears
 * and the accuracy reminder takes over (see ComposerFooter).
 */
export function ComposerLegal({ className }: { className?: string }) {
  const { account, isInitializing } = useOrlonAccount()
  const { accepted } = useTermsAcceptance()
  const signedIn = account.state === "signedIn" && !isInitializing
  // Acceptance is the gate: sending a first message records it, and signing in
  // carries it, so once it is set there is nothing left to disclose here and
  // the accuracy reminder takes over below the composer.
  if (accepted || signedIn) return null

  return (
    <p
      className={cn(
        // 11px and deliberately quiet. The links carry the same size but a
        // brighter tone and an underline, so they stay findable without
        // making the whole line read as a link.
        "text-center text-[11px] leading-4 font-normal text-[#666666]",
        className
      )}
    >
      By using Orlon, you accept our{" "}
      <Link
        href={TERMS_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="focus-visible:ring-ring rounded-sm text-[#8a8a8a] underline decoration-1 underline-offset-2 transition-colors outline-none hover:text-[#a3a3a3] focus-visible:ring-[3px]"
      >
        Terms
      </Link>{" "}
      and{" "}
      <Link
        href={PRIVACY_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="focus-visible:ring-ring rounded-sm text-[#8a8a8a] underline decoration-1 underline-offset-2 transition-colors outline-none hover:text-[#a3a3a3] focus-visible:ring-[3px]"
      >
        Privacy Policy
      </Link>
      .
    </p>
  )
}

/**
 * The AI accuracy reminder under the composer.
 *
 * Only shown once terms are accepted and the person is signed in or has sent
 * something, which is exactly when the terms line above the composer is gone.
 * It keeps a reserved height so the composer never moves when the state
 * changes, and it is absent entirely on a fresh guest screen.
 */
export function ComposerFooter({
  className,
  started = false,
}: {
  className?: string
  /** A guest has sent their first message (or a generation has begun). */
  started?: boolean
}) {
  const { account, isInitializing } = useOrlonAccount()
  const { accepted } = useTermsAcceptance()
  const signedIn = account.state === "signedIn" && !isInitializing
  const show = accepted && (signedIn || started)

  if (!show) return null

  return (
    <div
      className={cn(
        "relative w-full px-3 pt-2 pb-[calc(8px+env(safe-area-inset-bottom))] md:px-6",
        className
      )}
    >
      <div
        className={cn(
          "relative mx-auto flex min-h-5 w-full items-center justify-center",
          COMPOSER_MAX_WIDTH
        )}
      >
        <p className="text-muted-foreground text-center text-[11px] leading-4 font-normal">
          Orlon can make mistakes. Verify important information.
        </p>
      </div>
    </div>
  )
}
