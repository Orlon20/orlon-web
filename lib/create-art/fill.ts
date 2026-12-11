type Pixels = { width: number; height: number; data: Uint8ClampedArray }

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "")
  const n = Number.parseInt(
    clean.length === 3 ? [...clean].map((c) => c + c).join("") : clean,
    16
  )
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Soft line edges are about this many pixels wide. */
const EDGE = 2

/**
 * Fills the area around a point, up to the lines that enclose it. The colour
 * is also slipped under the soft edge of those lines, so no pale rim of paper
 * is left between a line and its fill. Returns false when nothing changed.
 */
export function floodFill(
  img: Pixels,
  startX: number,
  startY: number,
  hex: string,
  opacity = 1,
  tolerance = 32
): boolean {
  const { width, height, data } = img
  const x0 = Math.floor(startX)
  const y0 = Math.floor(startY)
  if (x0 < 0 || y0 < 0 || x0 >= width || y0 >= height) return false

  const at = (y0 * width + x0) * 4
  const from = data.slice(at, at + 4)
  const [r, g, b] = hexToRgb(hex)
  const a = Math.round(Math.min(1, Math.max(0, opacity)) * 255)
  if ([r, g, b, a].every((v, i) => Math.abs(v - from[i]) <= 4)) return false

  const matches = (p: number) => {
    const i = p * 4
    // Two see-through pixels are the same paper, whatever colour they hold.
    if (from[3] <= tolerance && data[i + 3] <= tolerance) return true
    for (let c = 0; c < 4; c++)
      if (Math.abs(data[i + c] - from[c]) > tolerance) return false
    return true
  }

  const filled = new Uint8Array(width * height)
  const stack = [y0 * width + x0]
  const area: number[] = []
  while (stack.length) {
    const seed = stack.pop()!
    if (filled[seed] || !matches(seed)) continue
    const row = seed - (seed % width)
    let left = seed
    let right = seed
    while (left > row && !filled[left - 1] && matches(left - 1)) left--
    while (right < row + width - 1 && !filled[right + 1] && matches(right + 1))
      right++
    for (let p = left; p <= right; p++) {
      filled[p] = 1
      area.push(p)
      if (p >= width && !filled[p - width] && matches(p - width))
        stack.push(p - width)
      if (p < width * (height - 1) && !filled[p + width] && matches(p + width))
        stack.push(p + width)
    }
  }

  for (const p of area) data.set([r, g, b, a], p * 4)

  let border = area
  for (let step = 0; step < EDGE; step++) {
    const next: number[] = []
    for (const p of border) {
      const x = p % width
      for (const q of [
        x > 0 ? p - 1 : -1,
        x < width - 1 ? p + 1 : -1,
        p - width,
        p + width,
      ]) {
        if (q < 0 || q >= filled.length || filled[q]) continue
        const i = q * 4
        const over = data[i + 3] / 255
        if (over >= 0.99) continue
        filled[q] = 1
        next.push(q)
        const under = (a / 255) * (1 - over)
        const total = over + under
        if (!total) continue
        data[i] = (data[i] * over + r * under) / total
        data[i + 1] = (data[i + 1] * over + g * under) / total
        data[i + 2] = (data[i + 2] * over + b * under) / total
        data[i + 3] = total * 255
      }
    }
    border = next
  }
  return true
}

type Point = { x: number; y: number }

/** With Shift held: squares, circles, and lines at 45° steps. */
export function constrainShape(
  from: Point,
  to: Point,
  kind: "line" | "rect" | "circle"
): Point {
  const dx = to.x - from.x
  const dy = to.y - from.y
  if (kind === "line") {
    const step = Math.PI / 4
    const angle = Math.round(Math.atan2(dy, dx) / step) * step
    const length = Math.hypot(dx, dy)
    return {
      x: from.x + Math.cos(angle) * length,
      y: from.y + Math.sin(angle) * length,
    }
  }
  const side = Math.max(Math.abs(dx), Math.abs(dy))
  return {
    x: from.x + Math.sign(dx || 1) * side,
    y: from.y + Math.sign(dy || 1) * side,
  }
}
