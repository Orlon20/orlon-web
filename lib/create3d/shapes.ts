import type { Part } from "./types"

export type ShapeCategory = "Basic" | "Architectural" | "Sculpted & Mechanical"

export type ShapePreset = {
  id: string
  label: string
  category: ShapeCategory
  build: () => Part
}

const basePart = (
  type: string,
  name: string,
  color: string,
  material: string,
  y: number,
  extra: Record<string, unknown>
): Part => ({
  type,
  name,
  position: [0, y, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
  color,
  material,
  metalness: material === "metal" ? 1 : 0,
  roughness: material === "metal" ? 0.32 : material === "glass" ? 0.05 : 0.45,
  opacity: material === "glass" ? 0.25 : 1,
  ...extra,
})

export const SHAPE_PRESETS: readonly ShapePreset[] = [
  {
    id: "box",
    label: "Box",
    category: "Basic",
    build: () =>
      basePart("box", "Box", "#8b93a1", "plastic", 0.4, {
        size: [0.8, 0.8, 0.8],
        round: 0.04,
      }),
  },
  {
    id: "sphere",
    label: "Sphere",
    category: "Basic",
    build: () =>
      basePart("sphere", "Sphere", "#7fa8d8", "plastic", 0.45, {
        radius: 0.45,
      }),
  },
  {
    id: "cylinder",
    label: "Cylinder",
    category: "Basic",
    build: () =>
      basePart("cylinder", "Cylinder", "#a4adb9", "metal", 0.5, {
        radiusTop: 0.4,
        radiusBottom: 0.4,
        height: 1,
        round: 0.03,
      }),
  },
  {
    id: "cone",
    label: "Cone",
    category: "Basic",
    build: () =>
      basePart("cone", "Cone", "#d4845a", "plastic", 0.5, {
        radius: 0.45,
        height: 1,
      }),
  },
  {
    id: "capsule",
    label: "Capsule",
    category: "Basic",
    build: () =>
      basePart("capsule", "Capsule", "#76b09a", "plastic", 0.55, {
        radius: 0.28,
        length: 0.55,
      }),
  },
  {
    id: "torus",
    label: "Torus",
    category: "Basic",
    build: () =>
      basePart("torus", "Torus", "#c99b52", "metal", 0.55, {
        radius: 0.42,
        tube: 0.13,
        arc: 360,
      }),
  },
  {
    id: "wedge",
    label: "Wedge",
    category: "Architectural",
    build: () =>
      basePart("wedge", "Wedge", "#b58b67", "wood", 0.35, {
        size: [0.9, 0.7, 0.8],
        bevel: 0.02,
      }),
  },
  {
    id: "prism",
    label: "Hex Prism",
    category: "Architectural",
    build: () =>
      basePart("prism", "Hex prism", "#8d96a5", "metal", 0.45, {
        sides: 6,
        radius: 0.42,
        height: 0.9,
        bevel: 0.025,
      }),
  },
  {
    id: "pyramid",
    label: "Pyramid",
    category: "Architectural",
    build: () =>
      basePart("pyramid", "Pyramid", "#c8b38b", "stone", 0.45, {
        sides: 4,
        radius: 0.55,
        topRadius: 0,
        height: 0.9,
      }),
  },
  {
    id: "arch",
    label: "Arch",
    category: "Architectural",
    build: () =>
      basePart("arch", "Arch", "#a89d91", "stone", 0.5, {
        width: 1,
        height: 1,
        depth: 0.28,
        thickness: 0.2,
        bevel: 0.02,
      }),
  },
  {
    id: "dome",
    label: "Dome",
    category: "Architectural",
    build: () =>
      basePart("dome", "Dome", "#8eb6d9", "glass", 0, {
        radius: 0.5,
        height: 0.5,
        arc: 360,
        thetaLength: 90,
      }),
  },
  {
    id: "ring",
    label: "Ring Collar",
    category: "Architectural",
    build: () =>
      basePart("ring", "Ring", "#9aa3b2", "metal", 0.1, {
        innerRadius: 0.28,
        outerRadius: 0.5,
        height: 0.18,
        arc: 360,
        bevel: 0.015,
      }),
  },
  {
    id: "helix",
    label: "Helix Coil",
    category: "Sculpted & Mechanical",
    build: () =>
      basePart("helix", "Helix", "#96a0af", "metal", 0.52, {
        radius: 0.34,
        topRadius: 0.34,
        height: 0.95,
        turns: 3.5,
        tube: 0.055,
      }),
  },
  {
    id: "gear",
    label: "Gear",
    category: "Sculpted & Mechanical",
    build: () =>
      basePart("gear", "Gear", "#8d95a3", "metal", 0.5, {
        teeth: 14,
        radius: 0.48,
        toothDepth: 0.08,
        depth: 0.14,
        bore: 0.14,
      }),
  },
  {
    id: "star",
    label: "Star",
    category: "Sculpted & Mechanical",
    build: () =>
      basePart("star", "Star", "#dfb24c", "metal", 0.5, {
        points: 5,
        outerRadius: 0.5,
        innerRadius: 0.22,
        depth: 0.16,
        bevel: 0.02,
      }),
  },
  {
    id: "polyhedron",
    label: "Crystal",
    category: "Sculpted & Mechanical",
    build: () =>
      basePart("polyhedron", "Crystal", "#72b7d4", "glass", 0.45, {
        kind: "icosahedron",
        radius: 0.45,
        detail: 0,
      }),
  },
  {
    id: "tube",
    label: "Curved Tube",
    category: "Sculpted & Mechanical",
    build: () =>
      basePart("tube", "Tube", "#8f98a6", "metal", 0.1, {
        radius: 0.07,
        points: [
          [-0.45, 0, 0],
          [-0.2, 0.48, 0.12],
          [0.2, 0.52, -0.12],
          [0.45, 0.05, 0],
        ],
      }),
  },
  {
    id: "vessel",
    label: "Vessel",
    category: "Sculpted & Mechanical",
    build: () =>
      basePart("vessel", "Vessel", "#c67d57", "clay", 0, {
        wall: 0.04,
        floor: 0.05,
        points: [
          [0.28, 0],
          [0.42, 0.35],
          [0.34, 0.72],
          [0.24, 0.92],
          [0.28, 1.0],
        ],
      }),
  },
]

export function createShapePreset(id: string): Part {
  const found = SHAPE_PRESETS.find((preset) => preset.id === id)
  return (found ?? SHAPE_PRESETS[0]).build()
}
