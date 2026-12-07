"use client"

import { fetchClient } from "@/lib/fetch"

/** Shapes returned by Orlon's community gallery (via /api/orlon/gallery). */
export type GalleryItem = {
  id: string
  title: string
  owner: string
  created: number
  authorName: string
  authorImage: string
  authorVerified: boolean
  authorBadge?: string
  hearts: number
  hearted: boolean
}

export type GalleryPage = {
  items: GalleryItem[]
  cursor: string | null
  /** The owner paused the gallery from the dashboard. */
  closed?: boolean
}

export type GallerySort = "latest" | "popular"

export class GalleryError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message)
  }
}

const BASE = "/api/orlon/gallery"

async function read<T>(path: string): Promise<T> {
  const response = await fetch(`${BASE}${path}`, { cache: "no-store" })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new GalleryError(
      typeof data?.error === "string"
        ? data.error
        : "The gallery couldn't load. Try again.",
      response.status
    )
  }
  return data as T
}

export const galleryApi = {
  page: (sort: GallerySort, cursor?: string | null) => {
    const query = new URLSearchParams()
    if (sort !== "latest") query.set("sort", sort)
    if (cursor) query.set("cursor", cursor)
    return read<GalleryPage>(query.size ? `?${query}` : "")
  },
  spotlight: () =>
    read<{ day: string; item: GalleryItem | null }>("/spotlight"),
  heart: async (id: string, hearted: boolean) => {
    const response = await fetchClient(`${BASE}/heart`, {
      method: "POST",
      body: JSON.stringify({ id, hearted }),
    })
    const data = await response.json().catch(() => null)
    if (!response.ok) {
      throw new GalleryError(
        typeof data?.error === "string" ? data.error : "Couldn't save that.",
        response.status
      )
    }
    return data as { hearts: number; hearted: boolean }
  },
}

export const imageUrl = (id: string) => `${BASE}/${id}/image`
export const thumbUrl = (id: string) => `${BASE}/${id}/thumb`

export function displayName(item: GalleryItem) {
  return item.authorName.trim() || item.owner
}

export function relativeDate(value: number, now = Date.now()) {
  if (!Number.isFinite(value) || value <= 0) return ""
  // The gallery API is inconsistent about units; anything below 1e12 is
  // epoch seconds, not milliseconds.
  const ms = value < 1e12 ? value * 1000 : value
  const minutes = Math.round((now - ms) / 60_000)
  if (minutes < 1) return "Just now"
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.round(hours / 24)
  if (days < 7) return `${days}d ago`
  return new Date(ms).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    ...(new Date(ms).getFullYear() !== new Date(now).getFullYear()
      ? { year: "numeric" }
      : {}),
  })
}
