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
 *
 * `legalOnly` keeps the terms line and drops the accuracy reminder, for
 * workspaces that build something rather than hold a conversation.
 */
export function ComposerFooter({
  className,
  started = false,
  legalOnly = false,
}: {
  className?: string
  /** A guest has sent their first message (or a generation has begun). */
  started?: boolean
  /** Show only the legal notice, never the AI accuracy reminder. */
  legalOnly?: boolean
}) {
  const { account, isInitializing } = useOrlonAccount()
  const { accepted } = useTermsAcceptance()
  const signedIn = account.state === "signedIn" && !isInitializing
  // Acceptance is the gate for both cases. The empty guest welcome always
  // keeps the legal notice; once a guest sends, or a signed-in person is on
  // an accepted session, the accuracy reminder takes over.
  const showAccuracy = !legalOnly && accepted && (signedIn || started)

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
        <p
          className={cn(
            "text-muted-foreground absolute inset-x-0 top-1/2 mx-auto -translate-y-1/2 text-center text-[11px] leading-4 font-normal whitespace-nowrap",
            showAccuracy ? "pointer-events-none opacity-0" : "opacity-100"
          )}
          aria-hidden={showAccuracy}
          inert={showAccuracy}
        >
          By using Orlon, you accept our{" "}
          <Link
            href={TERMS_URL}
            target="_blank"
            rel="noopener noreferrer"
            // Readable, not decoration: the links carry the same weight as the
            // sentence around them, with a clear underline that survives a
            // hover and a keyboard focus ring.
            className="text-foreground hover:text-foreground focus-visible:ring-ring rounded-sm font-medium underline decoration-foreground/40 decoration-1 underline-offset-2 transition-colors outline-none hover:decoration-foreground/80 focus-visible:ring-[3px]"
          >
            Terms
          </Link>{" "}
          and{" "}
          <Link
            href={PRIVACY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-foreground hover:text-foreground focus-visible:ring-ring rounded-sm font-medium underline decoration-foreground/40 decoration-1 underline-offset-2 transition-colors outline-none hover:decoration-foreground/80 focus-visible:ring-[3px]"
          >
            Privacy Policy
          </Link>
          .
        </p>
        <p
          className={cn(
            "text-muted-foreground absolute inset-x-0 top-1/2 mx-auto -translate-y-1/2 text-center text-[11px] leading-4 font-normal whitespace-nowrap",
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
