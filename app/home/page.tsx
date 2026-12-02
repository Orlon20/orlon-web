import type { Metadata } from "next"
import { SOCIAL_IMAGE } from "@/lib/seo"
import { LandingView } from "./landing-view"

const description = "Orlon Technologies builds AI tools for research, writing, and software development. Meet the company behind Orlon Chat and Orlon Code."

export const metadata: Metadata = {
  title: {
    absolute: "Orlon Technologies",
  },
  description,
  keywords: [
    "Orlon",
    "Orlon Technologies",
    "Orlon Chat",
    "Orlon Code",
  ],
  openGraph: {
    title: "Orlon Technologies",
    description,
    type: "website",
    images: [{ url: SOCIAL_IMAGE, width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Orlon Technologies",
    description,
    images: [SOCIAL_IMAGE],
  },
  other: {
    "page-type": "software",
    "site-kind": "software",
  },
}

export default function HomeLandingPage() {
  return <LandingView />
}
