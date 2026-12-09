import assert from "node:assert/strict"
import test from "node:test"
import {
  DEVICE_PREFS_COOKIE,
  devicePrefsSeedScript,
  isCookieMirroredPref,
  parseDevicePrefsCookie,
} from "../lib/user-preference-store/device-cookie.ts"
import {
  DEFAULT_ORU_CUSTOMIZATION,
  getOruComposerDimensions,
  getOruGreetingSizeClasses,
  resolveEffectiveOruMotion,
  resolveOruTintColor,
  sanitizeOruAccessory,
  sanitizeOruMotion,
  sanitizeOruPlacement,
  sanitizeOruSize,
  sanitizeOruTint,
  shouldShowOruOnSurface,
} from "../lib/orlon/oru-preferences-config.ts"

test("Oru preference sanitizers keep valid values and fall back on invalid input", () => {
  assert.equal(sanitizeOruPlacement("both"), "both")
  assert.equal(sanitizeOruPlacement("composer"), "composer")
  assert.equal(sanitizeOruPlacement("greeting"), "greeting")
  assert.equal(sanitizeOruPlacement("bogus"), DEFAULT_ORU_CUSTOMIZATION.placement)
  assert.equal(sanitizeOruPlacement(null), DEFAULT_ORU_CUSTOMIZATION.placement)

  assert.equal(sanitizeOruMotion("calm"), "calm")
  assert.equal(sanitizeOruMotion("minimal"), "minimal")
  assert.equal(sanitizeOruMotion("hyper"), DEFAULT_ORU_CUSTOMIZATION.motion)

  assert.equal(sanitizeOruSize("compact"), "compact")
  assert.equal(sanitizeOruSize("large"), "large")
  assert.equal(sanitizeOruSize("giant"), DEFAULT_ORU_CUSTOMIZATION.size)

  assert.equal(sanitizeOruAccessory("crown"), "crown")
  assert.equal(sanitizeOruAccessory("headphones"), "headphones")
  assert.equal(sanitizeOruAccessory("cape"), DEFAULT_ORU_CUSTOMIZATION.accessory)

  assert.equal(sanitizeOruTint("sky"), "sky")
  assert.equal(sanitizeOruTint("rose"), "rose")
  assert.equal(sanitizeOruTint("neon"), DEFAULT_ORU_CUSTOMIZATION.tint)
})

test("shouldShowOruOnSurface honors enabled flag and placement", () => {
  assert.equal(shouldShowOruOnSurface(false, "both", "greeting"), false)
  assert.equal(shouldShowOruOnSurface(false, "both", "composer"), false)

  assert.equal(shouldShowOruOnSurface(true, "both", "greeting"), true)
  assert.equal(shouldShowOruOnSurface(true, "both", "composer"), true)

  assert.equal(shouldShowOruOnSurface(true, "greeting", "greeting"), true)
  assert.equal(shouldShowOruOnSurface(true, "greeting", "composer"), false)

  assert.equal(shouldShowOruOnSurface(true, "composer", "greeting"), false)
  assert.equal(shouldShowOruOnSurface(true, "composer", "composer"), true)
})

test("size, tint, and reduced-motion resolution return expected tokens", () => {
  assert.deepEqual(getOruComposerDimensions("compact"), { width: 42, height: 25 })
  assert.deepEqual(getOruComposerDimensions("default"), { width: 50, height: 30 })
  assert.deepEqual(getOruComposerDimensions("large"), { width: 60, height: 36 })

  assert.match(getOruGreetingSizeClasses("compact"), /w-\[36px\]/)
  assert.match(getOruGreetingSizeClasses("default"), /w-\[46px\]/)
  assert.match(getOruGreetingSizeClasses("large"), /w-\[56px\]/)

  assert.equal(resolveOruTintColor("auto"), undefined)
  assert.equal(resolveOruTintColor("sky"), "#0ea5e9")
  assert.equal(resolveOruTintColor("emerald"), "#10b981")

  assert.equal(resolveEffectiveOruMotion("playful", "off"), "playful")
  assert.equal(resolveEffectiveOruMotion("calm", false), "calm")
  assert.equal(resolveEffectiveOruMotion("playful", "on"), "reduced")
  assert.equal(resolveEffectiveOruMotion("playful", true), "reduced")
})

test("device-cookie mirrors allowed settings safely and ignores free text or oversize keys", () => {
  const encoded = encodeURIComponent(
    JSON.stringify({
      "oru-accessory": "crown",
      "oru-tint": "rose",
      "oru-companion": "off",
      "instructions-about": "should never leak into cookie",
      "oru-size": "x".repeat(40),
    })
  )
  assert.deepEqual(parseDevicePrefsCookie(encoded), {
    "oru-accessory": "crown",
    "oru-tint": "rose",
    "oru-companion": "off",
  })
  assert.deepEqual(parseDevicePrefsCookie("not-valid-json%"), {})
  assert.equal(isCookieMirroredPref("oru-accessory"), true)
  assert.equal(isCookieMirroredPref("instructions-about"), false)
  const script = devicePrefsSeedScript()
  assert.match(script, new RegExp(DEVICE_PREFS_COOKIE))
  assert.match(script, /oruPending/)
})
