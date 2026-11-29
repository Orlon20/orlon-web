"use client"

import type {
  ButtonHTMLAttributes,
  ComponentType,
  CSSProperties,
  ReactNode,
} from "react"
import SpotlightCardImpl from "./spotlight-card-impl.jsx"

export type SpotlightCardProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "children"
> & {
  as?: "div" | "button" | "section"
  children?: ReactNode
  className?: string
  style?: CSSProperties
  spotlightColor?: string
  intensity?: number
  spotlightSize?: number
  softness?: number
  shape?: "circle" | "beam"
  borderGlow?: number
  proximity?: number
  smoothing?: number
  ambient?: boolean
  flare?: boolean
  grain?: number
  theme?: "dark" | "light"
}

const SpotlightCard =
  SpotlightCardImpl as unknown as ComponentType<SpotlightCardProps>

export default SpotlightCard
