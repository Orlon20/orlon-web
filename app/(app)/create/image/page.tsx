import { redirect } from "next/navigation"

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const incoming = await searchParams
  const query = new URLSearchParams({ tool: "image" })
  for (const key of ["prompt", "remix"]) {
    const value = incoming[key]
    if (typeof value === "string") query.set(key, value)
  }
  if (incoming.library === "1") query.set("images", "library")
  redirect(`/?${query}`)
}
