"use client"

import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { PRIVACY_URL, TERMS_URL } from "@/lib/orlon/terms"
import { useTermsAcceptance } from "@/lib/orlon/terms-provider"
import { useChatLanguage } from "@/lib/user-preference-store/device-values"
import Link from "next/link"

const legalLink =
  "text-foreground/80 hover:text-foreground rounded-sm whitespace-nowrap underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"

export function ComposerFooter() {
  const { language, controls } = useChatLanguage()
  const { account } = useOrlonAccount()
  const { accepted } = useTermsAcceptance()

  return (
    <footer
      lang={language}
      aria-label={controls.notice}
      className="text-muted-foreground shrink-0 px-4 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))] text-center text-[11px] leading-4"
    >
      {accepted || account.state === "signedIn" ? (
        <p className="text-balance">{controls.verify}</p>
      ) : (
        <p className="text-balance">
          {controls.legalLead}{" "}
          <Link href={TERMS_URL} target="_blank" rel="noopener noreferrer" className={legalLink}>
            {controls.terms}<span className="sr-only"> ({controls.newTab})</span>
          </Link>{" "}
          {controls.and}{" "}
          <Link href={PRIVACY_URL} target="_blank" rel="noopener noreferrer" className={legalLink}>
            {controls.privacy}<span className="sr-only"> ({controls.newTab})</span>
          </Link>
          .
        </p>
      )}
    </footer>
  )
}
