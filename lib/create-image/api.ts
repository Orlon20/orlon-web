"use client"

import { fetchClient } from "@/lib/fetch"

const BASE = "/api/orlon/images"

export type MadeImage = {
  id: string
  title: string
  created: number
  /** A metered fallback made a picture because the primary image service was unavailable. */
  fallback?: boolean
  model?: string
}

export class ImageError extends Error {
  constructor(
    message: string,
    public status = 0,
    public code = ""
  ) {
    super(message)
  }
}

async function read<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const error = data?.error
    throw new ImageError(
      typeof error === "string"
        ? error
        : error?.message ||
          data?.detail ||
          "That picture couldn't be made right now. Try again.",
      response.status,
      typeof data?.code === "string"
        ? data.code
        : typeof error?.code === "string"
          ? error.code
          : ""
    )
  }
  return data as T
}

export const imageApi = {
  list: async () =>
    read<{ items: MadeImage[] }>(await fetch(BASE, { cache: "no-store" })),
  make: async (
    body: {
      prompt: string
      job: string
      conversation_id?: string | null
      image?: string
      reference_id?: string
    },
    signal: AbortSignal
  ) =>
    read<MadeImage & { stopped?: boolean; conversation_id: string }>(
      await fetchClient(BASE, {
        method: "POST",
        body: JSON.stringify(body),
        signal,
      })
    ),
  stop: (job: string) =>
    fetchClient(`${BASE}/stop`, {
      method: "POST",
      body: JSON.stringify({ job }),
    }).catch(() => null),
  publish: async (id: string) =>
    read<{ ok?: boolean }>(
      await fetchClient(`${BASE}/${id}/publish`, { method: "POST" })
    ),
}

export const imageSrc = (id: string) => `${BASE}/${id}`
