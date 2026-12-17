import react from "@vitejs/plugin-react"
import path from "node:path"
import { defineConfig } from "vite"

export default defineConfig({
  plugins: [react()],
  base: "./",
  build: {
    outDir: "dist/renderer",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        hud: path.resolve(__dirname, "hud.html"),
        overlay: path.resolve(__dirname, "overlay.html"),
      },
    },
  },
})
