import Link from "next/link"

import { pageMetadata, SUPPORT_EMAIL } from "@/lib/seo"
import { PublicArticle } from "../public-article"

export const metadata = pageMetadata({
  title: "Contact",
  description:
    "Contact Orlon about an account, a purchase, privacy, security or a problem with the service.",
  path: "/contact",
})

export default function ContactPage() {
  return (
    <PublicArticle
      title="Contact Orlon"
      intro="For account, purchase, privacy, security or product questions, email us. Include the account username and the approximate time of the problem when you can."
    >
      <p>
        <a
          href={`mailto:${SUPPORT_EMAIL}?subject=Orlon%20support`}
          className="font-medium"
        >
          {SUPPORT_EMAIL}
        </a>
      </p>

      <h2>Privacy requests</h2>
      <p>
        For access, correction, deletion, portability or another privacy
        request, use the same address with “Privacy request” in the subject.
        We may ask for information needed to confirm that the request concerns
        your account. Do not send a password or a one-time sign-in code.
      </p>

      <h2>Security reports</h2>
      <p>
        Report a suspected vulnerability privately. Describe the affected page
        or endpoint, the steps to reproduce it, and the potential impact. Please
        do not access other people’s data, disrupt the service, or publish
        details before we have had a chance to investigate.
      </p>

      <h2>Before you write</h2>
      <p>
        The <Link href="/help">Help page</Link> covers attachments, research,
        Discover, projects, themes and account controls. The{" "}
        <Link href="/faq">FAQ</Link> answers common questions about plans, privacy
        and sources. For a listing, confirm the deadline and eligibility on the
        original source; Orlon cannot change a third-party listing.
      </p>

      <h2>Operator</h2>
      <p>
        Orlon is operated from Rhode Island, United States. The{" "}
        <Link href="/privacy">Privacy Policy</Link> and{" "}
        <Link href="/terms">Terms of Service</Link> describe the service in full.
      </p>
    </PublicArticle>
  )
}
