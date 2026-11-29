"use client"

import { isLightTheme } from "@/lib/theme"
import { useTheme } from "next-themes"
import { Toaster as Sonner, ToasterProps } from "sonner"

const Toaster = ({ ...props }: ToasterProps) => {
  const { resolvedTheme, theme = "system" } = useTheme()
  const sonnerTheme = isLightTheme(resolvedTheme ?? theme) ? "light" : "dark"

  return (
    <Sonner
      theme={sonnerTheme as ToasterProps["theme"]}
      className="toaster group"
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          // A toast is a message, not a dialog: it must never sit between the
          // person and the app. Without this the box swallows clicks on
          // whatever it happens to cover, which on a narrow window is the
          // sidebar's New chat row. Only the action button takes clicks back.
          pointerEvents: "none",
        } as React.CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }
