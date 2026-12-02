/**
 * Physically based finishes for 3D Creator parts.
 *
 * Each surface pattern (wood grain, brushed streaks, weave, pores…) is drawn
 * once per finish; from it come a normal map (real surface relief that
 * survives glTF export, unlike a bump map) and a roughness map (gloss that
 * varies along the grain instead of one flat value). Presets then pick the
 * right model for each finish: refractive glass, clearcoated paint over
 * metal, brushed (anisotropic) bare metal, sealed wood, sheen on fabric and
 * leather. Everything is data-driven; nothing here runs generated code.
 */
import * as T from "three"

export type Finish =
  | "wood"
  | "metal"
  | "fabric"
  | "stone"
  | "leather"
  | "rubber"
  | "ceramic"
  | "stoneware"
  | "plastic"
  | "glass"
  | "marble"
  | "concrete"
  | "clay"
  | "plain"

/** How strongly each finish's relief shows (normal map scale). */
const RELIEF: Partial<Record<Finish, number>> = {
  fabric: 0.55,
  stone: 0.7,
  leather: 0.5,
  concrete: 0.5,
  wood: 0.28,
  clay: 0.45,
  rubber: 0.35,
  metal: 0.06,
  marble: 0.05,
  stoneware: 0.14,
}

/** How much gloss varies across each finish (0 none, 1 a lot). */
const GLOSS_VARIATION: Partial<Record<Finish, number>> = {
  wood: 0.4,
  metal: 0.35,
  stone: 0.3,
  concrete: 0.25,
  leather: 0.3,
  fabric: 0.15,
  clay: 0.25,
  rubber: 0.15,
  marble: 0.25,
  stoneware: 0.2,
}

const heightAt = (data: Uint8ClampedArray, i: number) =>
  (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255

function canvasOf(source: HTMLCanvasElement) {
  const c = document.createElement("canvas")
  c.width = source.width
  c.height = source.height
  return c
}

/** A tangent-space normal map from a pattern's brightness (tiles seamlessly). */
export function normalMapFrom(source: HTMLCanvasElement, strength = 2.5) {
  const w = source.width,
    h = source.height
  const src = source.getContext("2d")!.getImageData(0, 0, w, h).data
  const out = canvasOf(source)
  const ctx = out.getContext("2d")!
  const img = ctx.createImageData(w, h)
  const H = (x: number, y: number) =>
    heightAt(src, ((((y + h) % h) * w + ((x + w) % w)) * 4))
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength
      const dy = (H(x, y + 1) - H(x, y - 1)) * strength
      const len = Math.hypot(dx, dy, 1)
      const i = (y * w + x) * 4
      img.data[i] = ((-dx / len) * 0.5 + 0.5) * 255
      img.data[i + 1] = ((dy / len) * 0.5 + 0.5) * 255
      img.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255
      img.data[i + 3] = 255
    }
  ctx.putImageData(img, 0, 0)
  const t = new T.CanvasTexture(out)
  t.colorSpace = T.NoColorSpace
  return t
}

/**
 * A roughness multiplier from a pattern: darker marks (grain, streaks,
 * pores) read slightly glossier or duller than the surface around them.
 */
export function roughnessMapFrom(source: HTMLCanvasElement, variation: number) {
  const w = source.width,
    h = source.height
  const src = source.getContext("2d")!.getImageData(0, 0, w, h).data
  const out = canvasOf(source)
  const ctx = out.getContext("2d")!
  const img = ctx.createImageData(w, h)
  for (let i = 0; i < src.length; i += 4) {
    // Patterns sit on a light base (about 0.94); marks are darker.
    const mark = Math.max(0, Math.min(1, 1 - heightAt(src, i) / 0.94))
    const v = Math.round((1 - variation * mark) * 255)
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v
    img.data[i + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  const t = new T.CanvasTexture(out)
  t.colorSpace = T.NoColorSpace
  return t
}

export type SurfaceMaps = {
  map: T.Texture
  normalMap: T.Texture | null
  roughnessMap: T.Texture | null
}

/** The three maps for a finish, drawn from its colour pattern. */
export function surfaceMapsFrom(finish: Finish, pattern: T.CanvasTexture) {
  const canvas = pattern.image as HTMLCanvasElement
  const relief = RELIEF[finish]
  const variation = GLOSS_VARIATION[finish]
  return {
    normal: relief ? normalMapFrom(canvas) : null,
    rough: variation ? roughnessMapFrom(canvas, variation) : null,
  }
}

const PAINTED = /body|paint|panel|hood|bonnet|door|fender|wing|shell|chassis|frame|case|casing|housing|cab|cabin|tank|fuselage|bumper/i

/** Coloured metal on a vehicle body or a casing is paint over metal. */
export function isPaintedMetal(name: string, tone: T.Color) {
  const hsl = { h: 0, s: 0, l: 0 }
  tone.getHSL(hsl)
  const colourful = hsl.s > 0.22 && hsl.l > 0.06 && hsl.l < 0.92
  return colourful && (PAINTED.test(name) || hsl.s > 0.45)
}

type Look = T.MeshPhysicalMaterialParameters & T.MeshStandardMaterialParameters

/**
 * The material for one part. `look` carries what every finish shares
 * (colour, maps, side, wireframe, flat shading); the preset adds what makes
 * the finish read as itself.
 */
export function finishMaterial(opts: {
  finish: Finish
  name: string
  tone: T.Color
  look: Look
  metalness: number
  roughness: number
  opacity: number
  /** Smallest and largest extent of the part, for glass thickness. */
  thin: number
  thick: number
  /** Real refraction is costly on phones; they get the classic look. */
  lowPower: boolean
  thinShell: boolean
}): T.Material {
  const { finish, look, tone } = opts
  const relief = RELIEF[finish] ?? 0
  const withRelief: Look = look.normalMap
    ? { ...look, normalScale: new T.Vector2(relief, relief) }
    : look

  if (finish === "glass") {
    if (opts.lowPower)
      return new T.MeshStandardMaterial({
        ...look,
        normalMap: null,
        roughnessMap: null,
        transparent: true,
        opacity: opts.opacity,
        depthWrite: false,
        side: T.DoubleSide,
        envMapIntensity: 1.8,
      })
    // Clear glass refracts and takes a faint tint through its thickness.
    const tint = new T.Color(0xffffff).lerp(tone, 0.35)
    return new T.MeshPhysicalMaterial({
      ...look,
      map: null,
      normalMap: null,
      roughnessMap: null,
      color: tint,
      metalness: 0,
      roughness: Math.min(opts.roughness, 0.12),
      transmission: 1,
      ior: 1.5,
      thickness: opts.thinShell
        ? Math.max(0.004, opts.thin * 0.05)
        : Math.max(0.01, Math.min(opts.thin * 0.6, 0.6)),
      attenuationColor: tone,
      attenuationDistance: Math.max(opts.thick * 2.5, 0.05),
      specularIntensity: 1,
      envMapIntensity: 1.25,
      transparent: false,
      side: opts.thinShell ? T.DoubleSide : T.FrontSide,
    })
  }

  if (finish === "metal") {
    if (isPaintedMetal(opts.name, tone))
      // Automotive-style paint: a metallic base under a glossy clear layer.
      return new T.MeshPhysicalMaterial({
        ...look,
        normalMap: null,
        roughnessMap: null,
        map: null,
        metalness: 0.45,
        roughness: Math.max(0.28, Math.min(opts.roughness, 0.45)),
        clearcoat: 1,
        clearcoatRoughness: 0.06,
        envMapIntensity: 1.1,
      })
    // Bare metal: brushed (anisotropic) unless it's polished.
    const brushed = opts.roughness >= 0.18
    return new T.MeshPhysicalMaterial({
      ...withRelief,
      metalness: opts.metalness,
      roughness: opts.roughness,
      anisotropy: brushed ? 0.55 : 0,
      envMapIntensity: 1.15,
    })
  }

  switch (finish) {
    case "wood":
      // Sealed wood: a thin satin coat over the grain.
      return new T.MeshPhysicalMaterial({
        ...withRelief,
        metalness: 0,
        roughness: opts.roughness,
        clearcoat: 0.12,
        clearcoatRoughness: 0.45,
      })
    case "fabric":
      return new T.MeshPhysicalMaterial({
        ...withRelief,
        metalness: 0,
        roughness: opts.roughness,
        sheen: 0.7,
        sheenRoughness: 0.75,
        sheenColor: tone,
      })
    case "leather":
      return new T.MeshPhysicalMaterial({
        ...withRelief,
        metalness: 0,
        roughness: opts.roughness,
        sheen: 0.3,
        sheenRoughness: 0.6,
        sheenColor: tone,
        clearcoat: 0.12,
        clearcoatRoughness: 0.5,
      })
    case "ceramic":
    case "stoneware":
    case "plastic":
    case "marble":
      return new T.MeshPhysicalMaterial({
        ...withRelief,
        metalness: 0,
        roughness: opts.roughness,
        clearcoat:
          finish === "plastic" ? 0.25 : finish === "marble" ? 0.35 : 0.6,
        clearcoatRoughness: 0.25,
        specularIntensity: finish === "plastic" ? 0.8 : 1,
      })
    default:
      // Stone, concrete, clay, rubber and plain surfaces: matte, with relief.
      return new T.MeshStandardMaterial({
        ...withRelief,
        metalness: opts.metalness,
        roughness: opts.roughness,
      })
  }
}
