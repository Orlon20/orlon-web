import Link from "next/link"

import { JsonLd } from "@/components/seo/json-ld"
import { faqJsonLd, pageMetadata } from "@/lib/seo"
import { PublicArticle } from "../public-article"

export const metadata = pageMetadata({
  title: "FAQ",
  description:
    "Answers about Orlon accounts, models, sources, privacy, images, limits and the difference between Chat and Research.",
  path: "/faq",
})

const FAQ = [
  {
    question: "What is Orlon?",
    answer:
      "Orlon is a chat-first AI workspace. You can ask a question, research a current topic, write, code, create images or 3D models, and discover real opportunities from one conversation.",
  },
  {
    question: "Is Orlon free?",
    answer:
      "There is a free starting point with access to selected models and daily allowances. Paid plans add more usage and access to more models. The current plans and allowances are on the Plans page.",
  },
  {
    question: "Do I need an account to chat?",
    answer:
      "You can start a guest conversation, but an account is needed to keep chats, sync them to another device, use a plan, or keep generated images. Sign-in is also required for some features and models.",
  },
  {
    question: "How does web research work?",
    answer:
      "For questions that need current information, Orlon can search the web and read relevant pages before writing the answer. The reply shows the pages that informed it. If a page cannot be read or the evidence is thin, the answer should say so instead of inventing a source.",
  },
  {
    question: "Are the sources real?",
    answer:
      "Sources are drawn from pages actually returned or read during the request. Orlon does not invent citations, and a page that did not contribute should not be shown as support. Always open the original source for a decision that matters.",
  },
  {
    question: "What is Discover?",
    answer:
      "Discover is a searchable collection of public jobs, internships, grants, scholarships, hackathons and events. You can filter and save listings, then ask Orlon to help with an application. Listings can change or close, so confirm details at the source.",
  },
  {
    question: "What is the difference between Chat and Research?",
    answer:
      "Chat is the normal conversation for explanations, writing, code and thinking. Research is an explicit deeper search that can take longer, read more pages and use more of your allowance. Orlon may also search automatically for plainly current questions.",
  },
  {
    question: "Does Orlon train AI models on my chats?",
    answer:
      "Orlon does not train models on your conversations. Requests are processed by Orlon and the service providers needed to answer them; those providers have their own retention and training practices. The Privacy Policy explains this in more detail.",
  },
  {
    question: "Can I delete my chats or account?",
    answer:
      "Yes. You can delete saved chats in the app, and an account can be deleted from its account controls. Deleting an account removes the account, synced chat data and applicable public content through the deletion process. Some security and usage records may be retained as described in the Privacy Policy.",
  },
  {
    question: "Why does an answer sometimes take longer?",
    answer:
      "A model’s first words depend on the provider. Research also has to search and read before it can answer, which takes longer than a normal chat. Orlon shows the current stage rather than pretending the answer is ready.",
  },
]

export default function FaqPage() {
  return (
    <>
      <JsonLd data={faqJsonLd(FAQ)} />
      <PublicArticle
        title="Frequently asked questions"
        intro="Short answers about the product, sources, accounts, privacy and limits."
      >
        {FAQ.map((item) => (
          <section key={item.question}>
            <h2>{item.question}</h2>
            <p>{item.answer}</p>
          </section>
        ))}
        <p>
          Still need help? Read the <Link href="/help">Help page</Link> or{" "}
          <Link href="/contact">contact us</Link>.
        </p>
      </PublicArticle>
    </>
  )
}
