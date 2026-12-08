import { Upload } from "lucide-react"
import { useEffect, useRef, useState, type JSX } from "react"
import { AppSidebar } from "@/components/layout/AppSidebar"
import { SiteHeader } from "@/components/layout/SiteHeader"
import { SourcePreview } from "@/components/SourcePreview"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { importFiles } from "@/lib/importer"
import { navigate, useTheme, useView, type ViewId } from "@/lib/store"
import { Compare } from "@/views/Compare"
import { Optimize } from "@/views/Optimize"
import { Reports } from "@/views/Reports"
import { Results } from "@/views/Results"
import { Sensitivity } from "@/views/Sensitivity"
import { importGuzFiles, Variants } from "@/views/Variants"
import { getState } from "@/lib/store"
import { Settings } from "@/views/Settings"

const views: Record<ViewId, () => JSX.Element> = { reports: Reports, results: Results, optimize: Optimize, variants: Variants, compare: Compare, sensitivity: Sensitivity, settings: Settings }

/** Upuszczenie PDF w dowolnym miejscu okna wczytuje raporty. */
function DropOverlay() {
  const [over, setOver] = useState(false)
  const depth = useRef(0)
  useEffect(() => {
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files")
    const enter = (e: DragEvent) => { if (!hasFiles(e)) return; depth.current++; setOver(true) }
    const leave = () => { depth.current = Math.max(0, depth.current - 1); if (!depth.current) setOver(false) }
    const overFn = (e: DragEvent) => { if (hasFiles(e)) e.preventDefault() }
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth.current = 0
      setOver(false)
      const files = Array.from(e.dataTransfer?.files ?? [])
      const guz = files.filter(f => /\.guz$/i.test(f.name))
      const rest = files.filter(f => !/\.guz$/i.test(f.name))
      if (guz.length) void importGuzFiles(guz, getState().runs).then(() => navigate("variants"))
      if (rest.length) void importFiles(rest).then(ok => { if (ok.length && !guz.length) navigate("results") })
    }
    window.addEventListener("dragenter", enter)
    window.addEventListener("dragleave", leave)
    window.addEventListener("dragover", overFn)
    // W fazie przechwytywania chowamy nakładkę także wtedy, gdy plik obsłuży lokalna strefa upuszczania.
    const reset = () => { depth.current = 0; setOver(false) }
    window.addEventListener("drop", reset, true)
    window.addEventListener("drop", drop)
    return () => { window.removeEventListener("dragenter", enter); window.removeEventListener("dragleave", leave); window.removeEventListener("dragover", overFn); window.removeEventListener("drop", reset, true); window.removeEventListener("drop", drop) }
  }, [])
  if (!over) return null
  return (
    <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-background/80">
      <div className="flex flex-col items-center gap-2 rounded-xl border-2 border-dashed bg-background px-20 py-14">
        <Upload className="size-8 text-muted-foreground" />
        <p className="text-lg font-semibold">Upuść raporty PDF lub pliki .guz z GEO5</p>
        <p className="text-sm text-muted-foreground">Możesz upuścić kilka plików PDF naraz</p>
      </div>
    </div>
  )
}

export function App() {
  const id = useView()
  const theme = useTheme()
  const View = views[id]
  useEffect(() => { window.scrollTo({ top: 0 }) }, [id])
  return (
    <TooltipProvider delayDuration={200}>
      <SidebarProvider>
        <AppSidebar />
        <SidebarInset>
          <SiteHeader />
          <div className="flex-1 p-6">
            <div className="mx-auto w-full max-w-[1400px]"><View key={id} /></div>
          </div>
        </SidebarInset>
        <SourcePreview />
        <Toaster theme={theme} position="bottom-right" richColors closeButton />
        <DropOverlay />
      </SidebarProvider>
    </TooltipProvider>
  )
}
