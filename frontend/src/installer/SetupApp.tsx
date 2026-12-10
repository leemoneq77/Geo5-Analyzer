import { AnimatePresence, motion, MotionConfig } from "motion/react"
import { ArrowRight, Check, FolderOpen, LoaderCircle, Minus, RotateCcw, X } from "lucide-react"
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { Switch } from "@/components/ui/switch"
import { AppLogo } from "@/components/common/AppLogo"
import { EASE_OUT } from "@/components/common/motion"
import { cn } from "@/lib/utils"
import { platform } from "@/platform"
import { dragWindow, minimizeWindow, showWindow } from "@/platform/window"
import { setupBridge, type SetupInfo, type SetupMode, type SetupProgress, type SetupStep } from "./bridge"
import { Showcase } from "./Showcase"

type Stage = "welcome" | "working" | "done" | "error"

/** Kroki z udziałem w pasku postępu. */
const PLANS: Record<SetupMode, Array<{ step: SetupStep; label: string; weight: number }>> = {
  setup: [
    { step: "prepare", label: "Przygotowanie", weight: 0.15 },
    { step: "copy", label: "Kopiowanie programu", weight: 0.6 },
    { step: "shortcuts", label: "Tworzenie skrótów", weight: 0.1 },
    { step: "register", label: "Rejestracja w systemie", weight: 0.15 },
  ],
  uninstall: [
    { step: "prepare", label: "Zamykanie programu", weight: 0.25 },
    { step: "files", label: "Usuwanie plików", weight: 0.5 },
    { step: "register", label: "Porządkowanie", weight: 0.25 },
  ],
}

function overall(mode: SetupMode, progress: SetupProgress | null) {
  if (!progress) return 0
  let total = 0
  for (const item of PLANS[mode]) {
    if (item.step === progress.step) return total + item.weight * progress.progress
    total += item.weight
  }
  return total
}

/** Pasek goni postęp z ograniczoną prędkością — instalacja nie miga, a kroki da się przeczytać. */
function useSmoothProgress(target: number, active: boolean) {
  const [value, setValue] = useState(0)
  const current = useRef(0)
  const goal = useRef(target)
  goal.current = target
  useEffect(() => {
    if (!active) { current.current = 0; setValue(0); return }
    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      const next = Math.min(goal.current, current.current + (now - last) / 2600)
      last = now
      if (next !== current.current) { current.current = next; setValue(next) }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [active])
  return value
}

/** Długa ścieżka skrócona w środku: widać dysk i nazwę folderu. */
function shortPath(path: string) {
  const sep = path.includes("\\") ? "\\" : "/"
  const parts = path.split(sep)
  return path.length > 42 && parts.length > 3 ? `${parts[0]}${sep}…${sep}${parts.slice(-2).join(sep)}` : path
}

const megabytes = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`

function OptionRow({ title, text, checked, onChange }: { title: string; text: string; checked: boolean; onChange: (value: boolean) => void }) {
  const id = useId()
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <Label htmlFor={id} className="block min-w-0 cursor-pointer">
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-xs font-normal text-muted-foreground">{text}</span>
      </Label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  )
}

/** Rysowany okrąg i ptaszek po zakończeniu. */
function DoneMark({ danger = false }: { danger?: boolean }) {
  const tone = danger ? "#a1a1aa" : "#0ca30c"
  return (
    <svg viewBox="0 0 76 76" className="size-[72px]" aria-hidden="true">
      <motion.circle cx="38" cy="38" r="35" fill="none" stroke={tone} strokeWidth="3" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.7, ease: EASE_OUT }} style={{ rotate: -90, originX: "50%", originY: "50%" }} />
      <motion.path d="M24 39.5l9.5 9.5L53 29" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.45, delay: 0.55, ease: EASE_OUT }} />
    </svg>
  )
}

function StepList({ mode, value }: { mode: SetupMode; value: number }) {
  let start = 0
  return (
    <ul className="mt-8 space-y-3">
      {PLANS[mode].map(item => {
        const from = start
        start += item.weight
        const state = value >= start - 0.001 ? "done" : value >= from ? "active" : "pending"
        return (
          <li key={item.step} className="flex items-center gap-3 text-sm">
            <span className="grid size-5 place-items-center">
              {state === "done" ? <motion.span initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="grid size-5 place-items-center rounded-full bg-emerald-600/15 text-emerald-600 dark:text-emerald-400"><Check className="size-3" strokeWidth={3} /></motion.span>
                : state === "active" ? <LoaderCircle className="size-4 animate-spin text-foreground" />
                : <span className="size-1.5 rounded-full bg-muted-foreground/40" />}
            </span>
            <span className={cn("transition-colors duration-300", state === "active" ? "font-medium" : state === "done" ? "text-muted-foreground" : "text-muted-foreground/60")}>{item.label}</span>
          </li>
        )
      })}
    </ul>
  )
}

const panel = { initial: { opacity: 0, y: 16 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -10 }, transition: { duration: 0.45, ease: EASE_OUT } }

/** Elementy panelu pojawiają się kolejno. */
function Stagger({ children, delay = 0.1 }: { children: ReactNode[]; delay?: number }) {
  return <>{children.map((child, i) => child && (
    <motion.div key={i} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EASE_OUT, delay: delay + i * 0.06 }}>{child}</motion.div>
  ))}</>
}

const CONTROL = "grid h-8 w-11 place-items-center rounded-md text-white/70 transition-colors hover:bg-white/10 hover:text-white disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-4"

/** Pasek okna: przeciąganie, a na Windows — własne przyciski nad grafiką. */
function WindowBar({ closable }: { closable: boolean }) {
  return (
    <div onMouseDown={dragWindow} className="absolute inset-x-0 top-0 z-40 flex h-12 items-center justify-end pr-2.5">
      {platform !== "macos" && (
        <div className="flex gap-0.5" data-no-drag>
          <button type="button" aria-label="Minimalizuj" onClick={minimizeWindow} className={CONTROL}><Minus strokeWidth={1.6} /></button>
          <button type="button" aria-label="Zamknij" disabled={!closable} onClick={() => void setupBridge().quit()} className={cn(CONTROL, "hover:bg-[#c42b1c]")}><X strokeWidth={1.6} /></button>
        </div>
      )}
    </div>
  )
}

/** Instalator i deinstalator Windows (ten sam plik co aplikacja) — w kolorach i stylu programu. */
export function SetupApp({ mode }: { mode: SetupMode }) {
  const [info, setInfo] = useState<SetupInfo | null>(null)
  const [stage, setStage] = useState<Stage>("welcome")
  const [dir, setDir] = useState("")
  const [desktop, setDesktop] = useState(true)
  const [startMenu, setStartMenu] = useState(true)
  const [associate, setAssociate] = useState(true)
  const [removeData, setRemoveData] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [raw, setRaw] = useState<SetupProgress | null>(null)
  const finished = useRef(false)
  const value = useSmoothProgress(overall(mode, raw), stage === "working")

  useEffect(() => {
    void setupBridge().info().then(next => { setInfo(next); setDir(next.dir) })
    return setupBridge().onProgress(setRaw)
  }, [])
  useLayoutEffect(() => { if (info) showWindow() }, [info])

  // Ekran końcowy dopiero, gdy pasek dojedzie do końca i operacja się zakończy.
  useEffect(() => { if (stage === "working" && finished.current && value >= 1) setStage("done") }, [stage, value])

  const start = async () => {
    finished.current = false
    setRaw(null)
    setError(null)
    setStage("working")
    try {
      if (mode === "setup") await setupBridge().install({ dir, desktopShortcut: desktop, startMenuShortcut: startMenu, fileAssociation: associate })
      else await setupBridge().uninstall(removeData)
      finished.current = true
      setRaw({ step: "register", progress: 1 })
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Coś poszło nie tak.")
      setStage("error")
    }
  }

  const pickDir = async () => {
    const next = await setupBridge().pickDir(dir).catch(() => null)
    if (next) setDir(next)
  }

  const update = mode === "setup" && !!info?.installed
  const sameVersion = update && info?.installed?.version === info?.version
  const percent = Math.round(value * 100)

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative grid h-svh grid-cols-[440px_1fr] overflow-hidden bg-background select-none">
        <section className="relative flex flex-col justify-center px-12 pt-8 pb-4">
          <AnimatePresence mode="wait">
            {stage === "welcome" && info && mode === "setup" && (
              <motion.div key="welcome" {...panel}>
                <Stagger>{[
                  <AppLogo key="logo" draw className="size-12" />,
                  <h1 key="h" className="mt-5 text-[26px] leading-tight font-semibold tracking-tight">{update ? (sameVersion ? "Ponowna instalacja" : "Aktualizacja programu") : "Instalacja GEO5 Analyzer"}</h1>,
                  <p key="p" className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {update && info.installed?.version && !sameVersion
                      ? <>Zainstalowana wersja {info.installed.version} zostanie zastąpiona wersją <span className="font-semibold text-foreground">{info.version}</span>. Projekty i ustawienia zostają.</>
                      : "Ocena i optymalizacja ściany kątowej na podstawie raportów PDF z GEO5."}
                  </p>,
                  !update && (
                    <div key="dir" className="mt-6 space-y-1.5">
                      <p className="text-xs font-medium text-muted-foreground">Folder instalacji</p>
                      <button type="button" onClick={() => void pickDir()} title={dir}
                        className="group flex w-full items-center gap-3 rounded-lg border border-input px-3.5 py-2.5 text-left shadow-xs transition-colors hover:bg-accent/60 dark:bg-input/30">
                        <FolderOpen className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" />
                        <span className="min-w-0 flex-1 truncate text-[13px]">{shortPath(dir)}</span>
                        <span className="text-xs font-semibold">Zmień</span>
                      </button>
                    </div>
                  ),
                  <div key="opts" className={cn("divide-y", update ? "mt-6" : "mt-3")}>
                    <OptionRow title="Skrót na pulpicie" text="Szybkie uruchamianie programu" checked={desktop} onChange={setDesktop} />
                    <OptionRow title="Skrót w menu Start" text="Program na liście aplikacji" checked={startMenu} onChange={setStartMenu} />
                    <OptionRow title="Otwieraj pliki .g5a" text="Dwuklik na projekcie otwiera GEO5 Analyzer" checked={associate} onChange={setAssociate} />
                  </div>,
                  <Button key="go" size="lg" className="mt-5 h-11 w-full text-[15px]" onClick={() => void start()}>{update && !sameVersion ? "Aktualizuj" : "Zainstaluj"}<ArrowRight /></Button>,
                  <p key="foot" className="mt-3 text-center text-xs text-muted-foreground">
                    Wersja {info.version} · {megabytes(info.sizeBytes)} · bez uprawnień administratora{info.preview ? " · podgląd" : ""}
                  </p>,
                ]}</Stagger>
              </motion.div>
            )}

            {stage === "welcome" && info && mode === "uninstall" && (
              <motion.div key="confirm" {...panel}>
                <Stagger>{[
                  <AppLogo key="logo" className="size-14" />,
                  <h1 key="h" className="mt-6 text-[28px] leading-tight font-semibold tracking-tight">Odinstalować GEO5 Analyzer?</h1>,
                  <p key="p" className="mt-2 text-sm leading-relaxed text-muted-foreground">Program zostanie usunięty z komputera razem ze skrótami. Twoje projekty (pliki .g5a) zostają tam, gdzie je zapisano.</p>,
                  <div key="opt" className="mt-6 border-y"><OptionRow title="Usuń też ustawienia" text="Lista ostatnich projektów i ustawienia programu" checked={removeData} onChange={setRemoveData} /></div>,
                  <Button key="go" size="lg" variant="destructive" className="mt-7 h-12 w-full text-[15px]" onClick={() => void start()}>Odinstaluj</Button>,
                  <Button key="no" variant="ghost" className="mt-2 w-full" onClick={() => void setupBridge().quit()}>Anuluj</Button>,
                ]}</Stagger>
              </motion.div>
            )}

            {stage === "working" && (
              <motion.div key="working" {...panel}>
                <p className="text-xs font-semibold tracking-[0.16em] text-muted-foreground uppercase">{mode === "setup" ? "Instalowanie" : "Odinstalowywanie"}</p>
                <p className="mt-3 text-[64px] leading-none font-semibold tracking-tight tabular-nums">{percent}<span className="ml-1 text-3xl text-muted-foreground">%</span></p>
                <Progress value={Math.max(2, percent)} className="mt-7 h-1.5 [&>[data-slot=progress-indicator]]:transition-none" />
                <StepList mode={mode} value={value} />
              </motion.div>
            )}

            {stage === "done" && (
              <motion.div key="done" className="text-center" {...panel}>
                <div className="flex justify-center"><DoneMark danger={mode === "uninstall"} /></div>
                <Stagger delay={0.6}>{[
                  <h1 key="h" className="mt-7 text-[28px] font-semibold tracking-tight">{mode === "setup" ? "Gotowe!" : "Odinstalowano"}</h1>,
                  <p key="p" className="mx-auto mt-2 max-w-[320px] text-sm leading-relaxed text-muted-foreground">
                    {mode === "setup" ? "GEO5 Analyzer jest zainstalowany. Utwórz projekt i wczytaj pierwszy raport z GEO5." : "Program został usunięty z komputera. Pliki projektów .g5a zostały na dysku."}
                  </p>,
                  mode === "setup"
                    ? <Button key="go" size="lg" className="mt-8 h-12 w-full text-[15px]" onClick={() => void setupBridge().launch(dir)}>Uruchom GEO5 Analyzer<ArrowRight /></Button>
                    : <Button key="go" size="lg" className="mt-8 h-12 w-full text-[15px]" onClick={() => void setupBridge().quit()}>Zamknij</Button>,
                  mode === "setup" && <Button key="close" variant="ghost" className="mt-2 w-full" onClick={() => void setupBridge().quit()}>Zamknij instalator</Button>,
                ]}</Stagger>
              </motion.div>
            )}

            {stage === "error" && (
              <motion.div key="error" {...panel}>
                <p className="text-xs font-semibold tracking-[0.16em] text-destructive uppercase">Błąd</p>
                <h1 className="mt-3 text-[26px] leading-tight font-semibold tracking-tight">{mode === "setup" ? "Instalacja nie powiodła się" : "Nie udało się odinstalować"}</h1>
                <p role="alert" className="mt-3 text-sm leading-relaxed text-muted-foreground">{error}</p>
                <Button size="lg" className="mt-8 h-12 w-full" onClick={() => void start()}><RotateCcw />Spróbuj ponownie</Button>
                <Button variant="ghost" className="mt-2 w-full" onClick={() => setStage("welcome")}>Wróć</Button>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
        <Showcase fast={stage === "working"} />
        <WindowBar closable={stage !== "working"} />
      </div>
    </MotionConfig>
  )
}
