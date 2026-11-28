"use client"

import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { PRIVACY_URL, TERMS_URL } from "@/lib/orlon/terms"
import { useTermsAcceptance } from "@/lib/orlon/terms-provider"
import { cn } from "@/lib/utils"
import Link from "next/link"

import { COMPOSER_MAX_WIDTH } from "./composer-styles"

/**
 * The small line under every composer.
 *
 * A signed-out visitor sees the legal links until they send their first
 * message; sending records acceptance, so the line becomes the short AI
 * accuracy reminder. A signed-in session that carries the current acceptance
 * (recorded when signing in) sees the accuracy reminder all the time.
 *
 * It is part of the composer block, not a fixed page footer, so it rises and
 * falls with the input. Both messages share one reserved-height stack so the
 * composer never moves when the state changes.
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
  // Acceptance is the gate for both cases. The empty guest welcome always
  // keeps the legal notice; once a guest sends, or a signed-in person is on
  // an accepted session, the accuracy reminder takes over.
  const showAccuracy = accepted && (signedIn || started)

  return (
    <div
      className={cn(
        "relative w-full px-3 pt-2 pb-[calc(8px+env(safe-area-inset-bottom))] max-md:in-data-[keyboard=open]:hidden md:px-6",
        className
      )}
    >
      <div
        className={cn(
          "relative mx-auto flex min-h-8 w-full items-center justify-center sm:min-h-5",
          COMPOSER_MAX_WIDTH
        )}
      >
        <p
          className={cn(
            "text-muted-foreground absolute inset-x-0 top-1/2 mx-auto max-w-[34rem] -translate-y-1/2 px-1 text-center text-[11px] leading-4 font-normal tracking-[-0.005em] text-balance transition-opacity duration-200 motion-reduce:transition-none",
            showAccuracy ? "pointer-events-none opacity-0" : "opacity-100"
          )}
          aria-hidden={showAccuracy}
          inert={showAccuracy}
        >
          By messaging Orlon, you agree to our{" "}
          <Link
            href={TERMS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-foreground/75 hover:text-foreground underline underline-offset-2 transition-colors"
          >
            Terms
          </Link>{" "}
          and have read our{" "}
          <Link
            href={PRIVACY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-foreground/75 hover:text-foreground underline underline-offset-2 transition-colors"
          >
            Privacy Policy
          </Link>
          .
        </p>
        <p
          className={cn(
            "text-muted-foreground absolute inset-x-0 top-1/2 mx-auto max-w-[34rem] -translate-y-1/2 px-1 text-center text-[11px] leading-4 font-normal tracking-[-0.005em] text-balance transition-opacity duration-200 motion-reduce:transition-none",
            showAccuracy ? "opacity-100" : "pointer-events-none opacity-0"
          )}
          aria-hidden={!showAccuracy}
          inert={!showAccuracy}
        >
          Orlon can make mistakes. Verify important information.
        </p>
      </div>
    </div>
  )
}
