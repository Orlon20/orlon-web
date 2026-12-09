/**
 * The private Orlon web pipeline lives behind a service binding. When that
 * binding is absent (local builds), unreachable, or returning a transient
 * gateway/upstream failure, the public chat API is a safe reduced-capability
 * fallback. Plan, permission, guest and usage failures must never be bypassed
 * this way.
 */
export function shouldUseDirectChat(result: {
  type: string
  status?: number
  code?: string
}) {
  if (result.type !== "error") return false
  if (
    result.status !== 404 &&
    result.status !== 502 &&
    result.status !== 503 &&
    result.status !== 504
  ) {
    return false
  }
  const code = result.code || ""
  return !code || code === "unreachable" || code === "fetch_failed"
}
