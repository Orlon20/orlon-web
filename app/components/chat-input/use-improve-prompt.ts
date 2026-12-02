"use client"

import { toast } from "@/components/ui/toast"
import { fetchClient } from "@/lib/fetch"
import { useCallback, useEffect, useRef, useState } from "react"

/**
 * The composer's "Improve prompt" for composers outside chat (Create image,
 * 3D Creator). Same rules as chat: failures leave the prompt untouched, and a
 * result only applies if the text is still the one that was sent.
 */
export function useImprovePrompt(
  value: string,
  onValueChange: (value: string) => void,
  category: "image" | "general",
  busy = false
) {
  const [isImproving, setIsImproving] = useState(false)
  const latest = useRef(value)
  useEffect(() => {
    latest.current = value
  }, [value])
  const canImprove = value.trim().length > 0 && !busy && !isImproving

  const improve = useCallback(async () => {
    if (!canImprove) return
    const original = value
    setIsImproving(true)
    try {
      const response = await fetchClient("/api/improve", {
        method: "POST",
        body: JSON.stringify({ prompt: original, category }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok || typeof data?.prompt !== "string") {
        toast({
          title: data?.error || "Couldn't improve that. Try again.",
          status: "error",
        })
        return
      }
      if (latest.current === original) onValueChange(data.prompt)
    } catch {
      toast({ title: "Couldn't improve that. Try again.", status: "error" })
    } finally {
      setIsImproving(false)
    }
  }, [canImprove, category, onValueChange, value])

  return { improve, canImprove, isImproving }
}
