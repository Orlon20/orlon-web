"use client"

import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { PRIVACY_URL, TERMS_URL } from "@/lib/orlon/terms"
import { useTermsAcceptance } from "@/lib/orlon/terms-provider"
import Link from "next/link"

const legalLink =
  "text-foreground/80 hover:text-foreground rounded-sm whitespace-nowrap underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"

export function ComposerFooter() {
  const { account } = useOrlonAccount()
  const { accepted } = useTermsAcceptance()

  return (
    <footer
      aria-label="Orlon notice"
      className="text-muted-foreground shrink-0 px-4 pt-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))] text-center text-xs leading-4"
    >
      {accepted || account.state === "signedIn" ? (
        <p className="text-balance">Orlon can make mistakes. Verify important information.</p>
      ) : (
        <p className="text-balance">
          By using Orlon, you accept our{" "}
          <Link href={TERMS_URL} target="_blank" rel="noopener noreferrer" className={legalLink}>
            Terms
          </Link>{" "}
          and{" "}
          <Link href={PRIVACY_URL} target="_blank" rel="noopener noreferrer" className={legalLink}>
            Privacy Policy
          </Link>
          .
        </p>
      )}
    </footer>
  )
}
