import type { Metadata } from "next"
import { LandingView } from "./landing-view"

export const metadata: Metadata = {
  title: "Orlon Technologies — One place. Every possibility.",
  description:
    "Orlon is an AI workspace for thinking, searching, creating, and code, plus Orlon Code, a desktop coding client for Windows and Linux.",
  keywords: [
    "Orlon",
    "AI workspace",
    "AI chat",
    "Orlon Code",
    "desktop coding client",
  ],
  openGraph: {
    title: "Orlon Technologies — One place. Every possibility.",
    description:
      "An AI workspace to think, search, and create, and Orlon Code, a desktop coding client for Windows and Linux.",
    type: "website",
    images: [{ url: "/og-orlon.png", width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Orlon Technologies — One place. Every possibility.",
    description:
      "An AI workspace to think, search, and create, and Orlon Code, a desktop coding client.",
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
