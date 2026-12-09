/** A readable name for a model id: the catalog's name, else a tidied id. */
export function modelDisplayName(
  id: string | null | undefined,
  catalog: readonly { id: string; name?: string }[]
): string | null {
  if (!id) return null
  const known = catalog.find((model) => model.id === id)?.name
  if (known) return known
  const tail = id.split("/").pop() ?? id
  const words = tail.replace(/[-_:]+/g, " ").trim()
  if (!words) return null
  if (/^auto$/i.test(words)) return "Orlon"
  return words.replace(/\b([a-z])/g, (c) => c.toUpperCase())
}
