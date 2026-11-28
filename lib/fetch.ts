/** The CSRF token from its cookie, decoded the way the server reads it. */
export function csrfToken() {
  const raw = document.cookie
    .split("; ")
    .find((c) => c.startsWith("csrf_token="))
    ?.slice("csrf_token=".length)
  if (!raw) return ""
  // The token is "random:hash"; cookies store the colon as %3A. The server
  // compares against the decoded cookie, so the header must be decoded too.
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}

export async function fetchClient(input: RequestInfo, init?: RequestInit) {
  return fetch(input, {
    ...init,
    headers: {
      ...(init?.headers || {}),
      "x-csrf-token": csrfToken(),
      "Content-Type": "application/json",
    },
  })
}
