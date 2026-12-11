import type { Model3D, Part } from "./types"

/**
 * Development-only sample (opened with ?fixture=1 on /create/3d in `next dev`)
 * so the viewport, toolbar, selection and export can be checked without a
 * paid generation. Shaped like the worker's checked parts.
 */
const base = {
  rotation: [0, 0, 0] as [number, number, number],
  scale: [1, 1, 1] as [number, number, number],
  opacity: 1,
}
const part = (p: Partial<Part> & { type: string; name: string }): Part =>
  ({
    ...base,
    position: [0, 0, 0],
    color: "#cccccc",
    material: "plain",
    metalness: 0,
    roughness: 0.6,
    ...p,
  }) as Part

export const FIXTURE_MODEL: Model3D = {
  id: null,
  name: "Desk lamp",
  prompt: "A clean modern desk lamp with a warm shade and a slim metal base",
  quality: "draft",
  parts: [
    part({
      type: "box",
      name: "Desk top",
      size: [2.4, 0.08, 1.2],
      position: [0, 0.04, 0],
      color: "#8a6a4a",
      material: "wood",
      metalness: 0,
      roughness: 0.62,
    }),
    part({
      type: "cylinder",
      name: "Base",
      radiusTop: 0.28,
      radiusBottom: 0.32,
      height: 0.06,
      position: [-0.5, 0.11, 0],
      color: "#2b2b2b",
      material: "metal",
      metalness: 1,
      roughness: 0.32,
    }),
    part({
      type: "tube",
      name: "Arm",
      points: [
        [-0.5, 0.14, 0],
        [-0.45, 0.7, 0],
        [-0.15, 1.05, 0],
        [0.15, 1.0, 0],
      ],
      radius: 0.025,
      position: [0, 0, 0],
      color: "#2b2b2b",
      material: "metal",
      metalness: 1,
      roughness: 0.32,
    }),
    part({
      type: "lathe",
      name: "Shade",
      points: [
        [0.05, 0],
        [0.18, -0.05],
        [0.28, -0.22],
        [0.3, -0.3],
      ],
      position: [0.15, 1.01, 0],
      color: "#e8c27a",
      material: "ceramic",
      metalness: 0,
      roughness: 0.3,
    }),
    part({
      type: "sphere",
      name: "Bulb",
      radius: 0.08,
      position: [0.15, 0.86, 0],
      color: "#fff4d6",
      material: "glass",
      metalness: 0,
      roughness: 0.05,
      opacity: 0.6,
      emissive: "#ffd27a",
    }),
    part({
      type: "torus",
      name: "Joint",
      radius: 0.05,
      tube: 0.015,
      arc: 360,
      position: [-0.15, 1.05, 0],
      rotation: [90, 0, 0],
      color: "#b08d57",
      material: "metal",
      metalness: 1,
      roughness: 0.32,
    }),
    part({
      type: "vessel",
      name: "Mug",
      points: [
        [0.12, 0],
        [0.13, 0.1],
        [0.13, 0.24],
      ],
      wall: 0.012,
      floor: 0.012,
      position: [0.6, 0.08, 0.2],
      color: "#3f6f8f",
      material: "stoneware",
      metalness: 0,
      roughness: 0.55,
    }),
    part({
      type: "tube",
      name: "Mug handle",
      points: [
        [0.71, 0.14, 0.2],
        [0.83, 0.19, 0.2],
        [0.71, 0.27, 0.2],
      ],
      radius: 0.015,
      section: [0.03, 0.012],
      color: "#3f6f8f",
      material: "stoneware",
      metalness: 0,
      roughness: 0.55,
    }),
    part({
      type: "blob",
      name: "Plant",
      blobs: [
        { at: [0.9, 0.2, -0.35], r: 0.1 },
        { at: [0.9, 0.34, -0.35], r: 0.07, color: "#4f8a3c" },
        { at: [0.97, 0.4, -0.3], r: 0.05, color: "#5c9a45" },
        { at: [0.84, 0.42, -0.38], r: 0.05, color: "#5c9a45" },
      ],
      blend: 0.06,
      position: [0, 0, 0],
      color: "#b5654a",
      material: "clay",
      metalness: 0,
      roughness: 0.85,
    }),
    part({
      type: "gear",
      name: "Gear",
      teeth: 14,
      radius: 0.12,
      toothDepth: 0.025,
      depth: 0.03,
      bore: 0.03,
      position: [-0.9, 0.1, 0.3],
      rotation: [90, 0, 0],
      color: "#9a9a9a",
      material: "metal",
      metalness: 1,
      roughness: 0.32,
    }),
  ],
}

/**
 * The sample, or a model saved under `orlon-3d-fixture` in this browser, so a
 * design brief's real output can be judged in the real viewer.
 */
export function fixtureModel(): Model3D {
  try {
    const saved = JSON.parse(localStorage.getItem("orlon-3d-fixture") || "null")
    if (Array.isArray(saved?.parts) && saved.parts.length) return saved
  } catch {
    // Not a model: show the sample.
  }
  return FIXTURE_MODEL
}
