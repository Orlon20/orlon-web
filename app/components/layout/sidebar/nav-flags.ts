/**
 * Navigation destinations that need an account. They are hidden from the
 * expanded sidebar, the collapsed rail and the mobile drawer for anyone not
 * signed in; routes, components, storage and APIs are untouched, and the
 * backend enforces the account requirement on its own.
 */
export const ACCOUNT_NAV = {
  saved: true,
  projects: true,
} as const

export type AccountNavItem = keyof typeof ACCOUNT_NAV

/**
 * Whether a destination is visible. `signedIn` comes from the server-seeded
 * account state, so restricted items never flash while a session restores;
 * an unconfirmed ("unsure") session keeps them hidden until Orlon answers.
 */
export function isNavVisible(item: AccountNavItem, signedIn: boolean) {
  return !ACCOUNT_NAV[item] || signedIn
}
