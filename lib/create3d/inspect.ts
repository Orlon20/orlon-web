import type { Part } from "./types"

export type UnitMode = "mm" | "cm" | "in"

/** Default printable world scale: 1 Three.js scene unit = 50 mm (desktop print scale). */
export const SCENE_UNIT_MM = 50

export type DimensionSummary = {
  width: number
  height: number
  depth: number
  partCount: number
  materials: string[]
}

export type PrintCheckSeverity = "pass" | "warn"

export type PrintCheckItem = {
  id: string
  label: string
  detail: string
  severity: PrintCheckSeverity
}

export type PrintReadinessReport = {
  status: "ready" | "warning"
  summary: string
  checks: PrintCheckItem[]
}

export type FinishPreset = {
  id: string
  label: string
  color: string
  material: string
  metalness: number
  roughness: number
  opacity: number
}

export const STUDIO_FINISH_PRESETS: readonly FinishPreset[] = [
  {
    id: "brushed-steel",
    label: "Brushed Steel",
    color: "#c8ced6",
    material: "metal",
    metalness: 0.92,
    roughness: 0.28,
    opacity: 1,
  },
  {
    id: "anodized-dark",
    label: "Anodized Dark",
    color: "#2a2f38",
    material: "metal",
    metalness: 0.85,
    roughness: 0.36,
    opacity: 1,
  },
  {
    id: "warm-brass",
    label: "Warm Brass",
    color: "#d4a84f",
    material: "metal",
    metalness: 0.94,
    roughness: 0.26,
    opacity: 1,
  },
  {
    id: "matte-walnut",
    label: "Matte Walnut",
    color: "#7a5236",
    material: "wood",
    metalness: 0,
    roughness: 0.68,
    opacity: 1,
  },
  {
    id: "ceramic-studio",
    label: "Ceramic Studio",
    color: "#f2efe8",
    material: "ceramic",
    metalness: 0,
    roughness: 0.26,
    opacity: 1,
  },
  {
    id: "frosted-glass",
    label: "Frosted Glass",
    color: "#d8eef8",
    material: "glass",
    metalness: 0,
    roughness: 0.14,
    opacity: 0.38,
  },
] as const

const UNIT_FACTOR: Record<UnitMode, { factor: number; suffix: string; decimals: number }> = {
  mm: { factor: SCENE_UNIT_MM, suffix: "mm", decimals: 0 },
  cm: { factor: SCENE_UNIT_MM / 10, suffix: "cm", decimals: 1 },
  in: { factor: SCENE_UNIT_MM / 25.4, suffix: "in", decimals: 2 },
}

export function formatDimensionValue(sceneUnits: number, unit: UnitMode): string {
  const { factor, decimals } = UNIT_FACTOR[unit]
  const value = Math.max(0, sceneUnits * factor)
  return value.toFixed(decimals)
}

export function formatDimensionsLine(
  dims: Pick<DimensionSummary, "width" | "height" | "depth">,
  unit: UnitMode
): string {
  const { suffix } = UNIT_FACTOR[unit]
  return `${formatDimensionValue(dims.width, unit)} × ${formatDimensionValue(dims.depth, unit)} × ${formatDimensionValue(dims.height, unit)} ${suffix}`
}

function estimatePartHalfExtents(part: Part): [number, number, number] {
  const sx = Math.max(0.02, Math.abs(part.scale?.[0] ?? 1))
  const sy = Math.max(0.02, Math.abs(part.scale?.[1] ?? 1))
  const sz = Math.max(0.02, Math.abs(part.scale?.[2] ?? 1))
  const r = typeof part.radius === "number" && part.radius > 0 ? part.radius : 0.5
  const h = typeof part.height === "number" && part.height > 0 ? part.height : 1
  const w = typeof part.width === "number" && part.width > 0 ? part.width : 1
  const d = typeof part.depth === "number" && part.depth > 0 ? part.depth : 1

  switch (part.type) {
    case "sphere":
    case "dome":
    case "octahedron":
    case "icosahedron":
    case "dodecahedron":
      return [r * sx, r * sy, r * sz]
    case "cylinder":
    case "cone":
    case "capsule": {
      const rTop = typeof part.radiusTop === "number" ? part.radiusTop : r
      const rBot = typeof part.radiusBottom === "number" ? part.radiusBottom : r
      const maxR = Math.max(rTop, rBot, 0.05)
      return [maxR * sx, (h / 2) * sy, maxR * sz]
    }
    case "torus": {
      const tube = typeof part.tube === "number" ? part.tube : 0.12
      const outer = r + tube
      return [outer * sx, tube * sy, outer * sz]
    }
    default:
      return [(w / 2) * sx, (h / 2) * sy, (d / 2) * sz]
  }
}

export function summarizeDimensions(parts: readonly Part[]): DimensionSummary {
  if (!parts.length) {
    return { width: 0, height: 0, depth: 0, partCount: 0, materials: [] }
  }
  let minX = Infinity
  let minY = Infinity
  let minZ = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let maxZ = -Infinity
  const materialSet = new Set<string>()

  for (const p of parts) {
    if (!p) continue
    const [hx, hy, hz] = estimatePartHalfExtents(p)
    const px = p.position?.[0] ?? 0
    const py = p.position?.[1] ?? 0
    const pz = p.position?.[2] ?? 0
    minX = Math.min(minX, px - hx)
    maxX = Math.max(maxX, px + hx)
    minY = Math.min(minY, py - hy)
    maxY = Math.max(maxY, py + hy)
    minZ = Math.min(minZ, pz - hz)
    maxZ = Math.max(maxZ, pz + hz)
    if (p.material) materialSet.add(p.material)
  }

  if (!Number.isFinite(minX)) {
    return { width: 0, height: 0, depth: 0, partCount: 0, materials: [] }
  }

  return {
    width: Math.max(0.01, maxX - minX),
    height: Math.max(0.01, maxY - minY),
    depth: Math.max(0.01, maxZ - minZ),
    partCount: parts.filter(Boolean).length,
    materials: [...materialSet],
  }
}

export function analyzePrintReadiness(
  parts: readonly Part[],
  liveIssues: readonly string[] = [],
  triangles?: number
): PrintReadinessReport {
  const clean = parts.filter(Boolean)
  if (!clean.length) {
    return {
      status: "warning",
      summary: "No geometry yet",
      checks: [
        {
          id: "empty",
          label: "Build has parts",
          detail: "Generate or add at least one part to inspect printability.",
          severity: "warn",
        },
      ],
    }
  }

  const dims = summarizeDimensions(clean)
  const checks: PrintCheckItem[] = []

  // 1. Disconnected / floating parts check (conservative bounding-box Y-overlap + viewport issues)
  const boxes = clean.map((p) => {
    const [hx, hy, hz] = estimatePartHalfExtents(p)
    const [px, py, pz] = p.position ?? [0, 0, 0]
    return {
      minX: px - hx,
      maxX: px + hx,
      minY: py - hy,
      maxY: py + hy,
      minZ: pz - hz,
      maxZ: pz + hz,
    }
  })

  const lowestY = Math.min(...boxes.map((b) => b.minY))
  const floatingFromStatic = boxes.filter((b, idx) => {
    if (b.minY <= lowestY + 0.08) return false
    return !boxes.some((other, oIdx) => {
      if (idx === oIdx) return false
      const overlapX = other.maxX + 0.08 >= b.minX && other.minX - 0.08 <= b.maxX
      const overlapZ = other.maxZ + 0.08 >= b.minZ && other.minZ - 0.08 <= b.maxZ
      const touchingY = other.maxY + 0.08 >= b.minY && other.minY - 0.08 <= b.maxY
      return overlapX && overlapZ && touchingY
    })
  }).length

  const viewportFloating = liveIssues.some((i) =>
    /float|not connected/i.test(i)
  )
  if (floatingFromStatic > 0 || viewportFloating) {
    checks.push({
      id: "floating",
      label: "Part connections",
      detail: `${Math.max(floatingFromStatic, 1)} elevated part${floatingFromStatic > 1 ? "s" : ""} may need supports or seating in STL.`,
      severity: "warn",
    })
  } else {
    checks.push({
      id: "floating",
      label: "Part connections",
      detail: "All parts meet or overlap cleanly for single-piece slicing.",
      severity: "pass",
    })
  }

  // 2. Thin walls / delicate features (< 1.5 mm at default 50mm/unit scale => 0.03 scene units)
  const thinParts = clean.filter((p) => {
    const minScale = Math.min(
      Math.abs(p.scale?.[0] ?? 1),
      Math.abs(p.scale?.[1] ?? 1),
      Math.abs(p.scale?.[2] ?? 1)
    )
    const minExtent = Math.min(...estimatePartHalfExtents(p)) * 2
    return minScale < 0.03 || minExtent < 0.03
  }).length

  const viewportThin = liveIssues.some((i) => /thin|paper|sliver/i.test(i))
  if (thinParts > 0 || viewportThin) {
    checks.push({
      id: "thickness",
      label: "Wall thickness",
      detail: "Contains ultra-thin detail (< 1.5 mm at 50 mm scale); scale up before FDM printing.",
      severity: "warn",
    })
  } else {
    checks.push({
      id: "thickness",
      label: "Wall thickness",
      detail: "Minimum feature thickness clears standard 0.4 mm nozzle guidelines.",
      severity: "pass",
    })
  }

  // 3. Footprint & export mesh readiness
  const maxSpanMm = Math.max(dims.width, dims.height, dims.depth) * SCENE_UNIT_MM
  checks.push({
    id: "bed",
    label: "Build volume",
    detail:
      maxSpanMm > 250
        ? `Largest axis ~${Math.round(maxSpanMm)} mm — scale in slicer for a 220 mm print bed.`
        : `Fits comfortably within a standard 220 × 220 mm build plate${typeof triangles === "number" && triangles > 0 ? ` (${triangles.toLocaleString()} tris)` : ""}.`,
    severity: maxSpanMm > 250 ? "warn" : "pass",
  })

  const warnCount = checks.filter((c) => c.severity === "warn").length
  return {
    status: warnCount > 0 ? "warning" : "ready",
    summary:
      warnCount === 0
        ? "Print-ready geometry (STL & GLB)"
        : `${warnCount} slicer note${warnCount === 1 ? "" : "s"} to review`,
    checks,
  }
}

const ALLOWED_INLINE_SHAPES = new Set([
  "box",
  "roundedBox",
  "cylinder",
  "sphere",
  "dome",
  "cone",
  "torus",
  "capsule",
  "prism",
  "wedge",
  "octahedron",
  "icosahedron",
  "dodecahedron",
  "ring",
  "arch",
  "cup",
])

const HEX_COLOR = /^#[0-9a-f]{6}$/i

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === "number" ? v : Number(v)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

function clampVec3(
  v: unknown,
  min: number,
  max: number,
  fallback: [number, number, number]
): [number, number, number] {
  if (!Array.isArray(v) || v.length < 3) return fallback
  return [
    clampNum(v[0], min, max, fallback[0]),
    clampNum(v[1], min, max, fallback[1]),
    clampNum(v[2], min, max, fallback[2]),
  ]
}

export function sanitizeInlinePart(raw: unknown, index: number): Part | null {
  if (!raw || typeof raw !== "object") return null
  const r = raw as Record<string, unknown>
  const type = typeof r.type === "string" && ALLOWED_INLINE_SHAPES.has(r.type) ? r.type : "box"
  const name =
    typeof r.name === "string" && r.name.trim()
      ? r.name.trim().slice(0, 48)
      : `Part ${index + 1}`
  const color =
    typeof r.color === "string" && HEX_COLOR.test(r.color.trim())
      ? r.color.trim()
      : "#9ca3af"
  const material =
    typeof r.material === "string" && /^[a-z]{2,16}$/i.test(r.material.trim())
      ? r.material.trim().toLowerCase()
      : "plastic"

  const part: Part = {
    type,
    name,
    position: clampVec3(r.position, -25, 25, [0, 0, 0]),
    rotation: clampVec3(r.rotation, -360, 360, [0, 0, 0]),
    scale: clampVec3(r.scale, 0.02, 20, [1, 1, 1]),
    color,
    material,
    metalness: clampNum(r.metalness, 0, 1, material === "metal" ? 0.88 : 0),
    roughness: clampNum(r.roughness, 0.05, 1, material === "glass" ? 0.1 : 0.48),
    opacity: clampNum(r.opacity, 0.08, 1, material === "glass" ? 0.3 : 1),
  }

  for (const key of ["width", "height", "depth", "radius", "radiusTop", "radiusBottom", "tube", "wall", "floor"] as const) {
    if (typeof r[key] === "number" && Number.isFinite(r[key])) {
      part[key] = clampNum(r[key], 0.01, 20, 1)
    }
  }
  if (typeof r.sides === "number" && Number.isFinite(r.sides)) {
    part.sides = Math.round(clampNum(r.sides, 3, 24, 6))
  }
  if (typeof r.bevel === "number" && Number.isFinite(r.bevel)) {
    part.bevel = clampNum(r.bevel, 0, 0.5, 0.05)
  }

  return part
}

export type ParsedInlineModel = {
  id?: string
  name: string
  prompt?: string
  parts: Part[]
}

export function isInlineModelBlock(language: string | undefined): boolean {
  const lang = language?.toLowerCase()
  return lang === "orlon-3d" || lang === "orlon_3d"
}

export function parseInlineModel3D(source: string): ParsedInlineModel | null {
  const trimmed = source.trim()
  if (!trimmed.startsWith("{") || trimmed.length > 64_000) return null
  try {
    const data = JSON.parse(trimmed) as Record<string, unknown>
    if (!data || typeof data !== "object" || !Array.isArray(data.parts)) return null
    const parts = data.parts
      .slice(0, 64)
      .map((item, idx) => sanitizeInlinePart(item, idx))
      .filter((item): item is Part => item !== null)
    if (!parts.length) return null
    const name =
      typeof data.name === "string" && data.name.trim()
        ? data.name.trim().slice(0, 80)
        : "3D Model"
    const prompt =
      typeof data.prompt === "string" && data.prompt.trim()
        ? data.prompt.trim().slice(0, 300)
        : undefined
    const id =
      typeof data.id === "string" && /^[a-z0-9_-]{4,64}$/i.test(data.id.trim())
        ? data.id.trim()
        : undefined
    return { id, name, prompt, parts }
  } catch {
    return null
  }
}

export const INLINE_CREATOR_STORAGE_KEY = "orlon:pending-3d-model"

export function stageInlineModelForCreator(model: { name: string; prompt?: string; parts: Part[] }) {
  if (typeof window === "undefined") return
  try {
    window.sessionStorage.setItem(
      INLINE_CREATOR_STORAGE_KEY,
      JSON.stringify({
        name: model.name,
        prompt: model.prompt || model.name,
        parts: model.parts,
      })
    )
  } catch {
    // Ignore storage quota issues.
  }
}
