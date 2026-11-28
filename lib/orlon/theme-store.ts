import {
  isAccentId,
  isThemeId,
  type AccentId,
  type ThemeId,
} from "@/lib/theme"
import { d1, d1Mutate, d1Read } from "@/lib/server/d1"

export type AccountTheme = {
  theme: ThemeId | null
  accent: AccentId | null
  updatedAt: number
}

type Stored = { theme?: ThemeId; accent?: AccentId; updatedAt: number }

const keyFor = (id: string | number) => `theme:${String(id)}`

function clean(value: unknown): Stored | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  const record = value as Record<string, unknown>
  const theme = isThemeId(record.theme) ? record.theme : undefined
  const accent = isAccentId(record.accent) ? record.accent : undefined
  if (!theme && !accent) return null
  return {
    ...(theme ? { theme } : {}),
    ...(accent ? { accent } : {}),
    updatedAt:
      typeof record.updatedAt === "number" ? record.updatedAt : Date.now(),
  }
}

/** Read a person's saved appearance on the server, when D1 is available. */
export async function getAccountTheme(
  id: string | number
): Promise<AccountTheme | null> {
  if (!(await d1())) return null
  const row = await d1Read<Stored>(keyFor(id))
  const value = row?.value ? clean(row.value) : null
  return value
    ? {
        theme: value.theme ?? null,
        accent: value.accent ?? null,
        updatedAt: value.updatedAt,
      }
    : null
}

/** Merge one or both appearance choices and return the server's answer. */
export async function saveAccountTheme(
  id: string | number,
  patch: { theme?: ThemeId; accent?: AccentId }
): Promise<AccountTheme> {
  const now = Date.now()
  return d1Mutate<Stored, AccountTheme>(
    keyFor(id),
    { updatedAt: now },
    (current) => {
      const next: Stored = {
        ...current,
        ...(patch.theme ? { theme: patch.theme } : {}),
        ...(patch.accent ? { accent: patch.accent } : {}),
        updatedAt: now,
      }
      return {
        value: next,
        result: {
          theme: next.theme ?? null,
          accent: next.accent ?? null,
          updatedAt: next.updatedAt,
        },
      }
    }
  )
}
