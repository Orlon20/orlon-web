import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { SkydiveOverlay } from "./components/SkydiveOverlay"
import "./styles.css"

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SkydiveOverlay />
  </StrictMode>
)
