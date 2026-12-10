import { lazy, StrictMode, Suspense } from "react"
import { createRoot } from "react-dom/client"
import "./index.css"
import { App } from "@/app/App"
import { setupMode } from "@/platform"

// Ten sam program jest instalatorem (GEO5-Analyzer-Setup.exe, `--setup`, `--uninstall`) — wtedy inne okno.
const SetupApp = lazy(() => import("@/installer/SetupApp").then(m => ({ default: m.SetupApp })))
const mode = setupMode()

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {mode ? <Suspense><SetupApp mode={mode} /></Suspense> : <App />}
  </StrictMode>,
)
