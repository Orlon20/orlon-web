import { redirect } from "next/navigation"

/**
 * The marketing landing page is switched off. /home now opens the app, so an
 * old bookmark or an outbound link lands somewhere useful instead of on a
 * page that duplicates what / already does.
 */
export default function HomeLandingPage() {
  redirect("/")
}
