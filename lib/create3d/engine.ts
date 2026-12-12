/* eslint-disable @typescript-eslint/ban-ts-comment -- a straight port; see below */
// @ts-nocheck -- ported from Orlon's original 3D builder (orlon-web create3d.js);
// the geometry code is kept as close to that tested source as possible.
import * as T from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js"
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js"
import { OBJExporter } from "three/examples/jsm/exporters/OBJExporter.js"
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js"
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js"
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js"
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js"
import { finishMaterial, surfaceMapsFrom } from "./materials"
import type { Part } from "./types"

/**
 * The 3D Creator viewport. A model is a list of checked parts (known shapes,
 * numbers and colours from Orlon's worker); this draws them. Nothing here
 * evaluates generated code. Renders on demand, pauses when hidden, and frees
 * every geometry, material and texture it made.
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
}

const radiusOf = (size) => Math.max(size.length() / 2, 0.2)
const reducedMotion = () =>
  typeof matchMedia !== "undefined" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches
const mobile = () =>
  typeof matchMedia !== "undefined" && matchMedia("(max-width:760px)").matches
// 1 for normal detail; lower for a low-poly style (faceted on purpose).
let DETAIL = 1
const segments = (radius, lo = 12, hi = 64) => {
  const n = Math.max(
    lo,
    Math.min(
      hi,
      Math.round((mobile() ? 56 : 88) * Math.sqrt(Math.max(radius, 0.001)))
    )
  )
  return DETAIL < 1 ? Math.max(5, Math.round(n * DETAIL)) : n
}

/* ---------- Geometry (from the original builder) ---------- */
function outline(points, smooth) {
  if (smooth === false || points.length < 3 || DETAIL < 1) return points
  const curve = new T.CatmullRomCurve3(
      points.map(([r, y]) => new T.Vector3(r, y, 0)),
      false,
      "centripetal",
      0.5
    ),
    n = Math.min(96, points.length * 10)
  return curve.getPoints(n).map((v) => [Math.max(0, v.x), v.y])
}
function lathe(points, radius) {
  const g = new T.LatheGeometry(
    points.map(([r, y]) => new T.Vector2(Math.max(r, 0), y)),
    segments(radius, 16, 72)
  )
  const along = [0]
  for (let i = 1; i < points.length; i++)
    along.push(
      along[i - 1] +
        Math.hypot(
          points[i][0] - points[i - 1][0],
          points[i][1] - points[i - 1][1]
        )
    )
  const total = along[along.length - 1] || 1,
    uv = g.attributes.uv,
    rows = points.length
  for (let i = 0; i < uv.count; i++) uv.setY(i, along[i % rows] / total)
  uv.needsUpdate = true
  g.userData.length = total
  return g
}
function vesselGeometry(p) {
  const out = outline(p.points, p.smooth),
    bottom = out[0][1],
    topAt = out[out.length - 1],
    rimR = Math.min(p.wall / 2, 0.2)
  const inner = out
    .filter(([, y]) => y >= bottom + p.floor)
    .map(([r, y]) => [Math.max(r - p.wall, 0.001), y])
  const rim = []
  for (let a = 1; a < 8; a++) {
    const t = (a / 8) * Math.PI
    rim.push([
      topAt[0] - p.wall / 2 + Math.cos(t) * rimR,
      topAt[1] + Math.sin(t) * rimR,
    ])
  }
  const path = [
    [0, bottom],
    ...out,
    ...rim,
    ...inner.reverse(),
    [0, bottom + p.floor],
  ]
  return lathe(path, topAt[0])
}
function roundedPolygon(points, radius) {
  const shape = new T.Shape(),
    n = points.length,
    at = (i) => points[(i + n) % n]
  for (let i = 0; i < n; i++) {
    const c = at(i),
      a = at(i - 1),
      b = at(i + 1),
      da = Math.hypot(a[0] - c[0], a[1] - c[1]) || 1,
      db = Math.hypot(b[0] - c[0], b[1] - c[1]) || 1,
      r = Math.min(radius, da / 2, db / 2)
    const from = [
        c[0] + ((a[0] - c[0]) / da) * r,
        c[1] + ((a[1] - c[1]) / da) * r,
      ],
      to = [c[0] + ((b[0] - c[0]) / db) * r, c[1] + ((b[1] - c[1]) / db) * r]
    if (i === 0) shape.moveTo(...from)
    else shape.lineTo(...from)
    shape.quadraticCurveTo(c[0], c[1], to[0], to[1])
  }
  shape.closePath()
  return shape
}
function extrudeGeometry(shape, depth, bevel) {
  const on = bevel > 0,
    g = new T.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: on,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 3,
      curveSegments: mobile() ? 8 : 16,
    })
  g.translate(0, 0, -depth / 2)
  return g
}
function gearGeometry(p) {
  const shape = new T.Shape(),
    outer = p.radius,
    root = p.radius - p.toothDepth,
    step = (Math.PI * 2) / p.teeth
  for (let n = 0; n < p.teeth; n++) {
    const a = n * step,
      at = (f, r) => [Math.cos(a + step * f) * r, Math.sin(a + step * f) * r]
    if (n === 0) shape.moveTo(...at(0, root))
    else shape.lineTo(...at(0, root))
    shape.lineTo(...at(0.12, root))
    shape.lineTo(...at(0.25, outer))
    shape.lineTo(...at(0.5, outer))
    shape.lineTo(...at(0.63, root))
  }
  shape.closePath()
  if (p.bore > 0) {
    const hole = new T.Path()
    hole.absarc(0, 0, p.bore, 0, Math.PI * 2, true)
    shape.holes.push(hole)
  }
  return extrudeGeometry(shape, p.depth, p.toothDepth * 0.08)
}
/**
 * Closes the two open ends of a pipe. three.js leaves them open, so a handle,
 * spring or part ring showed its hollow inside and exported as a surface with
 * holes instead of a printable solid. `rings` lists the vertices around the
 * first, second, second to last and last cross-sections.
 */
function capEnds(g, rings) {
  const { position, normal, uv } = g.attributes,
    pos = [...position.array],
    nor = [...normal.array],
    tex = [...uv.array],
    idx = [...g.index.array],
    at = (i) => new T.Vector3().fromBufferAttribute(position, i),
    middle = (ring) =>
      ring.reduce((sum, i) => sum.add(at(i)), new T.Vector3()).divideScalar(ring.length)
  for (const [end, next] of [
    [rings[0], rings[1]],
    [rings[3], rings[2]],
  ]) {
    const hub = middle(end),
      out = hub.clone().sub(middle(next)).normalize(),
      base = pos.length / 3,
      n = end.length,
      turn = at(end[0]).sub(hub).cross(at(end[1]).sub(hub)).dot(out) > 0
    for (const v of [hub, ...end.map(at)]) {
      pos.push(v.x, v.y, v.z)
      nor.push(out.x, out.y, out.z)
      tex.push(0.5, 0.5)
    }
    for (let q = 0; q < n; q++) {
      const a = base + 1 + q,
        b = base + 1 + ((q + 1) % n)
      idx.push(base, ...(turn ? [a, b] : [b, a]))
    }
  }
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3))
  g.setAttribute("normal", new T.Float32BufferAttribute(nor, 3))
  g.setAttribute("uv", new T.Float32BufferAttribute(tex, 2))
  g.setIndex(idx)
  return g
}
const count = (n, at) => Array.from({ length: n }, (_, q) => at(q))
function pipeGeometry(curve, steps, radius, around) {
  const ring = (i) => count(around, (q) => i * (around + 1) + q)
  return capEnds(new T.TubeGeometry(curve, steps, radius, around), [
    ring(0),
    ring(1),
    ring(steps - 1),
    ring(steps),
  ])
}
function torusGeometry(p) {
  const around = Math.max(8, segments(p.tube, 8, 20)),
    steps = segments(p.radius, 24, 96),
    g = new T.TorusGeometry(p.radius, p.tube, around, steps, T.MathUtils.degToRad(p.arc))
  if (p.arc >= 359.5) return g
  const ring = (i) => count(around, (q) => q * (steps + 1) + i)
  return capEnds(g, [ring(0), ring(1), ring(steps - 1), ring(steps)])
}
function tubeGeometry(p) {
  const curve = new T.CatmullRomCurve3(
      p.points.map((v) => new T.Vector3(...v)),
      false,
      p.smooth === false ? "catmullrom" : "centripetal",
      p.smooth === false ? 0 : 0.5
    ),
    steps = Math.min(160, Math.max(24, p.points.length * 16))
  if (p.section) {
    const [w, h] = p.section,
      r = Math.min(w, h) * 0.4,
      band = roundedPolygon(
        [
          [-w / 2, -h / 2],
          [w / 2, -h / 2],
          [w / 2, h / 2],
          [-w / 2, h / 2],
        ],
        r
      )
    return new T.ExtrudeGeometry(band, {
      steps,
      extrudePath: curve,
      bevelEnabled: false,
      curveSegments: 4,
    })
  }
  return pipeGeometry(curve, steps, p.radius, Math.max(8, segments(p.radius, 8, 20)))
}
function worldUV(positions, normals) {
  const uv = new Float32Array((positions.length / 3) * 2)
  for (let i = 0, n = positions.length / 3; i < n; i++) {
    const x = positions[i * 3],
      y = positions[i * 3 + 1],
      z = positions[i * 3 + 2],
      ax = Math.abs(normals[i * 3]),
      ay = Math.abs(normals[i * 3 + 1]),
      az = Math.abs(normals[i * 3 + 2])
    if (ax >= ay && ax >= az) {
      uv[i * 2] = z
      uv[i * 2 + 1] = y
    } else if (ay >= az) {
      uv[i * 2] = x
      uv[i * 2 + 1] = z
    } else {
      uv[i * 2] = x
      uv[i * 2 + 1] = y
    }
  }
  return new T.BufferAttribute(uv, 2)
}
function blobGeometry(p) {
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity]
  for (const b of p.blobs)
    for (const [c, r] of b.to
      ? [
          [b.at, b.r],
          [b.to, b.r2],
        ]
      : [[b.at, b.r]])
      for (let i = 0; i < 3; i++) {
        lo[i] = Math.min(lo[i], c[i] - r)
        hi[i] = Math.max(hi[i], c[i] + r)
      }
  const pad =
    p.blend + Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) * 0.03
  for (let i = 0; i < 3; i++) {
    lo[i] -= pad
    hi[i] += pad
  }
  const longest = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]),
    // Low poly: a coarse grid, so the soft body reads as clear facets.
    cell = longest / (DETAIL < 1 ? 14 : mobile() ? 40 : 60),
    nx = Math.ceil((hi[0] - lo[0]) / cell) + 1,
    ny = Math.ceil((hi[1] - lo[1]) / cell) + 1,
    nz = Math.ceil((hi[2] - lo[2]) / cell) + 1,
    k = p.blend
  const limbs = p.blobs.map((b) => {
    const a = b.at,
      c = b.to || b.at,
      d = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    return {
      a,
      d,
      len: d[0] ** 2 + d[1] ** 2 + d[2] ** 2,
      r: b.r,
      r2: b.to ? b.r2 : b.r,
      color: new T.Color(b.color || p.color),
      own: Boolean(b.color),
      small: Math.max(b.r, b.to ? b.r2 : b.r) < longest * 0.06,
    }
  })
  const limbDistance = (l, x, y, z) => {
    const px = x - l.a[0],
      py = y - l.a[1],
      pz = z - l.a[2],
      h = l.len
        ? Math.max(
            0,
            Math.min(1, (px * l.d[0] + py * l.d[1] + pz * l.d[2]) / l.len)
          )
        : 0
    return (
      Math.hypot(px - l.d[0] * h, py - l.d[1] * h, pz - l.d[2] * h) -
      (l.r + (l.r2 - l.r) * h)
    )
  }
  const sdf = (x, y, z) => {
    let f = Infinity
    for (const l of limbs) {
      const d = limbDistance(l, x, y, z)
      if (f === Infinity) f = d
      else {
        const h = Math.max(k - Math.abs(f - d), 0) / k
        f = Math.min(f, d) - (h * h * k) / 4
      }
    }
    return f
  }
  const field = new Float32Array(nx * ny * nz),
    at = (i, j, m) => i + j * nx + m * nx * ny
  for (let m = 0; m < nz; m++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++)
        field[at(i, j, m)] = sdf(
          lo[0] + i * cell,
          lo[1] + j * cell,
          lo[2] + m * cell
        )
  const verts = [],
    index = new Int32Array(nx * ny * nz).fill(-1),
    corners = [
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
      [0, 0, 1],
      [1, 0, 1],
      [0, 1, 1],
      [1, 1, 1],
    ],
    edges = [
      [0, 1],
      [0, 2],
      [0, 4],
      [1, 3],
      [1, 5],
      [2, 3],
      [2, 6],
      [3, 7],
      [4, 5],
      [4, 6],
      [5, 7],
      [6, 7],
    ]
  for (let m = 0; m < nz - 1; m++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let sx = 0,
          sy = 0,
          sz = 0,
          count = 0
        for (const [e0, e1] of edges) {
          const c0 = corners[e0],
            c1 = corners[e1],
            a = field[at(i + c0[0], j + c0[1], m + c0[2])],
            b = field[at(i + c1[0], j + c1[1], m + c1[2])]
          if (a < 0 === b < 0) continue
          const t = a / (a - b)
          sx += c0[0] + (c1[0] - c0[0]) * t
          sy += c0[1] + (c1[1] - c0[1]) * t
          sz += c0[2] + (c1[2] - c0[2]) * t
          count++
        }
        if (!count) continue
        index[at(i, j, m)] = verts.length / 3
        verts.push(
          lo[0] + (i + sx / count) * cell,
          lo[1] + (j + sy / count) * cell,
          lo[2] + (m + sz / count) * cell
        )
      }
  const tris = [],
    quad = (a, b, c, d, flip) => {
      if (a < 0 || b < 0 || c < 0 || d < 0) return
      if (flip) tris.push(a, c, b, a, d, c)
      else tris.push(a, b, c, a, c, d)
    }
  for (let m = 1; m < nz - 1; m++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const here = field[at(i, j, m)] < 0
        if (here !== field[at(i + 1, j, m)] < 0)
          quad(
            index[at(i, j - 1, m - 1)],
            index[at(i, j, m - 1)],
            index[at(i, j, m)],
            index[at(i, j - 1, m)],
            !here
          )
        if (here !== field[at(i, j + 1, m)] < 0)
          quad(
            index[at(i - 1, j, m - 1)],
            index[at(i - 1, j, m)],
            index[at(i, j, m)],
            index[at(i, j, m - 1)],
            !here
          )
        if (here !== field[at(i, j, m + 1)] < 0)
          quad(
            index[at(i - 1, j - 1, m)],
            index[at(i, j - 1, m)],
            index[at(i, j, m)],
            index[at(i - 1, j, m)],
            !here
          )
      }
  const count = verts.length / 3,
    normals = new Float32Array(count * 3),
    colors = new Float32Array(count * 3),
    e = cell * 0.5
  for (let v = 0; v < count; v++) {
    const x = verts[v * 3],
      y = verts[v * 3 + 1],
      z = verts[v * 3 + 2],
      gx = sdf(x + e, y, z) - sdf(x - e, y, z),
      gy = sdf(x, y + e, z) - sdf(x, y - e, z),
      gz = sdf(x, y, z + e) - sdf(x, y, z - e),
      n = Math.hypot(gx, gy, gz) || 1
    normals[v * 3] = gx / n
    normals[v * 3 + 1] = gy / n
    normals[v * 3 + 2] = gz / n
    let near = limbs[0],
      best = Infinity,
      spot = null,
      spotBest = Infinity
    for (const l of limbs) {
      const d = limbDistance(l, x, y, z)
      if (d < best) {
        best = d
        near = l
      }
      if (l.own && l.small && d < l.r * 0.7 && d < spotBest) {
        spotBest = d
        spot = l
      }
    }
    if (spot) near = spot
    colors[v * 3] = near.color.r
    colors[v * 3 + 1] = near.color.g
    colors[v * 3 + 2] = near.color.b
  }
  const g = new T.BufferGeometry(),
    positions = new Float32Array(verts)
  g.setAttribute("position", new T.BufferAttribute(positions, 3))
  g.setAttribute("normal", new T.BufferAttribute(normals, 3))
  g.setAttribute("color", new T.BufferAttribute(colors, 3))
  g.setAttribute("uv", worldUV(positions, normals))
  g.setIndex(tris)
  g.userData.world = true
  return g
}
function loftGeometry(p) {
  const rows = p.sections,
    ring = mobile() ? 28 : 52,
    span = 8,
    rowsOut = []
  const mix = (a, b, c, d, f) =>
    0.5 *
    (2 * b +
      (c - a) * f +
      (2 * a - 5 * b + 4 * c - d) * f * f +
      (3 * b - a - 3 * c + d) * f * f * f)
  for (let i = 0; i < rows.length - 1; i++)
    for (let s = 0; s < (i === rows.length - 2 ? span + 1 : span); s++) {
      const f = s / span,
        a = rows[Math.max(i - 1, 0)],
        b = rows[i],
        c = rows[i + 1],
        d = rows[Math.min(i + 2, rows.length - 1)]
      rowsOut.push(
        b.map((_, n) => {
          const v = mix(a[n], b[n], c[n], d[n], f)
          return n === 1 || n === 2
            ? Math.max(v, 0.001)
            : n === 3
              ? Math.max(0.5, v)
              : v
        })
      )
    }
  const pick = {
      y: (t, a, b) => [a, t, b],
      z: (t, a, b) => [a, b, t],
      x: (t, a, b) => [t, b, a],
    }[p.axis],
    pos = [],
    idx = [],
    pow = (v, e) => Math.sign(v) * Math.abs(v) ** e
  const addRing = (r) => {
    const [t, w, d, n, ox, oy] = r
    for (let q = 0; q < ring; q++) {
      const th = (q / ring) * Math.PI * 2,
        a = ox + pow(Math.cos(th), 2 / n) * (w / 2),
        b = oy + pow(Math.sin(th), 2 / n) * (d / 2)
      pos.push(...pick(t, a, b))
    }
  }
  rowsOut.forEach(addRing)
  for (let i = 0; i < rowsOut.length - 1; i++)
    for (let q = 0; q < ring; q++) {
      const a = i * ring + q,
        b = i * ring + ((q + 1) % ring),
        c = a + ring,
        d = b + ring
      idx.push(a, c, b, b, c, d)
    }
  for (const [row, flip] of [
    [rowsOut[0], true],
    [rowsOut[rowsOut.length - 1], false],
  ]) {
    const base = pos.length / 3
    addRing(row)
    pos.push(...pick(row[0], row[4], row[5]))
    const hub = base + ring
    for (let q = 0; q < ring; q++) {
      const a = base + q,
        b = base + ((q + 1) % ring)
      // Wound like the sides: the whole skin is turned outwards together below.
      if (flip) idx.push(hub, a, b)
      else idx.push(hub, b, a)
    }
  }
  let volume = 0
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3]
    volume +=
      pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) -
      pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c]) +
      pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c])
  }
  if (volume < 0)
    for (let i = 0; i < idx.length; i += 3) {
      const t = idx[i + 1]
      idx[i + 1] = idx[i + 2]
      idx[i + 2] = t
    }
  const g = new T.BufferGeometry(),
    positions = new Float32Array(pos)
  g.setAttribute("position", new T.BufferAttribute(positions, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  g.setAttribute("uv", worldUV(positions, g.attributes.normal.array))
  g.userData.world = true
  return g
}
function hullGeometry(p) {
  const stations = mobile() ? 28 : 48,
    around = mobile() ? 10 : 18,
    pos = [],
    idx = [],
    half = p.beam / 2,
    sheer = p.depth * 0.12
  const widthAt = (t) => {
    const bow = Math.sin((Math.min(1, t / 0.62) * Math.PI) / 2) ** 0.8,
      stern =
        p.transom +
        (1 - p.transom) * Math.sin((Math.min(1, (1 - t) / 0.45) * Math.PI) / 2)
    return Math.min(bow, stern)
  }
  const keelAt = (t) =>
      p.depth * 0.5 * Math.abs(t * 2 - 1) ** 2.6 * (t < 0.5 ? 1 : 0.3),
    topAt = (t) => p.depth + sheer * (t * 2 - 1) ** 2 * (t > 0.5 ? 0.5 : 1)
  const ringPoint = (t, a, inset) => {
    const w = Math.max(widthAt(t) * half - inset, 0.0005),
      bottom = keelAt(t) + inset * 1.2,
      top = topAt(t),
      s = Math.sin(a),
      c = Math.cos(a),
      r = Math.abs(c) ** 0.72 * Math.sign(c)
    return [
      (0.5 - t) * p.length,
      top - (top - bottom) * Math.abs(s) ** 0.8,
      r * w,
    ]
  }
  const shell = (inset) => {
    const base = pos.length / 3
    for (let i = 0; i <= stations; i++) {
      const t = (i / stations) * 0.996 + 0.002
      for (let q = 0; q <= around; q++)
        pos.push(...ringPoint(t, (q / around) * Math.PI, inset))
    }
    return base
  }
  const outer = shell(0),
    inner = shell(p.wall),
    row = around + 1,
    quad = (a, b, c, d) => idx.push(a, b, c, a, c, d)
  for (let i = 0; i < stations; i++)
    for (let q = 0; q < around; q++) {
      const a = i * row + q
      quad(outer + a, outer + a + row, outer + a + row + 1, outer + a + 1)
      quad(inner + a, inner + a + 1, inner + a + row + 1, inner + a + row)
    }
  for (let i = 0; i < stations; i++) {
    quad(
      outer + i * row,
      inner + i * row,
      inner + (i + 1) * row,
      outer + (i + 1) * row
    )
    quad(
      outer + i * row + around,
      outer + (i + 1) * row + around,
      inner + (i + 1) * row + around,
      inner + i * row + around
    )
  }
  for (const [i, flip] of [
    [0, false],
    [stations, true],
  ])
    for (let q = 0; q < around; q++) {
      const a = outer + i * row + q,
        b = a + 1,
        c = inner + i * row + q + 1,
        d = inner + i * row + q
      if (flip) quad(a, b, c, d)
      else quad(a, d, c, b)
    }
  for (const i of [0, stations]) {
    const t = (i / stations) * 0.996 + 0.002,
      base = pos.length / 3
    for (let q = 0; q <= around; q++)
      pos.push(...ringPoint(t, (q / around) * Math.PI, 0))
    pos.push((0.5 - t) * p.length, topAt(t), 0)
    for (let q = 0; q < around; q++)
      idx.push(base + around + 1, base + q, base + q + 1)
  }
  const g = new T.BufferGeometry(),
    positions = new Float32Array(pos)
  g.setAttribute("position", new T.BufferAttribute(positions, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  g.setAttribute("uv", worldUV(positions, g.attributes.normal.array))
  g.userData.world = true
  return g
}
function wedgeGeometry(p) {
  const [w, h, d] = p.size || [1, 1, 1]
  const hw = w / 2,
    hh = h / 2
  const shape = new T.Shape([
    new T.Vector2(-hw, -hh),
    new T.Vector2(hw, -hh),
    new T.Vector2(-hw, hh),
  ])
  return extrudeGeometry(shape, d, p.bevel || 0)
}
function prismGeometry(p) {
  const sides = Math.max(3, Math.min(24, Math.round(p.sides || 6)))
  const r = p.radius || 0.5
  const shape = new T.Shape()
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 + Math.PI / sides
    const x = Math.cos(a) * r,
      y = Math.sin(a) * r
    if (i === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  shape.closePath()
  const g = extrudeGeometry(shape, p.height || 1, p.bevel || 0)
  g.rotateX(-Math.PI / 2)
  return g
}
function pyramidGeometry(p) {
  const sides = Math.max(3, Math.min(12, Math.round(p.sides || 4)))
  const g = new T.CylinderGeometry(
    p.topRadius || 0,
    p.radius || 0.5,
    p.height || 1,
    sides
  )
  if (sides === 4) g.rotateY(Math.PI / 4)
  return g
}
function ringGeometry(p) {
  const outer = p.outerRadius || 0.5,
    inner = Math.min(outer * 0.96, Math.max(0.001, p.innerRadius || outer * 0.55)),
    arcDeg = p.arc ?? 360,
    shape = new T.Shape()
  if (arcDeg >= 359.5) {
    shape.absarc(0, 0, outer, 0, Math.PI * 2, false)
    const hole = new T.Path()
    hole.absarc(0, 0, inner, 0, Math.PI * 2, true)
    shape.holes.push(hole)
  } else {
    const rad = T.MathUtils.degToRad(Math.max(1, arcDeg))
    shape.absarc(0, 0, outer, 0, rad, false)
    shape.absarc(0, 0, inner, rad, 0, true)
    shape.closePath()
  }
  const g = extrudeGeometry(shape, p.height || 0.15, p.bevel || 0)
  g.rotateX(-Math.PI / 2)
  return g
}
function domeGeometry(p) {
  const r = p.radius || 0.5,
    h = p.height ?? r,
    n = segments(r, 16, 64),
    arc = T.MathUtils.degToRad(p.arc ?? 360),
    theta = T.MathUtils.degToRad(p.thetaLength ?? 90)
  const g = new T.SphereGeometry(r, n, Math.max(8, Math.round(n * 0.45)), 0, arc, 0, theta)
  if (r > 0 && Math.abs(h - r) > 0.0005) g.scale(1, h / r, 1)
  return g
}
function archGeometry(p) {
  const w = p.width || 1,
    h = p.height || 1,
    d = p.depth || 0.25,
    hw = w / 2,
    t = Math.min(hw * 0.9, Math.max(0.005, p.thickness || Math.min(w, h) * 0.2)),
    rx = hw,
    springY = Math.max(0, h - rx),
    innerRx = Math.max(0.002, rx - t)
  const shape = new T.Shape()
  shape.moveTo(-hw, 0)
  shape.lineTo(-hw, springY)
  shape.absarc(0, springY, rx, Math.PI, 0, true)
  shape.lineTo(hw, 0)
  shape.lineTo(innerRx, 0)
  shape.lineTo(innerRx, springY)
  shape.absarc(0, springY, innerRx, 0, Math.PI, false)
  shape.lineTo(-innerRx, 0)
  shape.closePath()
  const g = extrudeGeometry(shape, d, p.bevel || 0)
  g.translate(0, -h / 2, 0)
  return g
}
function helixGeometry(p) {
  const r0 = p.radius || 0.35,
    r1 = p.topRadius ?? r0,
    h = p.height || 1,
    turns = Math.max(0.25, Math.min(16, p.turns || 3)),
    tube = p.tube || 0.05,
    samples = Math.min(280, Math.max(24, Math.round(turns * 28))),
    pts = []
  for (let i = 0; i <= samples; i++) {
    const t = i / samples,
      ang = t * turns * Math.PI * 2,
      rad = r0 + (r1 - r0) * t
    pts.push(new T.Vector3(Math.cos(ang) * rad, (t - 0.5) * h, Math.sin(ang) * rad))
  }
  const curve = new T.CatmullRomCurve3(pts, false, "centripetal", 0.5)
  return pipeGeometry(curve, samples, tube, Math.max(8, segments(tube, 8, 18)))
}
function starGeometry(p) {
  const count = Math.max(3, Math.min(16, Math.round(p.points || 5))),
    outer = p.outerRadius || 0.5,
    inner = Math.min(outer * 0.95, Math.max(0.001, p.innerRadius || outer * 0.44)),
    shape = new T.Shape()
  for (let i = 0; i < count * 2; i++) {
    const a = (i / (count * 2)) * Math.PI * 2 - Math.PI / 2,
      r = i % 2 === 0 ? outer : inner,
      x = Math.cos(a) * r,
      y = Math.sin(a) * r
    if (i === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  shape.closePath()
  return extrudeGeometry(shape, p.depth || 0.15, p.bevel ?? 0.015)
}
function polyhedronGeometry(p) {
  const r = p.radius || 0.5,
    detail = Math.max(0, Math.min(3, Math.round(p.detail || 0))),
    kind = p.kind || p.shape || "icosahedron"
  let g
  if (kind === "octahedron") g = new T.OctahedronGeometry(r, detail)
  else if (kind === "dodecahedron") g = new T.DodecahedronGeometry(r, detail)
  else if (kind === "tetrahedron") g = new T.TetrahedronGeometry(r, detail)
  else g = new T.IcosahedronGeometry(r, detail)
  g.setAttribute("uv", worldUV(g.attributes.position.array, g.attributes.normal.array))
  g.userData.world = true
  return g
}
function customMeshGeometry(p) {
  const verts = Array.isArray(p.vertices) ? p.vertices : [],
    faces = Array.isArray(p.faces) ? p.faces : []
  if (verts.length < 3 || !faces.length) return null
  const pos = new Float32Array(verts.length * 3)
  for (let i = 0; i < verts.length; i++) {
    pos[i * 3] = verts[i][0]
    pos[i * 3 + 1] = verts[i][1]
    pos[i * 3 + 2] = verts[i][2]
  }
  const idx = []
  for (const f of faces) idx.push(f[0], f[1], f[2])
  const g = new T.BufferGeometry()
  g.setAttribute("position", new T.BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  g.setAttribute("uv", worldUV(pos, g.attributes.normal.array))
  g.userData.world = true
  return g
}
export function buildGeometry(p) {
  switch (p.type) {
    case "hull":
      return hullGeometry(p)
    case "blob":
      return blobGeometry(p)
    case "loft":
      return loftGeometry(p)
    case "wedge":
      return wedgeGeometry(p)
    case "prism":
      return prismGeometry(p)
    case "pyramid":
      return pyramidGeometry(p)
    case "ring":
      return ringGeometry(p)
    case "dome":
      return domeGeometry(p)
    case "arch":
      return archGeometry(p)
    case "helix":
      return helixGeometry(p)
    case "star":
      return starGeometry(p)
    case "polyhedron":
      return polyhedronGeometry(p)
    case "mesh":
      return customMeshGeometry(p)
    case "box": {
      const smallest = Math.min(...p.size),
        round = Math.min(
          p.round > 0 ? p.round : smallest * (DETAIL < 1 ? 0.01 : 0.04),
          smallest / 2
        )
      return new RoundedBoxGeometry(
        ...p.size,
        DETAIL < 1 ? 1 : mobile() ? 2 : 3,
        round
      )
    }
    case "sphere": {
      const n = segments(p.radius, 16, 64)
      return new T.SphereGeometry(p.radius, n, Math.round(n * 0.7))
    }
    case "cylinder": {
      if (p.radialSegments != null && p.radialSegments < 16) {
        return new T.CylinderGeometry(
          p.radiusTop,
          p.radiusBottom,
          p.height,
          Math.max(3, Math.min(64, Math.round(p.radialSegments)))
        )
      }
      const { radiusTop: t, radiusBottom: b, height: h } = p,
        biggest = Math.max(t, b),
        r = Math.min(
          p.round > 0 ? p.round : Math.min(biggest * 0.05, h * 0.08),
          h / 2,
          Math.max(Math.min(t || biggest, b || biggest), 0.0001)
        )
      const y = h / 2,
        ring = (cx, cy, from, to) => {
          const out = []
          for (let a = 0; a <= 4; a++) {
            const q = from + ((to - from) * a) / 4
            out.push([cx + Math.cos(q) * r, cy + Math.sin(q) * r])
          }
          return out
        }
      const path = [
        [0, -y],
        ...(b > 0 ? ring(b - r, -y + r, -Math.PI / 2, 0) : [[0, -y]]),
        ...(t > 0 ? ring(t - r, y - r, 0, Math.PI / 2) : [[0, y]]),
        [0, y],
      ]
      return lathe(path, biggest)
    }
    case "cone":
      return new T.CylinderGeometry(
        0,
        p.radius,
        p.height,
        p.radialSegments != null
          ? Math.max(3, Math.min(64, Math.round(p.radialSegments)))
          : segments(p.radius, 16, 64)
      )
    case "torus":
      return torusGeometry(p)
    case "capsule":
      return new T.CapsuleGeometry(
        p.radius,
        p.length,
        DETAIL < 1 ? 2 : mobile() ? 4 : 8,
        segments(p.radius, 10, 32)
      )
    case "lathe":
      return lathe(
        outline(p.points, p.smooth),
        Math.max(...p.points.map((q) => q[0]))
      )
    case "vessel":
      return vesselGeometry(p)
    case "extrude": {
      const shape =
        p.round > 0
          ? roundedPolygon(p.points, p.round)
          : new T.Shape(p.points.map(([x, y]) => new T.Vector2(x, y)))
      for (const hole of p.holes || [])
        shape.holes.push(new T.Path(hole.map(([x, y]) => new T.Vector2(x, y))))
      return extrudeGeometry(shape, p.depth, p.bevel)
    }
    case "tube":
      return tubeGeometry(p)
    case "gear":
      return gearGeometry(p)
    default:
      return null
  }
}

/* ---------- Surfaces (from the original builder) ---------- */
const DENSITY = {
  wood: 0.9,
  metal: 1,
  fabric: 2.2,
  stone: 1.1,
  concrete: 1,
  leather: 2,
  rubber: 2.5,
  clay: 1.3,
  stoneware: 1.2,
  marble: 0.7,
}

function drawPattern(kind) {
  const size = mobile() ? 256 : 512,
    c = document.createElement("canvas")
  c.width = c.height = size
  const x = c.getContext("2d")
  let seed = (kind.length * 7919 + kind.charCodeAt(0)) % 2147483647
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const grey = (v, a = 1) =>
      `rgba(${Math.round(v)},${Math.round(v)},${Math.round(v)},${a})`,
    k = size / 256
  const dots = (n, lo, hi, tone, alpha) => {
    for (let i = 0; i < n; i++) {
      x.fillStyle = grey(tone(), alpha)
      x.beginPath()
      x.arc(rnd() * size, rnd() * size, (lo + rnd() * (hi - lo)) * k, 0, 7)
      x.fill()
    }
  }
  x.fillStyle = grey(240)
  x.fillRect(0, 0, size, size)
  if (kind === "wood") {
    for (let i = 0; i < 70; i++) {
      const y = rnd() * size,
        bend = (2 + rnd() * 16) * k
      x.strokeStyle = grey(150 + rnd() * 80, 0.16)
      x.lineWidth = (0.5 + rnd() * 3) * k
      x.beginPath()
      x.moveTo(0, y)
      x.bezierCurveTo(size / 3, y + bend, (size * 2) / 3, y - bend, size, y)
      x.stroke()
    }
    for (let i = 0; i < 500; i++) {
      x.fillStyle = grey(170, 0.12)
      x.fillRect(rnd() * size, rnd() * size, (4 + rnd() * 18) * k, 1)
    }
  } else if (kind === "metal")
    for (let i = 0; i < 420; i++) {
      x.fillStyle = grey(222 + rnd() * 33, 0.22)
      x.fillRect(0, rnd() * size, size, 1)
    }
  else if (kind === "fabric") {
    const g = Math.max(2, Math.round(2 * k))
    for (let i = 0; i < size; i += g * 2) {
      x.fillStyle = grey(200, 0.32)
      x.fillRect(i, 0, g, size)
      x.fillStyle = grey(255, 0.22)
      x.fillRect(0, i, size, g)
    }
    dots(1400, 0.3, 0.8, () => 150 + rnd() * 90, 0.12)
  } else if (kind === "stone") {
    dots(3800, 0.4, 1.8, () => 130 + rnd() * 120, 0.3)
    dots(90, 3, 10, () => 170 + rnd() * 70, 0.1)
  } else if (kind === "concrete") {
    dots(4200, 0.3, 1, () => 170 + rnd() * 80, 0.25)
    dots(70, 0.8, 2.2, () => 110, 0.35)
  } else if (kind === "leather")
    dots(2400, 1.2, 3.2, () => 190 + rnd() * 50, 0.2)
  else if (kind === "rubber") dots(2200, 0.3, 0.8, () => 190 + rnd() * 50, 0.3)
  else if (kind === "clay") {
    dots(3000, 0.3, 1.2, () => 160 + rnd() * 90, 0.28)
    dots(240, 0.8, 2, () => 120, 0.2)
  } else if (kind === "stoneware") {
    dots(620, 0.25, 0.6, () => 80 + rnd() * 50, 0.5)
    dots(70, 0.6, 1.05, () => 70 + rnd() * 40, 0.45)
    dots(50, 0.3, 0.8, () => 255, 0.35)
  } else if (kind === "marble") {
    for (let i = 0; i < 14; i++) {
      let px = rnd() * size,
        py = rnd() * size,
        a = rnd() * 7
      x.strokeStyle = grey(95 + rnd() * 60, 0.22 + rnd() * 0.26)
      x.lineWidth = (0.5 + rnd() * 2.4) * k
      x.beginPath()
      x.moveTo(px, py)
      for (let n = 0; n < 30; n++) {
        a += (rnd() - 0.5) * 1.1
        px += Math.cos(a) * 12 * k
        py += Math.sin(a) * 12 * k
        x.lineTo(px, py)
      }
      x.stroke()
    }
  } else return null
  const t = new T.CanvasTexture(c)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = mobile() ? 2 : 4
  return t
}

export type ExportKind = "glb" | "stl" | "obj"
export type CameraMode = "orbit" | "pan"

type Options = {
  /** Called when the person starts moving the camera (stops the turntable). */
  onInteract?: () => void
  /** Called with the selected part indices after a click on the model. */
  onSelect?: (indices: number[]) => void
}

export class Viewport {
  private renderer
  private scene
  private camera
  private controls
  private model
  private glow
  private ground
  private floor
  private grid
  private sun
  private meshes = []
  private shapes = new Map()
  private patterns = {}
  private tiles = new Map()
  private popping = []
  private selected = new Set<number>()
  private wanted
  private fitting = false
  private dirty = true
  private frame = 0
  private visible = true
  private observers = []
  private disposed = false
  private spin = false
  private spinUntil = 0
  private stand = null
  private wire = false
  private lowPoly = false
  private explodeAmount = 0
  // Set once the person turns or zooms the camera themselves; until then a
  // resized viewer re-frames the model so it always fits.
  private userMoved = false
  // Ambient occlusion (desktop): soft darkening where parts meet and in
  // creases, which is what makes a model read as one solid object.
  private composer = null
  private ao = null
  private stage
  private opts: Options

  constructor(
    canvas: HTMLCanvasElement,
    stage: HTMLElement,
    opts: Options = {}
  ) {
    this.stage = stage
    this.opts = opts
    const renderer = (this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: false,
      powerPreference: "high-performance",
    }))
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile() ? 1.75 : 2))
    renderer.toneMapping = T.NeutralToneMapping
    renderer.toneMappingExposure = 1
    renderer.outputColorSpace = T.SRGBColorSpace
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFSoftShadowMap
    const scene = (this.scene = new T.Scene()),
      camera = (this.camera = new T.PerspectiveCamera(36, 1, 0.01, 200))
    if (!mobile()) {
      try {
        const composer = new EffectComposer(renderer)
        composer.addPass(new RenderPass(scene, camera))
        const ao = new GTAOPass(scene, camera, 2, 2)
        ao.output = GTAOPass.OUTPUT.Default
        ao.blendIntensity = 0.85
        composer.addPass(ao)
        composer.addPass(new OutputPass())
        this.composer = composer
        this.ao = ao
      } catch {
        this.composer = null
      }
    }
    const pmrem = new T.PMREMGenerator(renderer)
    this.envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = this.envMap
    pmrem.dispose()
    scene.environmentIntensity = 0.92
    const sun = (this.sun = new T.DirectionalLight(0xffffff, 2.15))
    sun.position.set(3, 6, 4)
    sun.castShadow = true
    sun.shadow.mapSize.set(mobile() ? 1024 : 2048, mobile() ? 1024 : 2048)
    sun.shadow.bias = -0.0002
    sun.shadow.normalBias = 0.012
    sun.shadow.radius = 5
    const rim = new T.DirectionalLight(0xdfe8ff, 1.25)
    rim.position.set(-4, 3, -5)
    const fill = new T.DirectionalLight(0xfff6ea, 0.62)
    fill.position.set(-3, 2, 4)
    scene.add(
      sun,
      sun.target,
      rim,
      fill,
      new T.HemisphereLight(0xffffff, 0x1a1a1a, 0.45)
    )
    const ground = (this.ground = new T.Mesh(
      new T.PlaneGeometry(40, 40),
      new T.ShadowMaterial({ opacity: 0.45, depthWrite: false })
    ))
    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true
    ground.renderOrder = 2
    scene.add(ground)
    const glowCanvas = document.createElement("canvas")
    glowCanvas.width = glowCanvas.height = 256
    const gx = glowCanvas.getContext("2d"),
      glowFill = gx.createRadialGradient(128, 128, 0, 128, 128, 128)
    glowFill.addColorStop(0, "rgba(150,150,150,.26)")
    glowFill.addColorStop(0.6, "rgba(120,120,120,.1)")
    glowFill.addColorStop(1, "rgba(120,120,120,0)")
    gx.fillStyle = glowFill
    gx.fillRect(0, 0, 256, 256)
    this.glowTexture = new T.CanvasTexture(glowCanvas)
    const floor = (this.floor = new T.Mesh(
      new T.PlaneGeometry(1, 1),
      new T.MeshBasicMaterial({
        map: this.glowTexture,
        transparent: true,
        depthWrite: false,
      })
    ))
    floor.rotation.x = -Math.PI / 2
    floor.renderOrder = 1
    scene.add(floor)
    // A quiet floor grid drawn in a shader: crisp, even lines at any zoom,
    // fading out in a circle around the model instead of running to the
    // horizon. Reads in light and dark.
    const grid = (this.grid = new T.Mesh(
      new T.PlaneGeometry(1, 1),
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uColor: { value: new T.Color(0x8a8a8a) },
          uOpacity: { value: 0.16 },
          uCells: { value: 24 },
        },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform vec3 uColor; uniform float uOpacity; uniform float uCells; varying vec2 vUv;
          void main(){
            vec2 g = vUv * uCells;
            vec2 w = fwidth(g);
            vec2 l = abs(fract(g - 0.5) - 0.5) / max(w, 1e-4);
            float line = 1.0 - min(min(l.x, l.y), 1.0);
            float fade = 1.0 - smoothstep(0.18, 0.5, distance(vUv, vec2(0.5)));
            float a = line * fade * uOpacity;
            if (a < 0.002) discard;
            gl_FragColor = vec4(uColor, a);
          }`,
      })
    ))
    grid.rotation.x = -Math.PI / 2
    grid.renderOrder = 0
    scene.add(grid)
    this.model = new T.Group()
    this.glow = new T.Group()
    scene.add(this.model, this.glow)
    const controls = (this.controls = new OrbitControls(camera, canvas))
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.maxPolarAngle = Math.PI * 0.62
    controls.minDistance = 0.3
    controls.maxDistance = 40
    controls.zoomSpeed = 0.9
    camera.position.set(2.6, 1.8, 3.6)
    controls.target.set(0, 0.8, 0)
    this.wanted = { target: new T.Vector3(0, 0.8, 0), distance: 4.8 }
    controls.addEventListener("change", () => {
      this.dirty = true
      this.wake()
    })
    controls.addEventListener("start", () => {
      this.userMoved = true
      this.fitting = false
      this.setSpin(false)
      this.opts.onInteract?.()
    })

    let down = null
    const onDown = (e) => {
      down =
        e.isPrimary && e.button === 0
          ? { x: e.clientX, y: e.clientY, at: Date.now() }
          : null
    }
    const onUp = (e) => {
      if (
        down &&
        Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6 &&
        Date.now() - down.at < 500
      )
        this.pick(e)
      down = null
    }
    canvas.addEventListener("pointerdown", onDown)
    canvas.addEventListener("pointerup", onUp)
    this.observers.push(() => {
      canvas.removeEventListener("pointerdown", onDown)
      canvas.removeEventListener("pointerup", onUp)
    })

    const resize = new ResizeObserver(() => this.resize())
    resize.observe(stage)
    this.observers.push(() => resize.disconnect())
    // Nothing renders while the viewport is scrolled away or the tab is hidden.
    const seen = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting
      if (this.visible) this.wake()
    })
    seen.observe(stage)
    this.observers.push(() => seen.disconnect())
    const onVisibility = () => {
      if (!document.hidden) this.wake()
    }
    document.addEventListener("visibilitychange", onVisibility)
    this.observers.push(() =>
      document.removeEventListener("visibilitychange", onVisibility)
    )
    canvas.addEventListener("webglcontextlost", (e) => e.preventDefault())
    this.resize()
  }

  /* ---------- Parts ---------- */
  private geometryOf(p) {
    const shape = Object.fromEntries(
        Object.entries(p).filter(
          ([k]) =>
            k !== "name" &&
            k !== "position" &&
            k !== "rotation" &&
            k !== "scale" &&
            k !== "material" &&
            k !== "metalness" &&
            k !== "roughness" &&
            k !== "opacity" &&
            k !== "emissive" &&
            (p.type === "blob" || k !== "color")
        )
      ),
      key = DETAIL + JSON.stringify(shape)
    if (!this.shapes.has(key)) {
      const g = buildGeometry(p)
      if (!g) return null
      g.computeBoundingBox()
      this.shapes.set(key, g)
    }
    return this.shapes.get(key)
  }
  /** A finish's colour, relief and gloss tiles, repeated to suit a part's size. */
  private tileOf(kind, u, v) {
    if (this.patterns[kind] === undefined) {
      const map = drawPattern(kind)
      this.patterns[kind] = map
        ? { map, ...surfaceMapsFrom(kind, map) }
        : null
    }
    const base = this.patterns[kind]
    if (!base) return null
    const a = Math.max(1, Math.round(u * DENSITY[kind] * 2) / 2),
      b = Math.max(1, Math.round(v * DENSITY[kind] * 2) / 2),
      key = `${kind}:${a}:${b}`
    if (!this.tiles.has(key)) {
      const tile = (t) => {
        if (!t) return null
        const c = t.clone()
        c.wrapS = c.wrapT = T.RepeatWrapping
        c.anisotropy = mobile() ? 2 : 4
        c.repeat.set(a, b)
        c.needsUpdate = true
        return c
      }
      this.tiles.set(key, {
        map: tile(base.map),
        normalMap: tile(base.normal),
        roughnessMap: tile(base.rough),
      })
    }
    return this.tiles.get(key)
  }
  private meshOf(p) {
    const geometry = this.geometryOf(p)
    if (!geometry) return null
    const see = p.opacity < 1,
      box = geometry.boundingBox,
      sx = (box.max.x - box.min.x) * p.scale[0],
      sy = (box.max.y - box.min.y) * p.scale[1],
      sz = (box.max.z - box.min.z) * p.scale[2],
      round = ["lathe", "vessel", "cylinder", "cone", "sphere"].includes(p.type)
    const surface = geometry.userData.world
      ? this.tileOf(p.material, 1, 1)
      : p.material
        ? this.tileOf(
            p.material,
            round ? Math.PI * Math.max(sx, sz) : Math.max(sx, sz),
            geometry.userData.length
              ? geometry.userData.length * p.scale[1]
              : Math.max(sy, Math.min(sx, sz))
          )
        : null
    const tone = new T.Color(p.color)
    if (p.material === "marble") tone.multiplyScalar(0.72)
    const painted = Boolean(geometry.attributes.color)
    const shell =
      p.type === "lathe" ||
      p.type === "extrude" ||
      p.type === "vessel" ||
      p.type === "hull" ||
      p.type === "dome" ||
      p.type === "mesh"
    const look = {
      color: painted ? 0xffffff : tone,
      vertexColors: painted,
      wireframe: this.wire,
      flatShading: this.lowPoly,
      ...(surface
        ? {
            map: surface.map,
            normalMap: this.lowPoly ? null : surface.normalMap,
            roughnessMap: surface.roughnessMap,
          }
        : {}),
      ...(p.emissive ? { emissive: p.emissive, emissiveIntensity: 1.2 } : {}),
      side: shell ? T.DoubleSide : T.FrontSide,
    }
    const finish = see && p.material !== "glass" ? "glass" : p.material || "plain"
    const material = finishMaterial({
      finish,
      name: p.name || "",
      tone,
      look,
      metalness: p.metalness,
      roughness: p.roughness,
      opacity: p.opacity,
      thin: Math.max(Math.min(sx, sy, sz), 0.001),
      thick: Math.max(sx, sy, sz),
      lowPower: mobile(),
      thinShell: p.type === "vessel" || p.type === "lathe",
    })
    const mesh = new T.Mesh(geometry, material)
    mesh.name = p.name || p.type
    mesh.castShadow = !see
    mesh.receiveShadow = true
    mesh.position.set(...p.position)
    mesh.rotation.set(...p.rotation.map((d) => T.MathUtils.degToRad(d)))
    mesh.scale.set(...p.scale)
    return mesh
  }
  private draw(part: Part, index: number, animate: boolean) {
    let mesh = null
    try {
      mesh = this.meshOf(part)
    } catch {
      /* a shape that can't be drawn is skipped */
    }
    this.meshes[index] = mesh
    if (!mesh) return
    mesh.userData.index = index
    mesh.userData.part = part
    mesh.userData.basePosition = mesh.position.clone()
    this.model.add(mesh)
    if (animate && !reducedMotion()) {
      mesh.userData.full = mesh.scale.clone()
      mesh.userData.t = 0
      mesh.scale.multiplyScalar(0.001)
      this.popping.push(mesh)
    }
  }
  private erase(index: number) {
    const old = this.meshes[index]
    if (!old) return
    this.popping = this.popping.filter((m) => m !== old)
    this.model.remove(old)
    old.material.dispose()
    this.meshes[index] = null
    this.selected.delete(index)
  }
  private freeShapes() {
    for (const g of this.shapes.values()) g.dispose()
    this.shapes.clear()
  }
  clear() {
    this.clearSelection(false)
    this.popping = []
    this.explodeAmount = 0
    for (const m of [...this.model.children]) {
      m.material.dispose()
      this.model.remove(m)
    }
    this.meshes = []
    this.freeShapes()
    this.model.rotation.y = 0
    this.glow.rotation.y = 0
    this.dirty = true
    this.wake()
  }
  addPart(part: Part, animate = true) {
    this.draw(part, this.meshes.length, animate)
    this.refit()
  }
  /**
   * Replaces one part in place. The camera only reframes when asked (an
   * edit stream); a colour or material change keeps the view and selection.
   */
  setPart(index: number, part: Part, reframe = true) {
    const wasSelected = this.selected.has(index)
    const prevExplode = this.explodeAmount
    this.erase(index)
    this.draw(part, index, false)
    if (wasSelected && this.meshes[index]) {
      this.selected.add(index)
      this.paint(this.meshes[index], true)
    }
    if (prevExplode > 0.001) this.applyExplode(prevExplode)
    this.refit(reframe)
  }
  removePart(index: number) {
    const prevExplode = this.explodeAmount
    this.erase(index)
    if (prevExplode > 0.001) this.applyExplode(prevExplode)
    this.refit()
  }
  showParts(parts: Part[], animate = false) {
    this.userMoved = false
    this.clear()
    parts.forEach((p, i) => this.draw(p, i, animate))
    this.refit()
  }
  /**
   * Low-poly models are faceted on purpose: fewer segments, flat shading,
   * no surface relief. Everything is redrawn when the style changes.
   */
  setStyle(style: "default" | "lowpoly") {
    const low = style === "lowpoly"
    // The detail level is shared by every viewer: always match this one.
    DETAIL = low ? 0.3 : 1
    if (low === this.lowPoly) return
    this.lowPoly = low
    const prevExplode = this.explodeAmount
    const parts = this.meshes.map((m) => m?.userData.part ?? null)
    this.clear()
    this.freeShapes()
    parts.forEach((p, i) => p && this.draw(p, i, false))
    if (prevExplode > 0.001) this.setExplode(prevExplode)
    this.refit(false)
  }
  private applyExplode(amount: number) {
    const active = this.meshes.filter(Boolean)
    if (!active.length) return
    // Always base offsets from un-exploded positions so repeated updates stay clean.
    for (const m of active) {
      if (m.userData.basePosition) m.position.copy(m.userData.basePosition)
    }
    if (amount <= 0.001) return
    const box = new T.Box3()
    for (const m of active) box.expandByObject(m)
    const center = box.getCenter(new T.Vector3())
    const span = Math.max(box.getSize(new T.Vector3()).length(), 0.25)
    active.forEach((m, idx) => {
      const mBox = new T.Box3().setFromObject(m)
      const partCenter = mBox.getCenter(new T.Vector3())
      const dir = partCenter.clone().sub(center)
      if (dir.lengthSq() < 1e-4) {
        const yStep = idx - (active.length - 1) / 2
        dir.set((idx % 2 === 0 ? 1 : -1) * 0.25, Math.abs(yStep) * 0.5 + 0.15, 0)
      }
      const distRatio = Math.min(1.6, Math.max(0.28, dir.length() / (span * 0.45)))
      dir.normalize()
      // Never push parts below their seated Y plane so bases don't sink through the floor grid.
      dir.y = Math.max(dir.y * 1.08, 0.02)
      dir.normalize()
      const base = m.userData.basePosition || m.position.clone()
      m.position.copy(base).addScaledVector(dir, amount * span * 0.42 * distRatio)
    })
  }
  setExplode(amount: number, refit = false) {
    const clamped = Math.min(1, Math.max(0, Number.isFinite(amount) ? amount : 0))
    this.explodeAmount = clamped
    this.applyExplode(clamped)
    this.dirty = true
    this.wake()
    if (refit) this.refit(true)
  }
  getExplode(): number {
    return this.explodeAmount
  }
  get partCount() {
    return this.meshes.filter(Boolean).length
  }

  /* ---------- Selection ---------- */
  private paint(mesh, on) {
    const m = mesh?.material
    if (!m) return
    if (on) {
      mesh.userData.was = {
        color: m.emissive.getHex(),
        power: m.emissiveIntensity,
      }
      m.emissive.setHex(0x5a7fb0)
      m.emissiveIntensity = 0.55
    } else if (mesh.userData.was) {
      m.emissive.setHex(mesh.userData.was.color)
      m.emissiveIntensity = mesh.userData.was.power
      mesh.userData.was = null
    }
    this.dirty = true
    this.wake()
  }
  clearSelection(notify = true) {
    for (const i of this.selected) this.paint(this.meshes[i], false)
    this.selected.clear()
    if (notify) this.opts.onSelect?.([])
  }
  /** Selects exactly these parts (by index), as a click on them would. */
  select(indices) {
    this.clearSelection(false)
    for (const i of indices) {
      const mesh = this.meshes[i]
      if (!mesh) continue
      this.selected.add(i)
      this.paint(mesh, true)
    }
    if (this.selected.size) this.setSpin(false)
    this.opts.onSelect?.([...this.selected])
    this.wake()
  }
  private pick(event) {
    if (!this.model.children.length || this.selectable === false) return
    const box = this.renderer.domElement.getBoundingClientRect(),
      at = new T.Vector2(
        ((event.clientX - box.left) / box.width) * 2 - 1,
        -((event.clientY - box.top) / box.height) * 2 + 1
      )
    const ray = new T.Raycaster()
    ray.setFromCamera(at, this.camera)
    const hit = ray.intersectObjects(this.model.children, false)[0]?.object,
      index = hit?.userData.index
    if (!(event.shiftKey || event.ctrlKey || event.metaKey)) {
      if (
        Number.isInteger(index) &&
        this.selected.size === 1 &&
        this.selected.has(index)
      ) {
        this.clearSelection()
        return
      }
      this.clearSelection(false)
    }
    if (Number.isInteger(index)) {
      if (this.selected.has(index)) {
        this.selected.delete(index)
        this.paint(hit, false)
      } else {
        this.selected.add(index)
        this.paint(hit, true)
      }
      this.setSpin(false)
    }
    this.opts.onSelect?.([...this.selected])
  }
  selectable = true

  /* ---------- Camera and view ---------- */
  private resize() {
    const w = this.stage.clientWidth,
      h = this.stage.clientHeight
    if (!w || !h) return
    this.renderer.setSize(w, h, false)
    this.composer?.setSize(w, h)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.dirty = true
    this.refit(!this.userMoved)
    this.wake()
  }
  /** Frames the model; `move` false only updates limits and lighting. */
  refit(move = true) {
    if (!this.model.children.length) return
    const growing = this.popping.map((m) => [m, m.scale.clone()])
    for (const [m] of growing) m.scale.copy(m.userData.full)
    const box = new T.Box3().setFromObject(this.model)
    for (const [m, scale] of growing) m.scale.copy(scale)
    this.model.updateMatrixWorld(true)
    const center = box.getCenter(new T.Vector3()),
      size = box.getSize(new T.Vector3())
    this.ground.position.y = box.min.y - 0.001
    this.floor.position.set(center.x, box.min.y - 0.003, center.z)
    this.floor.scale.setScalar(Math.max(size.x, size.z) * 2 + size.y * 0.4)
    const span = Math.max(size.x, size.z) * 2.6 + size.y
    this.grid.position.set(center.x, box.min.y - 0.002, center.z)
    this.grid.scale.set(Math.max(span, 1), Math.max(span, 1), 1)
    this.grid.material.uniforms.uCells.value = Math.max(
      8,
      Math.min(40, Math.round(span / (radiusOf(size) * 0.22)))
    )
    {
      const reach = Math.max(size.length() * 0.8, 0.5),
        cam = this.sun.shadow.camera
      cam.left = cam.bottom = -reach
      cam.right = cam.top = reach
      cam.near = 0.1
      cam.far = reach * 6
      cam.updateProjectionMatrix()
      this.sun.target.position.copy(center)
      this.sun.position.set(
        center.x + reach * 0.8,
        center.y + reach * 2,
        center.z + reach * 1.1
      )
      this.sun.target.updateMatrixWorld()
    }
    const radius = Math.max(size.length() / 2, 0.2),
      fov = T.MathUtils.degToRad(this.camera.fov / 2)
    this.ao?.updateGtaoMaterial({
      radius: Math.min(Math.max(radius * 0.12, 0.03), 1.5),
      distanceExponent: 1.5,
      thickness: Math.max(radius * 0.05, 0.02),
      scale: 1,
    })
    const frame = Math.min(fov, Math.atan(Math.tan(fov) * this.camera.aspect))
    this.wanted.target.copy(center)
    this.wanted.distance = (radius / Math.sin(frame)) * 1.08
    this.controls.minDistance = radius * 0.6
    this.controls.maxDistance = Math.max(40, this.wanted.distance * 4)
    if (move) this.fitting = true
    this.dirty = true
    this.syncGlow()
    this.wake()
  }
  /** Back to the starting three-quarter view, framed. */
  resetView() {
    const offset = new T.Vector3(2.6, 1.4, 3.6).normalize()
    this.camera.position
      .copy(this.controls.target)
      .add(
        offset.multiplyScalar(
          this.camera.position.distanceTo(this.controls.target)
        )
      )
    this.model.rotation.y = 0
    this.glow.rotation.y = 0
    this.refit()
  }
  fit() {
    this.userMoved = false
    this.refit()
  }
  zoom(by: number) {
    const offset = this.camera.position.clone().sub(this.controls.target)
    const next = Math.min(
      this.controls.maxDistance,
      Math.max(this.controls.minDistance, offset.length() * by)
    )
    this.wanted.target.copy(this.controls.target)
    this.wanted.distance = next
    this.fitting = true
    this.setSpin(false)
    this.wake()
  }

  /** Keyboard orbit: turn the camera around the target without a pointer.
   *  `azimuth` and `polar` are radians; polar is clamped to OrbitControls'
   *  own limits so the view never flips over the poles. */
  rotateBy(azimuth: number, polar: number) {
    const spherical = new T.Spherical().setFromVector3(
      this.camera.position.clone().sub(this.controls.target)
    )
    spherical.theta += azimuth
    spherical.phi = Math.min(
      this.controls.maxPolarAngle,
      Math.max(this.controls.minPolarAngle, spherical.phi + polar)
    )
    this.wanted.target.copy(this.controls.target)
    this.wanted.distance = spherical.radius
    this.camera.position
      .copy(this.controls.target)
      .add(new T.Vector3().setFromSpherical(spherical))
    this.fitting = false
    this.setSpin(false)
    this.dirty = true
    this.wake()
  }
  setCameraMode(mode: CameraMode) {
    this.controls.mouseButtons.LEFT =
      mode === "pan" ? T.MOUSE.PAN : T.MOUSE.ROTATE
    this.controls.touches.ONE = mode === "pan" ? T.TOUCH.PAN : T.TOUCH.ROTATE
  }
  setGrid(on: boolean) {
    this.grid.visible = on
    this.dirty = true
    this.wake()
  }
  setWireframe(on: boolean) {
    this.wire = on
    for (const m of this.model.children) m.material.wireframe = on
    this.dirty = true
    this.wake()
  }
  /** Light mode needs a stronger floor shadow and grid to read on white. */
  setTheme(dark: boolean) {
    this.ground.material.opacity = dark ? 0.5 : 0.28
    this.grid.material.uniforms.uOpacity.value = dark ? 0.16 : 0.22
    this.dirty = true
    this.wake()
  }
  /**
   * A faint turning wireframe cube while a first build has no parts yet. It
   * lives outside the model group, so framing, export and thumbnails ignore it.
   */
  setPlaceholder(on: boolean) {
    if (on && !this.stand) {
      const cube = (this.stand = new T.LineSegments(
        new T.EdgesGeometry(new T.BoxGeometry(1, 1, 1)),
        new T.LineBasicMaterial({
          color: 0x9a9a9a,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
        })
      ))
      cube.position.set(0, 0.5, 0)
      cube.scale.setScalar(0.7)
      this.scene.add(cube)
    }
    if (this.stand) this.stand.visible = on
    this.dirty = true
    this.wake()
  }
  /** A short, slow presentation turn; any touch on the model stops it. */
  present(ms = 6000) {
    if (reducedMotion()) return
    this.spinUntil = performance.now() + ms
    this.setSpin(true)
  }
  setSpin(on: boolean) {
    this.spin = on
    this.wake()
  }
  private syncGlow() {
    this.glow.clear()
    for (const m of this.meshes) {
      const p = m?.userData.part
      if (!p?.emissive || this.glow.children.length >= 4) continue
      const light = new T.PointLight(p.emissive, 2.5, 0, 2)
      light.position.set(...p.position)
      this.glow.add(light)
    }
  }

  /* ---------- Loop ---------- */
  private wake = () => {
    if (!this.disposed && !this.frame && this.visible && !document.hidden)
      this.frame = requestAnimationFrame(this.tick)
  }
  private tick = () => {
    this.frame = 0
    if (this.disposed || !this.visible || document.hidden) return
    if (this.spin && this.spinUntil && performance.now() > this.spinUntil) {
      this.spin = false
      this.spinUntil = 0
    }
    const spinning =
      this.spin && !reducedMotion() && this.model.children.length > 0
    const standing = Boolean(this.stand?.visible) && !reducedMotion()
    if (standing) {
      this.stand.rotation.y += 0.012
      this.stand.rotation.x += 0.004
      this.dirty = true
    }
    if (spinning) {
      // Eases out over the last second so the turn settles rather than stops.
      const left = this.spinUntil
        ? Math.min(1, (this.spinUntil - performance.now()) / 1000)
        : 1
      this.model.rotation.y += 0.004 * Math.max(0.1, left)
      this.glow.rotation.y = this.model.rotation.y
      this.dirty = true
    }
    if (this.fitting) {
      const offset = this.camera.position.clone().sub(this.controls.target),
        distance = offset.length(),
        step = reducedMotion() ? 1 : 0.1
      this.controls.target.lerp(this.wanted.target, step)
      if (distance < 0.001) offset.set(2.6, 1, 3.6)
      this.camera.position
        .copy(this.controls.target)
        .add(
          offset.setLength(distance + (this.wanted.distance - distance) * step)
        )
      if (
        Math.abs(this.wanted.distance - distance) < 0.005 &&
        this.controls.target.distanceTo(this.wanted.target) < 0.005
      )
        this.fitting = false
      this.dirty = true
    }
    if (this.popping.length) {
      this.popping = this.popping.filter((m) => {
        m.userData.t = Math.min(1, m.userData.t + 0.09)
        const e = 1 - (1 - m.userData.t) ** 3
        m.scale.copy(m.userData.full).multiplyScalar(0.001 + e * 0.999)
        return m.userData.t < 1
      })
      this.dirty = true
    }
    this.controls.update()
    if (this.dirty) {
      if (this.composer && !this.wire) this.composer.render()
      else this.renderer.render(this.scene, this.camera)
      this.dirty = false
    }
    if (spinning || standing || this.fitting || this.popping.length) this.wake()
  }

  /* ---------- Output ---------- */
  /**
   * A studio portrait of the model for the library: its own camera at a
   * three-quarter view, fitted tightly to the model's corners (not the
   * view the person happened to leave), the model facing front, the soft
   * contact shadow kept, the grid and selection left out, on a gentle
   * backdrop. Rendered into a centred square of the canvas and read back in
   * the same task, so the viewer never shows it.
   */
  thumbnail(): string {
    const source = this.renderer.domElement
    const gl = this.renderer.getContext()
    if (Math.min(source.width, source.height) < 2 || gl.isContextLost()) return ""

    const sel = [...this.selected]
    for (const i of sel) this.paint(this.meshes[i], false)
    const grid = this.grid.visible
    const spin = this.model.rotation.y
    const glowSpin = this.glow.rotation.y
    this.grid.visible = false
    this.model.rotation.y = 0
    this.glow.rotation.y = 0
    this.model.updateMatrixWorld(true)

    const box = new T.Box3().setFromObject(this.model)
    const center = box.getCenter(new T.Vector3())
    const size = box.getSize(new T.Vector3())
    // Flat, wide things (a car, a table top) get a little more height so
    // their shape reads; tall things are seen closer to eye level.
    const flat = size.y / Math.max(size.x, size.z, 1e-3)
    const elevation = T.MathUtils.degToRad(flat < 0.35 ? 26 : flat > 1.4 ? 14 : 20)
    const azimuth = T.MathUtils.degToRad(38)
    const dir = new T.Vector3(
      Math.sin(azimuth) * Math.cos(elevation),
      Math.sin(elevation),
      Math.cos(azimuth) * Math.cos(elevation)
    )
    const cam = new T.PerspectiveCamera(30, 1, 0.01, 500)
    const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(
      (k) =>
        new T.Vector3(
          k & 1 ? box.max.x : box.min.x,
          k & 2 ? box.max.y : box.min.y,
          k & 4 ? box.max.z : box.min.z
        )
    )
    // Fit by the corners' actual projection: two passes settle the distance
    // and re-centre on what's visible, so long or flat models fill the frame.
    // Cards show these cropped to 4:3, so the model fits a centred 4:3 box:
    // most of the width, three quarters of that in height.
    const fillX = 0.8
    const fillY = 0.56
    let distance = Math.max(size.length(), 0.2) * 1.6
    const aim = center.clone()
    for (let pass = 0; pass < 3; pass++) {
      cam.position.copy(aim).addScaledVector(dir, distance)
      cam.lookAt(aim)
      cam.updateMatrixWorld(true)
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
      for (const c of corners) {
        const v = c.clone().project(cam)
        minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x)
        minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y)
      }
      const extentX = (maxX - minX) / 2
      const extentY = (maxY - minY) / 2
      // Shift the aim so the model's projection is centred, then scale.
      const right = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 0)
      const up = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 1)
      const half = Math.tan(T.MathUtils.degToRad(cam.fov / 2)) * distance
      aim.addScaledVector(right, ((minX + maxX) / 2) * half)
      aim.addScaledVector(up, ((minY + maxY) / 2) * half)
      distance *= Math.max(extentX / fillX, extentY / fillY)
    }
    cam.position.copy(aim).addScaledVector(dir, distance)
    cam.lookAt(aim)
    cam.near = Math.max(0.01, distance / 100)
    cam.far = distance * 10
    cam.updateProjectionMatrix()

    // Render into a centred square of the canvas.
    const cssW = source.clientWidth || source.width
    const cssH = source.clientHeight || source.height
    const side = Math.min(cssW, cssH)
    const x = (cssW - side) / 2, y = (cssH - side) / 2
    this.renderer.setScissorTest(true)
    this.renderer.setViewport(x, y, side, side)
    this.renderer.setScissor(x, y, side, side)
    this.renderer.clear()
    // A touch less exposure keeps glossy paint from blowing out small.
    const exposure = this.renderer.toneMappingExposure
    this.renderer.toneMappingExposure = exposure * 0.9
    this.renderer.render(this.scene, cam)
    this.renderer.toneMappingExposure = exposure

    const SIZE = 384
    const out = document.createElement("canvas")
    out.width = out.height = SIZE
    const ctx = out.getContext("2d")!
    // A soft studio backdrop: lit from above, falling off to the edges.
    const bg = ctx.createRadialGradient(SIZE * 0.5, SIZE * 0.38, 0, SIZE * 0.5, SIZE * 0.5, SIZE * 0.78)
    bg.addColorStop(0, "#2e2e30")
    bg.addColorStop(0.55, "#1c1c1e")
    bg.addColorStop(1, "#111112")
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, SIZE, SIZE)
    const ratio = source.width / cssW
    const S = side * ratio
    ctx.imageSmoothingQuality = "high"
    ctx.drawImage(source, (source.width - S) / 2, (source.height - S) / 2, S, S, 0, 0, SIZE, SIZE)

    // Put the viewer back exactly as it was.
    this.renderer.setScissorTest(false)
    this.renderer.setViewport(0, 0, cssW, cssH)
    this.model.rotation.y = spin
    this.glow.rotation.y = glowSpin
    this.grid.visible = grid
    for (const i of sel) this.paint(this.meshes[i], true)
    this.dirty = true
    this.renderer.render(this.scene, this.camera)
    this.wake()

    // Stay within what Orlon stores for a picture.
    for (const q of [0.84, 0.76, 0.66, 0.56]) {
      const url = out.toDataURL("image/jpeg", q)
      if (url.length <= 79_000) return url
    }
    return ""
  }
  /**
   * Local checks of what's drawn, before anyone sees it: a part whose
   * geometry came out broken (non-finite or empty) is hidden; parts that
   * float, dwarf everything else, or are too small to see are described, so
   * the self-review can fix them. Costs no requests.
   */
  inspect(): { issues: string[]; hidden: number } {
    const prevExplode = this.explodeAmount
    if (prevExplode > 0.001) this.applyExplode(0)
    const issues: string[] = []
    let hidden = 0
    const spin = this.model.rotation.y
    this.model.rotation.y = 0
    this.model.updateMatrixWorld(true)
    const boxes = []
    this.meshes.forEach((m, i) => {
      if (!m) return
      const label = `"${m.userData.part?.name || m.userData.part?.type || "part"}" (id ${i})`
      const pos = m.geometry?.attributes?.position
      let broken = !pos || pos.count === 0
      if (!broken) {
        const a = pos.array
        for (let k = 0; k < a.length; k += 9)
          if (!Number.isFinite(a[k]) || !Number.isFinite(a[k + 1]) || !Number.isFinite(a[k + 2])) {
            broken = true
            break
          }
      }
      const b = broken ? null : new T.Box3().setFromObject(m)
      if (broken || !b || b.isEmpty() || !Number.isFinite(b.min.x + b.max.y)) {
        this.erase(i)
        hidden++
        issues.push(`${label} had broken geometry`)
        return
      }
      boxes.push({ i, label, b, size: b.getSize(new T.Vector3()).length() })
    })
    if (boxes.length) {
      const all = new T.Box3()
      for (const x of boxes) all.union(x.b)
      const extent = all.getSize(new T.Vector3())
      const diag = extent.length() || 1
      const tol = diag * 0.015
      for (const a of boxes) {
        if (boxes.length < 2) break
        const grown = a.b.clone().expandByScalar(tol)
        const touches =
          a.b.min.y <= all.min.y + tol ||
          boxes.some((o) => o !== a && grown.intersectsBox(o.b))
        if (!touches) issues.push(`${a.label} floats without touching anything`)
      }
      const sizes = boxes.map((x) => x.size).sort((x, y) => x - y)
      const median = sizes[sizes.length >> 1]
      for (const a of boxes) {
        if (boxes.length >= 4 && a.size > median * 25)
          issues.push(`${a.label} is far larger than everything else`)
        if (a.size < diag * 0.004) issues.push(`${a.label} is too small to see`)
      }
      const longest = Math.max(extent.x, extent.y, extent.z)
      const shortest = Math.max(Math.min(extent.x, extent.y, extent.z), 1e-6)
      if (longest / shortest > 60)
        issues.push("the whole model is extremely thin in one direction")
    }
    this.model.rotation.y = spin
    if (prevExplode > 0.001) this.applyExplode(prevExplode)
    this.model.updateMatrixWorld(true)
    if (hidden) {
      this.dirty = true
      this.wake()
    }
    return { issues: issues.slice(0, 6), hidden }
  }

  /**
   * The model from the front (+Z), the right side (+X) and an angle, side by
   * side on grey (so dark parts show), for the AI to check its own build, as
   * Orlon's original builder does. Read back in the same task; never shown.
   */
  reviewViews(): string {
    const source = this.renderer.domElement
    if (Math.min(source.width, source.height) < 2 || this.renderer.getContext().isContextLost()) return ""
    const sel = [...this.selected]
    for (const i of sel) this.paint(this.meshes[i], false)
    const grid = this.grid.visible
    const spin = this.model.rotation.y
    const glowSpin = this.glow.rotation.y
    this.grid.visible = false
    this.model.rotation.y = 0
    this.glow.rotation.y = 0
    this.model.updateMatrixWorld(true)
    const box = new T.Box3().setFromObject(this.model)
    const mid = box.getCenter(new T.Vector3())
    const reach = Math.max(box.getSize(new T.Vector3()).length() / 2, 0.05)
    const cam = new T.PerspectiveCamera(30, 1, 0.01, 500)
    const distance = (reach / Math.sin(T.MathUtils.degToRad(15))) * 1.1
    cam.near = Math.max(0.01, distance / 100)
    cam.far = distance * 10
    cam.updateProjectionMatrix()
    const cssW = source.clientWidth || source.width
    const cssH = source.clientHeight || source.height
    const side = Math.min(cssW, cssH)
    const x0 = (cssW - side) / 2, y0 = (cssH - side) / 2
    const ratio = source.width / cssW, S = side * ratio
    const out = document.createElement("canvas")
    out.width = 768
    out.height = 256
    const ctx = out.getContext("2d")!
    ctx.fillStyle = "#8a8a8a"
    ctx.fillRect(0, 0, 768, 256)
    this.renderer.setScissorTest(true)
    this.renderer.setViewport(x0, y0, side, side)
    this.renderer.setScissor(x0, y0, side, side)
    ;[
      [0, 0.12, 1],
      [1, 0.12, 0],
      [0.75, 0.45, 0.8],
    ].forEach((d, n) => {
      const dir = new T.Vector3(...d).normalize()
      cam.position.copy(mid).addScaledVector(dir, distance)
      cam.lookAt(mid)
      this.renderer.clear()
      this.renderer.render(this.scene, cam)
      ctx.drawImage(source, (source.width - S) / 2, (source.height - S) / 2, S, S, n * 256, 0, 256, 256)
    })
    this.renderer.setScissorTest(false)
    this.renderer.setViewport(0, 0, cssW, cssH)
    this.model.rotation.y = spin
    this.glow.rotation.y = glowSpin
    this.grid.visible = grid
    for (const i of sel) this.paint(this.meshes[i], true)
    this.dirty = true
    this.renderer.render(this.scene, this.camera)
    this.wake()
    return out.toDataURL("image/jpeg", 0.8)
  }

  getMetrics(): {
    width: number
    height: number
    depth: number
    triangles: number
    partCount: number
    issues: string[]
  } {
    const prevExplode = this.explodeAmount
    if (prevExplode > 0.001) this.applyExplode(0)
    const spin = this.model.rotation.y
    this.model.rotation.y = 0
    this.model.updateMatrixWorld(true)

    const all = new T.Box3()
    let triangles = 0
    let count = 0
    for (const m of this.meshes) {
      if (!m) continue
      count++
      all.expandByObject(m)
      const g = m.geometry
      if (g) {
        triangles += g.index ? Math.round(g.index.count / 3) : Math.round((g.attributes?.position?.count ?? 0) / 3)
      }
    }
    const size = all.isEmpty() ? new T.Vector3() : all.getSize(new T.Vector3())
    const { issues } = this.inspect()
    this.model.rotation.y = spin
    if (prevExplode > 0.001) this.applyExplode(prevExplode)
    this.model.updateMatrixWorld(true)

    return {
      width: size.x,
      height: size.y,
      depth: size.z,
      triangles,
      partCount: count,
      issues,
    }
  }

  async export(kind: ExportKind): Promise<Blob> {
    const prevExplode = this.explodeAmount
    if (prevExplode > 0.001) this.applyExplode(0)
    const scene = this.model.clone(true)
    if (prevExplode > 0.001) this.applyExplode(prevExplode)
    scene.rotation.y = 0
    scene.updateMatrixWorld(true)
    if (kind === "obj")
      return new Blob([new OBJExporter().parse(scene)], { type: "model/obj" })
    if (kind === "stl")
      return new Blob([new STLExporter().parse(scene, { binary: true })], {
        type: "model/stl",
      })
    return new Blob(
      [await new GLTFExporter().parseAsync(scene, { binary: true })],
      { type: "model/gltf-binary" }
    )
  }

  dispose() {
    this.disposed = true
    if (this.frame) cancelAnimationFrame(this.frame)
    for (const off of this.observers) off()
    this.clear()
    for (const t of Object.values(this.patterns))
      for (const m of [t?.map, t?.normal, t?.rough]) m?.dispose()
    for (const t of this.tiles.values())
      for (const m of [t.map, t.normalMap, t.roughnessMap]) m?.dispose()
    this.glowTexture.dispose()
    this.stand?.geometry.dispose()
    this.stand?.material.dispose()
    this.envMap.dispose()
    this.ground.geometry.dispose()
    this.ground.material.dispose()
    this.floor.geometry.dispose()
    this.floor.material.dispose()
    this.grid.geometry.dispose()
    this.grid.material.dispose()
    this.sun.shadow.map?.dispose()
    this.controls.dispose()
    this.ao?.dispose()
    this.composer?.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss?.()
  }
}
