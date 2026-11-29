import type { Metadata } from "next"
import { SOCIAL_IMAGE } from "@/lib/seo"
import { LandingView } from "./landing-view"

export const metadata: Metadata = {
  title: {
    absolute: "Orlon Technologies",
  },
  description:
    "Software that helps people learn, make things, and write code.",
  keywords: [
    "Orlon",
    "Orlon Technologies",
    "Orlon Chat",
    "Orlon Code",
  ],
  openGraph: {
    title: "Orlon Technologies",
    description:
      "Software that helps people learn, make things, and write code.",
    type: "website",
    images: [{ url: SOCIAL_IMAGE, width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Orlon Technologies",
    description:
      "Software that helps people learn, make things, and write code.",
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
