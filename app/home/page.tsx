import type { Metadata } from "next"
import { LandingView } from "./landing-view"

export const metadata: Metadata = {
  title: "Orlon Technologies — One place. Every possibility.",
  description:
    "Orlon Technologies builds useful, intelligent technology that helps people think, create, discover, and build.",
}

export default function HomeLandingPage() {
  return <LandingView />
}
