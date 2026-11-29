import type { Metadata } from "next"
import { CodeView } from "./code-view"

export const metadata: Metadata = {
  title: "Orlon Code — a desktop coding client for your own projects",
  description:
    "Open a repo, keep the files local, and work the code next to the models. Orlon Code runs on Windows and Linux desktops with any model, plugins, MCP servers, custom agents and permissions.",
  keywords: [
    "Orlon Code",
    "desktop coding client",
    "AI coding agent",
    "MCP servers",
    "coding agents",
  ],
  openGraph: {
    title: "Orlon Code — a desktop coding client for your own projects",
    description:
      "Any model, parallel sessions, plugins, MCP servers, custom agents and skills. Orlon Code runs on Windows and Linux desktops.",
    type: "website",
    images: [{ url: "/og-orlon.png", width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Orlon Code — a desktop coding client for your own projects",
    description:
      "Any model, parallel sessions, plugins, MCP servers and custom agents, in one desktop window for Windows and Linux.",
    images: ["/og-orlon.png"],
  },
  other: {
    "page-type": "software",
    "site-kind": "software",
  },
}

export default function CodePage() {
  return <CodeView />
}
