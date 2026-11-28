import Link from "next/link"

import {
  LEGAL_UPDATED,
  LEGAL_VERSION,
  PRIVACY_SECTIONS,
  SUPPORT_EMAIL,
  type LegalSection,
} from "@/lib/legal"
import { pageMetadata } from "@/lib/seo"
import { LegalNote, PublicArticle } from "../public-article"

export const metadata = pageMetadata({
  title: "Privacy Policy",
  description:
    "How Orlon handles account information, chats, AI processing, device storage, retention and privacy requests.",
  path: "/privacy",
})

function Section({ section }: { section: LegalSection }) {
  return (
    <section id={section.id}>
      <h2>{section.title}</h2>
      {section.paragraphs.map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
      {section.links && (
        <ul>
          {section.links.map((link) => (
            <li key={link.href}>
              <a href={link.href} target="_blank" rel="noreferrer">
                {link.label}
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export default function PrivacyPage() {
  return (
    <PublicArticle
      title="Privacy Policy"
      intro={`Updated ${LEGAL_UPDATED} · Version ${LEGAL_VERSION}`}
      sections={PRIVACY_SECTIONS}
    >
      {PRIVACY_SECTIONS.map((section) => (
        <Section key={section.id} section={section} />
      ))}
      <LegalNote>
        Questions about this policy? Email{" "}
        <a href={`mailto:${SUPPORT_EMAIL}?subject=Privacy%20request`}>
          {SUPPORT_EMAIL}
        </a>
        . See also the <Link href="/terms">Terms of Service</Link>.
      </LegalNote>
    </PublicArticle>
  )
}
