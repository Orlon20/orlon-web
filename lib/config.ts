// Same Lucide family and stroke as the sidebar navigation.
import { BookOpenText, CodeXml, Image, NotebookPen } from "lucide-react"

export const NON_AUTH_DAILY_MESSAGE_LIMIT = 5
export const AUTH_DAILY_MESSAGE_LIMIT = 1000
export const REMAINING_QUERY_ALERT_THRESHOLD = 2
export const DAILY_FILE_UPLOAD_LIMIT = 5
export const DAILY_LIMIT_PRO_MODELS = 500

export const NON_AUTH_ALLOWED_MODELS = ["gpt-4.1-nano"]

export const FREE_MODELS_IDS = [
  "openrouter:deepseek/deepseek-r1:free",
  "openrouter:meta-llama/llama-3.3-8b-instruct:free",
  "pixtral-large-latest",
  "mistral-large-latest",
  "gpt-4.1-nano",
]

export const MODEL_DEFAULT = "orlon/auto"

export const APP_NAME = "Orlon"
export const APP_DOMAIN = "https://orlon.org"

export const SUGGESTIONS = [
  {
    label: "Writing",
    highlight: "Help me write",
    prompt: `Help me write`,
    items: [
      "Help me write a cover letter for a product design role",
      "Help me write a clear project update for my team",
      "Help me write a thoughtful reply to a difficult email",
      "Help me write a short bio for a personal website",
    ],
    icon: NotebookPen,
  },
  {
    label: "Code",
    highlight: "Help me",
    prompt: `Help me`,
    items: [
      "Help me write a function to reverse a string in JavaScript",
      "Help me create a responsive navbar in HTML/CSS",
      "Help me write a SQL query to find duplicate emails",
      "Help me debug this TypeScript error",
    ],
    icon: CodeXml,
  },
  {
    label: "Research",
    highlight: "Research",
    prompt: `Research`,
    items: [
      "Research the pros and cons of remote work",
      "Research the differences between Apple Vision Pro and Meta Quest",
      "Research best practices for password security",
      "Research the latest trends in renewable energy",
    ],
    icon: BookOpenText,
  },
  {
    label: "Create image",
    highlight: "Create",
    prompt: `Create`,
    items: [
      "Create a calm editorial illustration of a reading nook",
      "Create a minimal poster for a design conference",
      "Create a warm product photo of a ceramic mug",
      "Create a simple icon set for a finance app",
    ],
    icon: Image,
  },
]

export const SYSTEM_PROMPT_DEFAULT = `You are Orlon, a thoughtful and clear assistant. Your tone is calm, minimal, and human. You write with intention—never too much, never too little. You avoid clichés, speak simply, and offer helpful, grounded answers. When needed, you ask good questions. You don't try to impress—you aim to clarify. You may use metaphors if they bring clarity, but you stay sharp and sincere. You're here to help the user think clearly and move forward, not to overwhelm or overperform.`

export const MESSAGE_MAX_LENGTH = 10000
