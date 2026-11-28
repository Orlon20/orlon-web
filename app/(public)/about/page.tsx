import Link from "next/link"

import { JsonLd } from "@/components/seo/json-ld"
import { pageMetadata, organizationJsonLd, softwareJsonLd } from "@/lib/seo"
import { PublicArticle } from "../public-article"

export const metadata = pageMetadata({
  title: "About",
  description:
    "What Orlon is, how the chat-first workspace works, and the principles behind its answers, sources and privacy.",
  path: "/about",
})

export default function AboutPage() {
  return (
    <>
      <JsonLd
        data={{ "@context": "https://schema.org", "@graph": [organizationJsonLd, softwareJsonLd] }}
      />
      <PublicArticle
        title="A chat-first workspace for thinking and making"
        intro="Orlon is an AI workspace built around one simple starting point: say what you want to do. It can answer, research, write, code, make pictures and help you find real opportunities."
      >
        <h2>Chat is the interface</h2>
        <p>
          You do not have to choose a tool before you start. Ask a question,
          paste a file, describe a picture or bring a project. Orlon chooses an
          appropriate model and keeps the conversation in one place. The model
          picker is there when you want a specific model; automatic routing is
          there when you do not.
        </p>

        <h2>What you can do</h2>
        <ul>
          <li>
            <strong>Chat.</strong> Work through a problem, write a draft, debug
            code, or think out loud with a model that can see images and files.
          </li>
          <li>
            <strong>Research.</strong> Ask for current information and get an
            answer with the pages it drew on. Sources are shown with the reply,
            and failed or unrelated searches are not presented as evidence.
          </li>
          <li>
            <strong>Discover.</strong> Search real jobs, internships, grants,
            scholarships, hackathons and events from public sources, then save
            the ones worth returning to.
          </li>
          <li>
            <strong>Create.</strong> Make an image from a description, edit a
            reference image, or build a 3D model in the browser.
          </li>
          <li>
            <strong>Projects and history.</strong> Keep conversations together,
            name a project, give it instructions, and come back to the work
            later.
          </li>
        </ul>

        <h2>How Orlon handles answers</h2>
        <p>
          A confident answer is not the same as a correct one. Orlon is
          designed to say when evidence is thin, show sources when it searched,
          and avoid inventing links, prices, dates or results. For decisions
          about health, money, safety or the law, check the original source and
          a qualified professional.
        </p>

        <h2>Privacy by default</h2>
        <p>
          Your chats are yours. Private chat keeps a conversation out of saved
          history, and account controls let you delete chats or your account.
          Read the <Link href="/privacy">Privacy Policy</Link> for the full picture,
          including which service providers process a request.
        </p>

        <h2>Built to stay out of the way</h2>
        <p>
          The interface is deliberately quiet: a composer, a conversation and
          the controls you need when you need them. Themes include light, dark
          and AMOLED, and the layout works on a phone as well as a desktop.
        </p>

        <p>
          Questions about the product? Read the <Link href="/help">Help page</Link> or{" "}
          <Link href="/contact">contact us</Link>.
        </p>
      </PublicArticle>
    </>
  )
}
