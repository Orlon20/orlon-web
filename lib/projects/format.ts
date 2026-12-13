/** Project and chat dates are relative to local calendar days. */
export function formatProjectDate(iso: string, today = new Date()) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const days = Math.round((dayStart(today) - dayStart(date)) / 86_400_000)
  if (days <= 0) return "Today"
  if (days === 1) return "Yesterday"
  if (days < 7) return `${days} days ago`
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    ...(date.getFullYear() !== today.getFullYear() && { year: "numeric" }),
  })
}
