import assert from "node:assert/strict"
import { test } from "node:test"
import { buildGeometry } from "../lib/create3d/engine.ts"

const ellipse = [[-1, 0.8, 0.4, 3, 0, 0.5], [0, 1, 0.5, 3, 0, 0.5], [1, 0.6, 0.3, 3, 0, 0.4]]
// Domes and boat hulls are open shells on purpose, drawn from both sides.
const SOLIDS = {
  "loft x": { type: "loft", axis: "x", sections: ellipse },
  "loft y": { type: "loft", axis: "y", sections: ellipse },
  "loft z": { type: "loft", axis: "z", sections: ellipse },
  box: { type: "box", size: [1, 1, 1], round: 0.05 },
  cylinder: { type: "cylinder", radiusTop: 0.5, radiusBottom: 0.4, height: 1, round: 0.02 },
  cone: { type: "cone", radius: 0.5, height: 1 },
  sphere: { type: "sphere", radius: 0.5 },
  capsule: { type: "capsule", radius: 0.2, length: 0.6 },
  torus: { type: "torus", radius: 0.5, tube: 0.1, arc: 360 },
  wedge: { type: "wedge", size: [1, 0.6, 0.8], bevel: 0.02 },
  prism: { type: "prism", sides: 6, radius: 0.5, height: 1, bevel: 0.02 },
  pyramid: { type: "pyramid", sides: 4, radius: 0.5, topRadius: 0, height: 1 },
  ring: { type: "ring", outerRadius: 0.5, innerRadius: 0.3, height: 0.2, arc: 360, bevel: 0.01 },
  arch: { type: "arch", width: 1, height: 1, depth: 0.3, thickness: 0.15, bevel: 0.01 },
  star: { type: "star", points: 5, outerRadius: 0.5, innerRadius: 0.2, depth: 0.15, bevel: 0.01 },
  extrude: { type: "extrude", points: [[0, 0], [1, 0], [1, 1], [0, 1]], depth: 0.3, bevel: 0.02 },
  gear: { type: "gear", teeth: 16, radius: 0.5, toothDepth: 0.07, depth: 0.1, bore: 0.1 },
  vessel: { type: "vessel", points: [[0.4, 0], [0.5, 0.6], [0.45, 1]], wall: 0.05, floor: 0.05 },
  tube: { type: "tube", points: [[0, 0, 0], [0.5, 0.5, 0], [1, 0.5, 0.3]], radius: 0.05 },
  helix: { type: "helix", radius: 0.35, topRadius: 0.35, height: 1, turns: 3, tube: 0.05 },
  "half torus": { type: "torus", radius: 0.5, tube: 0.1, arc: 180 },
  blob: { type: "blob", blobs: [{ at: [0, 0.5, 0], r: 0.4 }, { at: [0.4, 0.6, 0], r: 0.2 }], blend: 0.08 },
}

/** Edges whose triangles don't face the same way, and edges with a hole beside them. */
function faults(g) {
  const pos = g.attributes.position
  const index = g.index ? [...g.index.array] : [...Array(pos.count).keys()]
  const ids = new Map()
  const weld = (i) => {
    const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].map((v) => Math.round(v * 1e4)).join()
    if (!ids.has(key)) ids.set(key, ids.size)
    return ids.get(key)
  }
  const edges = new Map()
  let volume = 0
  for (let i = 0; i < index.length; i += 3) {
    const raw = [index[i], index[i + 1], index[i + 2]]
    const tri = raw.map(weld)
    if (new Set(tri).size < 3) continue
    const [a, b, c] = raw.map((n) => [pos.getX(n), pos.getY(n), pos.getZ(n)])
    volume += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])
    for (const [u, v] of [[tri[0], tri[1]], [tri[1], tri[2]], [tri[2], tri[0]]]) {
      const key = u < v ? `${u}_${v}` : `${v}_${u}`
      edges.set(key, (edges.get(key) ?? 0) + (u < v ? 1 : -1))
    }
  }
  return { open: [...edges.values()].filter(Boolean).length, volume: volume / 6 }
}

for (const [name, part] of Object.entries(SOLIDS))
  test(`${name} is a closed solid that faces outwards`, () => {
    const { open, volume } = faults(buildGeometry(part))
    assert.equal(open, 0, `${open} edges are open or inside out`)
    assert.ok(volume > 0, "the surface faces inwards")
  })
