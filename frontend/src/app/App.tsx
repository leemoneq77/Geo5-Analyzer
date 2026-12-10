import { Upload } from "lucide-react"
import { AnimatePresence, MotionConfig, motion } from "motion/react"
import { useEffect, useLayoutEffect, useRef, useState, type JSX } from "react"
import { AppHeader } from "@/app/layout/AppHeader"
import { AppSidebar } from "@/app/layout/AppSidebar"
import { TitleBar } from "@/app/layout/TitleBar"
import { HomeScreen } from "@/features/home/HomeScreen"
import { openProjectRef } from "@/features/home/actions"
import { backend } from "@/platform"
import { onCloseRequested, onOpenFile, showWindow, takePendingFile } from "@/platform/window"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { AssessmentPage } from "@/features/assessment/AssessmentPage"
import { Compare } from "@/features/iterations/ComparePage"
import { IterationsPage } from "@/features/iterations/IterationsPage"
import { MethodologyPage } from "@/features/methodology/MethodologyPage"
import { OptimizationPage } from "@/features/optimization/OptimizationPage"
import { ReportDataPage } from "@/features/report-data/ReportDataPage"
import { SourcePreview } from "@/features/report-data/components/SourcePreview"
import { ReportsPage } from "@/features/reports/ReportsPage"
import { Sensitivity } from "@/features/sensitivity/SensitivityPage"
import { Settings } from "@/features/settings/SettingsPage"
import { EASE_OUT } from "@/components/common/motion"
import { importFiles } from "@/state/importer"
import { closeProject, flushSave, getState, navigate, openProject, sessionProject, useStore, useTheme, useView, type ViewId } from "@/state/store"

const views: Record<ViewId, () => JSX.Element> = {
  start: ReportsPage, data: ReportDataPage, assessment: AssessmentPage, optimization: OptimizationPage, iterations: IterationsPage,
  compare: Compare, methodology: MethodologyPage, sensitivity: Sensitivity, settings: Settings,
}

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
      if (e.dataTransfer?.files.length) void importFiles(e.dataTransfer.files).then(ok => { if (ok.length) navigate("assessment") })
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
        <p className="text-lg font-semibold">Upuść raporty GEO5</p>
        <p className="text-sm text-muted-foreground">Możesz upuścić kilka plików PDF naraz</p>
      </div>
    </div>
  )
}

/** Obszar roboczy otwartego projektu: pasek boczny, nagłówek i bieżący ekran. */
function Workspace() {
  const id = useView()
  const View = views[id]
  useEffect(() => { window.scrollTo({ top: 0 }) }, [id])
  return (
    <SidebarProvider className="min-h-[calc(100svh-var(--titlebar-height))]">
      <AppSidebar />
      <SidebarInset>
        <AppHeader />
        <main className="flex-1 px-5 py-8 sm:px-8 md:py-12 lg:px-12">
          {/* Przejście między ekranami: nowy ekran wsuwa się delikatnie od dołu. */}
          <motion.div key={id} className="mx-auto w-full max-w-[1240px]"
            initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.42, ease: EASE_OUT }}>
            <View />
          </motion.div>
        </main>
      </SidebarInset>
      <SourcePreview />
      <DropOverlay />
    </SidebarProvider>
  )
}

/**
 * Start: plik .g5a otwarty dwuklikiem (aplikacja) albo projekt sprzed odświeżenia okna.
 * Do tego czasu nic nie jest pokazywane — okno aplikacji pojawia się po pierwszym renderze.
 */
function useBoot() {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let alive = true
    void (async () => {
      const file = await takePendingFile()
      const ref = file ?? sessionProject()
      if (ref) {
        try { openProject(await backend().open(ref)) }
        catch (error) { if (file) await openProjectRef(file); else void error }
      }
      if (alive) setReady(true)
    })()
    return () => { alive = false }
  }, [])
  return ready
}

export function App() {
  const theme = useTheme()
  const ready = useBoot()
  const projectKey = useStore(s => s.projectRef)

  useLayoutEffect(() => { if (ready) showWindow() }, [ready])
  useEffect(() => {
    // Dwuklik na pliku .g5a, gdy aplikacja już działa; zapis przed zamknięciem okna.
    const offs = [onOpenFile(path => void openProjectRef(path)), onCloseRequested(flushSave)]
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "w" && getState().project) { e.preventDefault(); void closeProject() }
    }
    const beforeUnload = () => { void flushSave() }
    window.addEventListener("keydown", onKey)
    window.addEventListener("beforeunload", beforeUnload)
    return () => { offs.forEach(off => off()); window.removeEventListener("keydown", onKey); window.removeEventListener("beforeunload", beforeUnload) }
  }, [])

  return (
    <MotionConfig reducedMotion="user">
    <TooltipProvider delayDuration={200}>
      <TitleBar />
      <div className="pt-(--titlebar-height)">
        {ready && (
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={projectKey ?? "home"}
              initial={{ opacity: 0, scale: 0.985, filter: "blur(4px)" }} animate={{ opacity: 1, scale: 1, filter: "blur(0px)", transitionEnd: { filter: "none" } }} exit={{ opacity: 0, scale: 1.01, filter: "blur(4px)" }}
              // Po animacji bez transformacji i filtra — inaczej elementy `position: fixed` (pasek boczny) liczyłyby się od tego kontenera.
              transition={{ duration: 0.32, ease: EASE_OUT }} style={{ transformOrigin: "50% 30%" }}>
              {projectKey ? <Workspace /> : <HomeScreen />}
            </motion.div>
          </AnimatePresence>
        )}
      </div>
      <Toaster theme={theme} position="bottom-right" richColors closeButton />
    </TooltipProvider>
    </MotionConfig>
  )
}
