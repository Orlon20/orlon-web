import type { ChatLanguage } from "@/lib/chat-language"

const flags = {
  en: (
    <>
      <path fill="#012169" d="M0 0h24v16H0z" />
      <path stroke="#fff" strokeWidth="3.5" d="m0 0 24 16m0-16L0 16" />
      <path stroke="#c8102e" strokeWidth="1.25" d="m0 0 24 16m0-16L0 16" />
      <path stroke="#fff" strokeWidth="5" d="M12 0v16M0 8h24" />
      <path stroke="#c8102e" strokeWidth="3" d="M12 0v16M0 8h24" />
    </>
  ),
  es: (
    <>
      <path fill="#aa151b" d="M0 0h24v16H0z" />
      <path fill="#f1bf00" d="M0 4h24v8H0z" />
      <path fill="#aa151b" d="M6 6.5h3.5V9a1.75 1.75 0 0 1-3.5 0z" />
    </>
  ),
  fr: (
    <>
      <path fill="#002395" d="M0 0h8v16H0z" />
      <path fill="#fff" d="M8 0h8v16H8z" />
      <path fill="#ed2939" d="M16 0h8v16h-8z" />
    </>
  ),
  de: (
    <>
      <path fill="#000" d="M0 0h24v16H0z" />
      <path fill="#d00" d="M0 5.33h24v10.67H0z" />
      <path fill="#ffce00" d="M0 10.67h24V16H0z" />
    </>
  ),
  pt: (
    <>
      <path fill="#009c3b" d="M0 0h24v16H0z" />
      <path fill="#ffdf00" d="M12 2 22 8 12 14 2 8z" />
      <circle cx="12" cy="8" r="3.5" fill="#002776" />
      <path fill="#fff" d="M8.6 7.05c2.5-.24 4.67.48 6.82 1.95l-.34.74c-2.17-1.49-4.28-2.1-6.57-1.92z" />
    </>
  ),
} satisfies Record<ChatLanguage, React.ReactNode>

export function LanguageFlag({ language }: { language: ChatLanguage }) {
  return (
    <span aria-hidden="true" className="block h-3.5 w-[21px] shrink-0 overflow-hidden rounded-[3px] ring-1 ring-foreground/10">
      <svg focusable="false" viewBox="0 0 24 16" className="block size-full">
        {flags[language]}
      </svg>
    </span>
  )
}
