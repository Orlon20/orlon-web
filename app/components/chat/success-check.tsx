"use client"

import { Check } from "@phosphor-icons/react"
import { motion } from "motion/react"

/**
 * The check that replaces Copy once the copy has actually succeeded: it pops
 * in with a small turn, then settles. Never shown before success.
 */
export function SuccessCheck() {
  return (
    <motion.span
      initial={{ scale: 0.4, opacity: 0, rotate: -25 }}
      animate={{ scale: 1, opacity: 1, rotate: 0 }}
      transition={{ type: "spring", stiffness: 520, damping: 22 }}
      className="grid place-items-center"
    >
      <Check className="size-4" weight="bold" />
    </motion.span>
  )
}
