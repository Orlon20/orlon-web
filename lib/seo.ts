import type { Metadata } from "next"

export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://orlon.org"
).replace(/\/$/, "")
export const SITE_NAME = "Orlon"
export const SOCIAL_IMAGE = "/og-orlon.png?v=brand-20261128"
export const IS_STAGING = SITE_URL.includes("staging.")
export const SUPPORT_EMAIL = "sorlon.contusion395@passinbox.com"

export type PublicPage = {
  path: string
  title: string
  description: string
  priority: number
  changeFrequency: "daily" | "weekly" | "monthly" | "yearly"
}

/** Only pages that are public, canonical and worth indexing. */
export const PUBLIC_PAGES: PublicPage[] = [
  {
    path: "/",
    title: "Orlon | AI for Chat, Research, Code & Creativity",
    description:
      "A chat-first AI workspace for research with sources, writing, code, images, 3D ideas and opportunity discovery.",
    priority: 1,
    changeFrequency: "daily",
  },
  {
    path: "/about",
    title: "About",
    description:
      "What Orlon is, how the chat-first workspace works, and the principles behind its answers, sources and privacy.",
    priority: 0.8,
    changeFrequency: "monthly",
  },
  {
    path: "/help",
    title: "Help",
    description:
      "How to use Orlon: chat, attachments, web research, Discover, projects, images, themes and account controls.",
    priority: 0.7,
    changeFrequency: "monthly",
  },
  {
    path: "/faq",
    title: "FAQ",
    description:
      "Answers about Orlon accounts, models, sources, privacy, images, limits and the difference between Chat and Research.",
    priority: 0.7,
    changeFrequency: "monthly",
  },
  {
    path: "/contact",
    title: "Contact",
    description:
      "Contact Orlon about an account, a purchase, privacy, security or a problem with the service.",
    priority: 0.5,
    changeFrequency: "yearly",
  },
  {
    path: "/upgrade",
    title: "Plans & Pricing",
    description:
      "Orlon plans, allowances and model access. Start free or choose a plan with more usage.",
    priority: 0.6,
    changeFrequency: "monthly",
  },
  {
    path: "/terms",
    title: "Terms of Service",
    description:
      "The terms for using Orlon, including AI outputs, community images, plans and acceptable use.",
    priority: 0.3,
    changeFrequency: "yearly",
  },
  {
    path: "/privacy",
    title: "Privacy Policy",
    description:
      "How Orlon handles account information, chats, AI processing, device storage, retention and privacy requests.",
    priority: 0.3,
    changeFrequency: "yearly",
  },
]

export function canonical(path: string) {
  return path === "/" ? SITE_URL : `${SITE_URL}${path}`
}

export function sitemapEntries() {
  if (IS_STAGING) return []
  const lastModified = new Date("2026-11-27T00:00:00.000Z")
  return PUBLIC_PAGES.map((page) => ({
    url: canonical(page.path),
    lastModified,
    changeFrequency: page.changeFrequency,
    priority: page.priority,
  }))
}

const PRIVATE_PATHS = [
  "/api/",
  "/c/",
  "/p/",
  "/saved",
  "/projects",
  "/auth",
  "/admin",
  "/create/",
  "/share/",
  "/chat",
]

export function robotsText(): string {
  if (IS_STAGING) return "User-agent: *\nDisallow: /\n"
  const disallow = PRIVATE_PATHS.map((path) => `Disallow: ${path}`).join("\n")
  return [
    "User-agent: *",
    "Allow: /",
    disallow,
    "",
    "User-agent: GPTBot",
    "User-agent: OAI-SearchBot",
    "User-agent: ChatGPT-User",
    "User-agent: ClaudeBot",
    "User-agent: Claude-SearchBot",
    "User-agent: PerplexityBot",
    "User-agent: Google-Extended",
    "User-agent: Bingbot",
    "Allow: /",
    disallow,
    "",
    `Host: ${new URL(SITE_URL).host}`,
    `Sitemap: ${SITE_URL}/sitemap.xml`,
    "",
  ].join("\n")
}

export function pageMetadata({
  title,
  description,
  path,
  absoluteTitle = false,
  type = "website",
}: {
  title: string
  description: string
  path: string
  absoluteTitle?: boolean
  type?: "website" | "article"
}): Metadata {
  const url = canonical(path)
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type,
      siteName: SITE_NAME,
      title,
      description,
      url,
      images: [{ url: SOCIAL_IMAGE, width: 1200, height: 630, alt: SITE_NAME }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [SOCIAL_IMAGE],
    },
    robots: IS_STAGING
      ? { index: false, follow: false }
      : { index: true, follow: true },
  }
}

export function noIndexMetadata(title: string, description?: string): Metadata {
  return {
    title,
    ...(description ? { description } : {}),
    robots: { index: false, follow: false, nocache: true },
  }
}

export const organizationJsonLd = {
  "@type": "Organization",
  "@id": `${SITE_URL}/#organization`,
  name: SITE_NAME,
  url: `${SITE_URL}/`,
  logo: `${SITE_URL}/icon-512.png`,
  email: SUPPORT_EMAIL,
  sameAs: ["https://discord.gg/etYm7JRXSy"],
}

export const websiteJsonLd = {
  "@type": "WebSite",
  "@id": `${SITE_URL}/#website`,
  url: `${SITE_URL}/`,
  name: SITE_NAME,
  description:
    "A chat-first AI workspace for research with sources, writing, code, images, 3D ideas and opportunity discovery.",
  inLanguage: "en",
  publisher: { "@id": `${SITE_URL}/#organization` },
}

export const softwareJsonLd = {
  "@type": "SoftwareApplication",
  "@id": `${SITE_URL}/#app`,
  name: SITE_NAME,
  applicationCategory: "ProductivityApplication",
  operatingSystem: "Web, Android",
  url: `${SITE_URL}/`,
  description:
    "Orlon is an AI chat workspace with web research and citations, Discover listings, image generation, a 3D builder, projects and saved chats.",
  featureList: [
    "Chat with multiple AI models",
    "Web research with cited sources",
    "Discover jobs, internships, grants and events",
    "Create images and 3D models",
    "Projects and saved conversations",
    "Light, dark and AMOLED themes",
  ],
  publisher: { "@id": `${SITE_URL}/#organization` },
}

export const homeJsonLd = {
  "@context": "https://schema.org",
  "@graph": [organizationJsonLd, websiteJsonLd, softwareJsonLd],
}

export function faqJsonLd(items: { question: string; answer: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  }
}
