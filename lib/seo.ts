import type { Metadata } from "next"

const DEFAULT_SITE_URL = "https://orlon.org"

/** Normalized to scheme + host: stray whitespace, paths, and duplicate
 * trailing slashes in the env value can never corrupt canonicals, and a
 * malformed value falls back instead of crashing `new URL()` callers. */
function normalizeSiteUrl(raw: string | undefined): string {
  try {
    return new URL((raw || DEFAULT_SITE_URL).trim()).origin
  } catch {
    return DEFAULT_SITE_URL
  }
}

export const SITE_URL = normalizeSiteUrl(process.env.NEXT_PUBLIC_SITE_URL)
export const SITE_NAME = "Orlon"
export const SOCIAL_IMAGE = "/og-orlon.jpg?v=earth-1"
export const IS_STAGING = (() => {
  try {
    const host = new URL(SITE_URL).hostname
    return (
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host.split(".").includes("staging") ||
      host.split(".").includes("preview")
    )
  } catch {
    return false
  }
})()
export const SUPPORT_EMAIL = "support@orlon.org"
/** Where people report bugs and get help. */
export const DISCORD_URL = "https://discord.gg/etYm7JRXSy"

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
      "Research with sources, write, code, generate images, build in 3D, and find opportunities in one app.",
    priority: 1,
    changeFrequency: "daily",
  },
  {
    path: "/landing",
    title: "Download Orlon",
    description:
      "Get Orlon Chat for the web and Android, and Orlon Code for Windows and Linux.",
    priority: 0.7,
    changeFrequency: "weekly",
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
  "/integrations",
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
      images: [
        {
          url: SOCIAL_IMAGE,
          width: 1200,
          height: 630,
          alt: "Think above and beyond. AI for chat, research, code and creativity.",
        },
      ],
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
  logo: `${SITE_URL}/icon-512.png?v=mark-3`,
  email: SUPPORT_EMAIL,
  sameAs: [DISCORD_URL],
}

export const websiteJsonLd = {
  "@type": "WebSite",
  "@id": `${SITE_URL}/#website`,
  url: `${SITE_URL}/`,
  name: SITE_NAME,
  description:
    "Research with sources, write, code, generate images, build in 3D, and find opportunities in one app.",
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
    "Orlon brings web research with citations, image generation, a 3D builder, projects, and saved chats into one app.",
  featureList: [
    "Chat with multiple AI models",
    "Web research with cited sources",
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
