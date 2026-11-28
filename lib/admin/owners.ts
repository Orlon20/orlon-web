/** Immutable Orlon account IDs allowed to own the console. */
export function ownerAccountIds() {
  const raw = [process.env.ORLON_ADMIN_OWNER, process.env.ORLON_ADMIN_OWNERS]
    .filter(Boolean)
    .join(",")
  return new Set(
    raw
      .split(/[,\s]+/)
      .map((value) => value.trim())
      .filter((value) => /^\d{10,16}$/.test(value))
  )
}
