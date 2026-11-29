"use client"

export class AdminClientError extends Error {
  constructor(
    message: string,
    public status = 0,
    public code = ""
  ) {
    super(message)
  }
}

type ReauthHandler = () => Promise<boolean>

let reauthHandler: ReauthHandler | null = null

/**
 * The authenticator dialog registers itself here once. Any write that the
 * server says needs a fresh identity check can then pause, ask for a code, and
 * retry without every page knowing about the dialog.
 */
export function setReauthHandler(handler: ReauthHandler | null) {
  reauthHandler = handler
  return () => {
    if (reauthHandler === handler) reauthHandler = null
  }
}

async function read(response: Response) {
  const text = await response.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

async function send(
  path: string,
  init: { method?: string; body?: unknown } = {}
): Promise<{ response: Response; data: unknown }> {
  const isForm =
    typeof FormData !== "undefined" && init.body instanceof FormData
  const isBinary =
    (typeof Blob !== "undefined" && init.body instanceof Blob) ||
    init.body instanceof ArrayBuffer ||
    ArrayBuffer.isView(init.body)
  const body =
    init.body === undefined
      ? undefined
      : isForm || isBinary
        ? (init.body as BodyInit)
        : JSON.stringify(init.body)
  const response = await fetch(`/api/admin${path}`, {
    method: init.method || "GET",
    headers: {
      Accept: "application/json",
      ...(isBinary
        ? { "Content-Type": "application/octet-stream" }
        : !isForm && body !== undefined
          ? { "Content-Type": "application/json" }
          : {}),
    },
    body,
    cache: "no-store",
  })
  return { response, data: await read(response) }
}

function messageFor(response: Response, data: unknown) {
  const value = data as {
    error?: unknown
    message?: unknown
    code?: unknown
  } | null
  if (typeof value?.error === "string") return value.error
  if (typeof value?.message === "string") return value.message
  if (response.status === 401) {
    return "Your admin session ended. Verify with your authenticator again."
  }
  return "The admin API couldn’t do that."
}

export async function adminFetch<T>(
  path: string,
  init: { method?: string; body?: unknown } = {}
): Promise<T> {
  let result = await send(path, init)
  let value = result.data as {
    error?: unknown
    message?: unknown
    code?: unknown
  } | null

  if (
    result.response.status === 403 &&
    value?.code === "reauth_required" &&
    reauthHandler
  ) {
    const confirmed = await reauthHandler()
    if (confirmed) {
      result = await send(path, init)
      value = result.data as typeof value
    }
  }

  if (!result.response.ok) {
    throw new AdminClientError(
      messageFor(result.response, result.data),
      result.response.status,
      typeof value?.code === "string" ? value.code : ""
    )
  }

  return result.data as T
}

/** Confirm a fresh authenticator code and rotate the admin session token. */
export async function reauthAdmin(code: string) {
  const { response, data } = await send("/auth/reauth", {
    method: "POST",
    body: { code },
  })
  if (!response.ok) {
    throw new AdminClientError(
      messageFor(response, data),
      response.status,
      typeof (data as { code?: unknown } | null)?.code === "string"
        ? ((data as { code: string }).code ?? "")
        : ""
    )
  }
  return data as { ok: boolean }
}

export function signOutAdmin() {
  return adminFetch<{ ok: boolean }>("/auth/sign-out", { method: "POST" })
}
