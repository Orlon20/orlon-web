import Link from "next/link"

import { pageMetadata } from "@/lib/seo"
import { PublicArticle } from "../public-article"

export const metadata = pageMetadata({
  title: "Help",
  description:
    "How to use Orlon: chat, attachments, web research, Discover, projects, images, themes and account controls.",
  path: "/help",
})

export default function HelpPage() {
  return (
    <PublicArticle
      title="Help and how-to"
      intro="The short version: type in the composer, press Send, and refine from there. These notes cover the parts that are less obvious."
    >
      <h2>Start a conversation</h2>
      <p>
        Open <Link href="/">Orlon</Link>, type a message and press Enter or the send
        button. On a phone, tapping Send keeps the composer in place. Shift+Enter
        adds a new line. The model picker in the composer shows the current
        model and lets you choose another.
      </p>

      <h2>Attach a file or image</h2>
      <p>
        Use the plus button to add a photo, PDF, text or document. You can also
        paste an image or drop files onto the conversation on a desktop. When a
        model can see the attachment, the reply can refer to its contents. If
        it cannot, Orlon should say so rather than guess.
      </p>

      <h2>Ask for research</h2>
      <p>
        Questions about current prices, releases, schedules or news can use web
        research. Open the composer tools and choose a research depth when you
        want to be explicit. The answer shows its sources; a source that was
        opened but did not contribute should not be presented as support.
        Deep Research takes longer and uses more of your allowance.
      </p>

      <h2>Use Discover</h2>
      <p>
        <Link href="/discover">Discover</Link> searches public listings for jobs,
        internships, grants, scholarships, hackathons and events. Filter by
        category, location or deadline, save a listing, or ask Orlon to help
        with an application. Listings come from public sources and can change
        or close; confirm the details on the original page.
      </p>

      <h2>Keep work in projects</h2>
      <p>
        A project groups related chats and can carry instructions that apply to
        every chat inside it. Projects and saved chats are available from the
        sidebar. Private chat is a separate, temporary conversation that is not
        added to saved history.
      </p>

      <h2>Create an image or a 3D model</h2>
      <p>
        Use <Link href="/create/image">Create image</Link> for a new picture or an
        edit of a reference. Use <Link href="/create/3d">Create 3D</Link> to describe
        an object and work with the model in the browser. Generated results can
        be imperfect; check text, anatomy, measurements and anything important
        before using it.
      </p>

      <h2>Change how Orlon looks</h2>
      <p>
        Settings → Appearance has light, dark and AMOLED themes, accents and
        interaction preferences. A signed-in account can carry the same theme
        and accent to another device. Reduced-motion settings are respected
        throughout the interface.
      </p>

      <h2>Account and data controls</h2>
      <p>
        Sign in from the account menu to sync chats and keep your plan and
        preferences. You can sign out on one device, delete saved chats, or
        delete your account. For a privacy request, use the contact on the{" "}
        <Link href="/privacy">Privacy Policy</Link>.
      </p>

      <h2>Something is not working</h2>
      <p>
        Check your connection and try again. If a reply fails, the conversation
        shows a retry control rather than dropping your draft. For a repeated
        problem, email support from the <Link href="/contact">contact page</Link> and
        include what you were doing, the model and the approximate time.
      </p>
    </PublicArticle>
  )
}
