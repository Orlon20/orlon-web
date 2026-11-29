/**
 * The 18+ confirmation for Orlon's uncensored models.
 *
 * The server will not answer those models without `quark_adult: true`, and it
 * is deliberately strict: without the flag every turn comes back as a refusal.
 * The client used to send nothing, so those models looked broken.
 *
 * The confirmation is kept in this browser only — it is a statement about the
 * person using the device, not a fact worth syncing — and it is sent with each
 * turn rather than being remembered by the server.
 */

const KEY = "orlon:adult-confirmed"
let confirmedForPage = false

/** Whether this browser has already confirmed the person is 18 or older. */
export function isAdultConfirmed(): boolean {
  if (typeof window === "undefined") return false
  try {
    return confirmedForPage || window.localStorage.getItem(KEY) === "1"
  } catch {
    return confirmedForPage
  }
}

/** Record the confirmation, so it is asked once rather than every message. */
export function confirmAdult(): void {
  try {
    window.localStorage.setItem(KEY, "1")
  } catch {
    confirmedForPage = true
  }
}

/** Forget it, if someone shares the device. */
export function clearAdultConfirmation(): void {
  confirmedForPage = false
  try {
    window.localStorage.removeItem(KEY)
  } catch {
    // Nothing to clear.
  }
}
