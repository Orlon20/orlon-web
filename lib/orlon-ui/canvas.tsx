"use client"

import { createContext, useCallback, useContext, useState } from "react"

export type CanvasViewMode = "preview" | "split" | "edit"

export type CanvasArtifact =
  | {
      kind: "adaptive"
      title: string
      html: string
      css?: string
      js?: string
      initialView?: CanvasViewMode
      /** Set when the preview was opened from a code block, so the pane can flip back to the source. */
      source?: { code: string; language?: string }
    }
  | {
      kind: "code"
      title: string
      language?: string
      code: string
      initialView?: CanvasViewMode
    }
  | {
      kind: "draft"
      title: string
      subject?: string
      body: string
    }

type CanvasContextValue = {
  artifact: CanvasArtifact | null
  openCanvas: (artifact: CanvasArtifact) => void
  closeCanvas: () => void
}

const CanvasContext = createContext<CanvasContextValue>({
  artifact: null,
  openCanvas: () => {},
  closeCanvas: () => {},
})

export const useCanvas = () => useContext(CanvasContext)

export function CanvasProvider({ children }: { children: React.ReactNode }) {
  const [artifact, setArtifact] = useState<CanvasArtifact | null>(null)
  const openCanvas = useCallback((next: CanvasArtifact) => setArtifact(next), [])
  const closeCanvas = useCallback(() => setArtifact(null), [])

  return (
    <CanvasContext.Provider value={{ artifact, openCanvas, closeCanvas }}>
      {children}
    </CanvasContext.Provider>
  )
}
