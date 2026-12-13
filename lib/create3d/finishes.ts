/**
 * Pure finish and export metadata shared with React controls without pulling
 * the Three.js WebGL engine into SSR or server worker bundles.
 */
export const FINISHES = {
  wood: [0, 0.62],
  metal: [1, 0.32],
  fabric: [0, 0.95],
  stone: [0, 0.82],
  leather: [0, 0.6],
  rubber: [0, 0.88],
  ceramic: [0, 0.3],
  stoneware: [0, 0.55],
  plastic: [0, 0.42],
  glass: [0, 0.05],
  marble: [0, 0.22],
  concrete: [0, 0.9],
  clay: [0, 0.85],
  plain: [0, 0.6],
} as const

export type ExportKind = "glb" | "stl" | "obj"

export const EXPORTS: { kind: ExportKind; label: string; hint: string }[] = [
  { kind: "glb", label: "GLB", hint: "Colours and materials" },
  { kind: "stl", label: "STL", hint: "Shape only, for 3D printing" },
  { kind: "obj", label: "OBJ", hint: "Shape only, widely supported" },
]
