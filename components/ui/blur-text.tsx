"use client"

import type { ComponentType } from "react"
import BlurTextImpl from "./blur-text-impl.jsx"

export type BlurTextProps = {
  text?: string
  delay?: number
  className?: string
  animateBy?: "words" | "letters"
  direction?: "top" | "bottom" | "left" | "right"
  threshold?: number
  rootMargin?: string
  animationFrom?: Record<string, unknown>
  animationTo?: Record<string, unknown>[]
  easing?: unknown
  onAnimationComplete?: () => void
  stepDuration?: number
  blur?: number
  distance?: number
  effect?: "blur" | "zoom" | "tilt" | "focus" | "drift"
  staggerFrom?: "start" | "center" | "end" | "random"
  trigger?: "view" | "load" | "hover" | "click"
  loop?: boolean
  loopDelay?: number
  color?: string
  fromColor?: string
  focusOnHover?: boolean
  as?: "p" | "h1" | "h2" | "span" | "div"
}

const BlurText = BlurTextImpl as unknown as ComponentType<BlurTextProps>

export default BlurText
