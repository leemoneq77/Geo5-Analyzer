import { AnimatePresence, motion } from "motion/react"
import { Check, ChevronRight, CircleAlert, Copy, LoaderCircle, Minus, Square, X } from "lucide-react"
import type { ReactNode } from "react"
import { AppLogo } from "@/components/common/AppLogo"
import { cn } from "@/lib/utils"
import { isDesktop, platform } from "@/platform"
import { closeWindow, dragWindow, minimizeWindow, toggleMaximize, useWindowState } from "@/platform/window"
import { useStore, type SaveState } from "@/state/store"

const SAVE: Record<SaveState, { label: string; icon: ReactNode; tone: string }> = {
  saved: { label: "Zapisano", icon: <Check className="size-3.5" />, tone: "text-muted-foreground" },
  pending: { label: "Zmiany…", icon: <span className="size-1.5 rounded-full bg-amber-500" />, tone: "text-muted-foreground" },
  saving: { label: "Zapisywanie…", icon: <LoaderCircle className="size-3.5 animate-spin" />, tone: "text-muted-foreground" },
  error: { label: "Nie zapisano", icon: <CircleAlert className="size-3.5" />, tone: "text-destructive" },
}

/** Stan zapisu projektu — mała etykieta zmieniająca się płynnie. */
function SaveStatus() {
  const saving = useStore(s => s.saving)
  const item = SAVE[saving]
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.span key={saving} initial={{ opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -3 }} transition={{ duration: 0.18 }}
        className={cn("flex items-center gap-1.5 text-xs", item.tone)}>
        {item.icon}{item.label}
      </motion.span>
    </AnimatePresence>
  )
}

const CONTROL = "grid h-full w-[46px] place-items-center transition-colors duration-150 [&_svg]:size-4"

/** Przyciski okna w stylu Windows (na macOS zostają systemowe „światła”). */
function WindowControls() {
  const { maximized, focused } = useWindowState()
  return (
    <div className={cn("flex h-full items-stretch", focused ? "text-foreground/80" : "text-muted-foreground/60")} data-no-drag>
      <button type="button" aria-label="Minimalizuj" title="Minimalizuj" onClick={minimizeWindow} className={cn(CONTROL, "hover:bg-foreground/[0.07]")}><Minus strokeWidth={1.5} /></button>
      <button type="button" aria-label={maximized ? "Przywróć" : "Maksymalizuj"} title={maximized ? "Przywróć" : "Maksymalizuj"} onClick={toggleMaximize} className={cn(CONTROL, "hover:bg-foreground/[0.07]")}>
        {maximized ? <Copy className="!size-3.5 -scale-x-100" strokeWidth={1.5} /> : <Square className="!size-3.5" strokeWidth={1.5} />}
      </button>
      <button type="button" aria-label="Zamknij" title="Zamknij" onClick={closeWindow} className={cn(CONTROL, "hover:bg-[#c42b1c] hover:text-white")}><X strokeWidth={1.5} /></button>
    </div>
  )
}

/**
 * Pasek tytułu okna aplikacji: przeciąganie okna, nazwa projektu i stan zapisu.
 * W przeglądarce nie jest renderowany (`--titlebar-height: 0`).
 */
export function TitleBar() {
  const project = useStore(s => s.project)
  if (!isDesktop) return null
  const mac = platform === "macos"
  return (
    <header onMouseDown={dragWindow}
      className="fixed inset-x-0 top-0 z-50 flex h-(--titlebar-height) items-center border-b border-border/70 bg-sidebar/85 backdrop-blur-xl">
      <div className={cn("flex min-w-0 flex-1 items-center gap-2.5 text-[13px]", mac ? "pl-[86px]" : "pl-3.5")}>
        {!mac && <AppLogo className="size-[18px]" />}
        <span className={cn("font-semibold tracking-tight", project && "text-muted-foreground")}>GEO5 Analyzer</span>
        <AnimatePresence initial={false}>
          {project && (
            <motion.span key="project" className="flex min-w-0 items-center gap-2.5" initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -6 }} transition={{ duration: 0.25 }}>
              <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/60" />
              <span className="truncate font-semibold">{project.name}</span>
              <span className="ml-2 hidden sm:block"><SaveStatus /></span>
            </motion.span>
          )}
        </AnimatePresence>
      </div>
      {!mac && <WindowControls />}
    </header>
  )
}
