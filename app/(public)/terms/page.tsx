import Link from "next/link"

import {
  LEGAL_UPDATED,
  LEGAL_VERSION,
  SUPPORT_EMAIL,
  TERMS_SECTIONS,
  type LegalSection,
} from "@/lib/legal"
import { pageMetadata } from "@/lib/seo"
import { LegalNote, PublicArticle } from "../public-article"

export const metadata = pageMetadata({
  title: "Terms of Service",
  description:
    "The terms for using Orlon, including AI outputs, community images, plans and acceptable use.",
  path: "/terms",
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

export default function TermsPage() {
  return (
    <PublicArticle
      title="Terms of Service"
      intro={`Updated ${LEGAL_UPDATED} · Version ${LEGAL_VERSION}`}
      sections={TERMS_SECTIONS}
    >
      {TERMS_SECTIONS.map((section) => (
        <Section key={section.id} section={section} />
      ))}
      <LegalNote>
        Questions about these terms? Email{" "}
        <a href={`mailto:${SUPPORT_EMAIL}?subject=Orlon%20terms`}>
          {SUPPORT_EMAIL}
        </a>
        . See also the <Link href="/privacy">Privacy Policy</Link>.
      </LegalNote>
    </PublicArticle>
  )
}
