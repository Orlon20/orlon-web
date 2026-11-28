/** One checked part from Orlon's worker: a known shape, numbers and colours. */
export type Part = {
  type: string
  name: string
  position: [number, number, number]
  rotation: [number, number, number]
  scale: [number, number, number]
  color: string
  material: string
  metalness: number
  roughness: number
  opacity: number
  emissive?: string
  [shape: string]: unknown
}

export type Model3D = {
  id: string | null
  name: string
  prompt: string
  quality: "draft" | "high"
  reference?: string
  parts: Part[]
}

export type SavedModel = {
  id: string
  name: string
  thumb: string | null
  created_at: string
}

export type Library = {
  models: SavedModel[]
  /** High-quality builds left today; null when Orlon didn't say. */
  left: number | null
  limit: number | null
  draftLeft: number | null
  resetsAt: number | string | null
}
