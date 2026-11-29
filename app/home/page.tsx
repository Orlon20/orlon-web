import type { Metadata } from "next"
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
    images: [{ url: "/og-orlon.png", width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Orlon Technologies",
    description:
      "Software that helps people learn, make things, and write code.",
    images: ["/og-orlon.png"],
  },
  other: {
    "page-type": "software",
    "site-kind": "software",
  },
}

export default function HomeLandingPage() {
  return <LandingView />
}
