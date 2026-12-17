import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { OruHud } from "./components/OruHud"
import "./styles.css"

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <OruHud />
  </StrictMode>
)
