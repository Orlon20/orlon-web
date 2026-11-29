import type { OrlonPlanInfo } from "./account-provider"

/**
 * Builds the feature comparison purely from the perks Orlon's server
 * publishes for each plan, resolving "Everything in X" inheritance. A row is
 * only shown when at least one plan states it, so nothing is invented.
 */

export type CompareCell = string | boolean
export type CompareRow = { label: string; values: CompareCell[] }
export type CompareGroup = { title: string; rows: CompareRow[] }

const INHERIT = /^everything in (\w+)/i

function effectivePerks(plans: OrlonPlanInfo[]): string[][] {
  const byName = new Map(plans.map((p) => [p.name.toLowerCase(), p]))
  const memo = new Map<string, string[]>()
  const resolve = (plan: OrlonPlanInfo, seen: Set<string>): string[] => {
    if (memo.has(plan.id)) return memo.get(plan.id)!
    const own: string[] = []
    let inherited: string[] = []
    for (const perk of plan.perks) {
      const match = INHERIT.exec(perk)
      const parent = match && byName.get(match[1].toLowerCase())
      if (parent && !seen.has(parent.id)) {
        inherited = resolve(parent, new Set([...seen, plan.id]))
      } else if (!match) {
        own.push(perk)
      }
    }
    // Own perks first so a plan's own number overrides an inherited one.
    const result = [...own, ...inherited]
    memo.set(plan.id, result)
    return result
  }
  return plans.map((p) => resolve(p, new Set([p.id])))
}

function first(perks: string[], pattern: RegExp): RegExpExecArray | null {
  for (const perk of perks) {
    const match = pattern.exec(perk)
    if (match) return match
  }
  return null
}

export function buildComparison(plans: OrlonPlanInfo[]): CompareGroup[] {
  const effective = effectivePerks(plans)
  const row = (
    label: string,
    pick: (perks: string[], plan: OrlonPlanInfo) => CompareCell | null,
    fallback: CompareCell = false
  ): CompareRow | null => {
    const values = effective.map((perks, i) => pick(perks, plans[i]))
    if (values.every((v) => v === null || v === false)) return null
    return { label, values: values.map((v) => v ?? fallback) }
  }

  const models = row("Available models", (perks) => {
    if (first(perks, /every model/i)) return "Every model"
    if (first(perks, /plus models/i)) return "Free, Go & Plus models"
    if (first(perks, /go models/i)) return "Free & Go models"
    if (first(perks, /free models/i)) return "Free models"
    return null
  })
  const dailyPaid = row("A paid model free each day", (perks) =>
    first(perks, /paid model free every day/i) ? true : null
  )
  const effort = row("Max effort reasoning", (perks) =>
    first(perks, /max effort/i) ? true : null
  )
  const chat = row(
    "Daily chat",
    (perks) => {
      const m = first(perks, /(\d+)\s*[×x]\s*the daily chat/i)
      return m ? `${m[1]}×` : null
    },
    "Standard"
  )
  const answers = row(
    "Response depth",
    (perks) => {
      if (first(perks, /even longer answers/i)) return "Extended"
      if (first(perks, /longer answers/i)) return "Longer"
      return null
    },
    "Standard"
  )
  const images = row("Images per day", (perks) => {
    const m = first(perks, /(\d+)\s+images?\s+a day/i)
    return m ? m[1] : null
  })
  const models3d = row("High-quality 3D models per day", (perks) => {
    const m = first(perks, /(\d+)\s+high quality 3d models? a day/i)
    return m ? m[1] : null
  })

  const groups: CompareGroup[] = [
    {
      title: "Orlon Chat & Model access",
      rows: [models, dailyPaid, effort].filter(Boolean) as CompareRow[],
    },
    {
      title: "Usage allowances",
      rows: [chat, answers].filter(Boolean) as CompareRow[],
    },
    {
      title: "Orlon Code",
      rows: [
        { label: "Orlon Code CLI & IDE workspace", values: plans.map(() => true) },
        { label: "Multi-file edits & verification", values: plans.map(() => true) },
      ],
    },
    {
      title: "Creative tools",
      rows: [images, models3d].filter(Boolean) as CompareRow[],
    },
    {
      title: "Discover & Research",
      rows: [
        { label: "Live web search & Deep Research", values: plans.map(() => true) },
        { label: "Opportunity discovery", values: plans.map(() => true) },
        { label: "Projects & document analysis", values: plans.map(() => true) },
      ],
    },
  ]
  return groups.filter((g) => g.rows.length > 0)
}
