/**
 * A soft brake on guest usage, per client address and per server instance.
 *
 * Guests are identified by an anonymous Supabase session, and anonymous
 * sign-in is free, so the per-user daily limit alone can be reset by signing
 * up again. This caps how much one address can spend before a real account is
 * needed. It is deliberately generous (the per-user limit is 5) so shared
 * addresses such as offices and mobile networks keep working.
 *
 * Limits are in-memory, so they apply per instance and reset on redeploy; they
 * are a speed bump, not a ledger. Addresses come from the proxy headers, which
 * must be overwritten at the edge by the deployment for this to be meaningful.
 */
const WINDOW_MS = 24 * 60 * 60 * 1000
const GUEST_MESSAGES_PER_ADDRESS = 40
const MAX_ADDRESSES = 5000

const spent = new Map<string, number[]>()

/** The caller's address, as reported by the deployment's proxy. */
export function clientAddress(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")
  return (
    forwarded?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "-"
  )
}

/** Counts one guest message against the address, or refuses it. */
export function allowGuestMessage(address: string): boolean {
  const now = Date.now()
  const list = (spent.get(address) || []).filter((t) => now - t < WINDOW_MS)
  if (list.length >= GUEST_MESSAGES_PER_ADDRESS) {
    spent.set(address, list)
    return false
  }
  list.push(now)
  spent.set(address, list)
  if (spent.size > MAX_ADDRESSES) spent.clear()
  return true
}
