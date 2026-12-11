import { AnimatePresence, motion } from "motion/react"
import { ArrowRight, ArrowUpDown, BookOpenText, FileStack, FolderOpen, Gauge, History, Moon, Plus, Search, Sun, TrendingUp, Wrench } from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Kbd } from "@/components/ui/kbd"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { AppLogo } from "@/components/common/AppLogo"
import Topography from "@/components/Topography"
import { EASE_OUT } from "@/components/common/motion"
import { centerOf, switchTheme } from "@/app/themeTransition"
import { APP_VERSION, backend, isDesktop, MOD_KEY, type RecentProject } from "@/platform"
import { dismissLegacy, legacyRuns, moveLegacy } from "@/platform/browser"
import { openProject, toast, useTheme } from "@/state/store"
import { createProject, openProjectRef, pickProject } from "./actions"
import { ProjectCard } from "./ProjectCard"
import { ProjectDialog } from "./ProjectDialog"
import { variantsLabel } from "./format"

type Sort = "opened" | "updated" | "name"
const SORT_LABEL: Record<Sort, string> = { opened: "Ostatnio otwierane", updated: "Ostatnio zmieniane", name: "Nazwa A–Z" }

const STEPS = [
  { icon: FileStack, title: "Wczytaj raport", text: "PDF z GEO5, moduł „Ściana kątowa”" },
  { icon: Gauge, title: "Oceń pięć warunków", text: "Wykorzystanie na tle pasma 75–95%" },
  { icon: Wrench, title: "Zaplanuj zmiany", text: "Co i w jakiej kolejności zmienić w GEO5" },
  { icon: TrendingUp, title: "Śledź iteracje", text: "Kolejne raporty jako ścieżka zmian" },
]

const fade = { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.5, ease: EASE_OUT } }

function useRecent() {
  const [items, setItems] = useState<RecentProject[] | null>(null)
  const refresh = useCallback(() => backend().recent().then(setItems).catch(() => setItems([])), [])
  useEffect(() => { void refresh() }, [refresh])
  return { items, setItems, refresh }
}

/** Pusta lista: rysowany znak programu i dwa pierwsze kroki. */
function EmptyState({ onCreate, onOpen }: { onCreate: () => void; onOpen: () => void }) {
  return (
    <motion.div {...fade} className="mx-auto flex max-w-md flex-col items-center py-20 text-center">
      <div className="relative">
        <motion.div className="absolute -inset-10 rounded-full bg-sky-500/10 blur-2xl" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1.2, ease: EASE_OUT }} />
        <AppLogo draw className="relative size-20" />
      </div>
      <h2 className="mt-8 text-2xl font-semibold tracking-tight">Zacznij pierwszy projekt</h2>
      <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">
        Projekt to jedna ściana kątowa: raporty GEO5 z kolejnych przeliczeń, ocena pięciu warunków i plan zmian.
        {isDesktop ? " Zapisuje się w jednym pliku .g5a, który możesz przenieść albo wysłać." : ""}
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button size="lg" onClick={onCreate}><Plus />Nowy projekt</Button>
        <Button size="lg" variant="outline" onClick={onOpen}><FolderOpen />{isDesktop ? "Otwórz plik…" : "Importuj plik .g5a"}</Button>
      </div>
    </motion.div>
  )
}

/** Przeglądarka: dane z poprzedniej wersji programu można przenieść do projektu jednym kliknięciem. */
function LegacyBanner({ onMoved }: { onMoved: () => void }) {
  const [count] = useState(() => isDesktop ? 0 : legacyRuns().length)
  const [visible, setVisible] = useState(count > 0)
  const [busy, setBusy] = useState(false)
  return (
    <AnimatePresence>
      {visible && (
        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.35, ease: EASE_OUT }} className="overflow-hidden">
          <div className="mb-8 flex flex-wrap items-center gap-4 rounded-xl border border-sky-500/25 bg-sky-500/[0.06] px-5 py-4">
            <History className="size-5 shrink-0 text-sky-600 dark:text-sky-400" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">Raporty z poprzedniej wersji</p>
              <p className="text-sm text-muted-foreground">W tej przeglądarce jest {variantsLabel(count)} zapisanych przed wprowadzeniem projektów. Przenieś je do projektu „Moje raporty”.</p>
            </div>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={() => { dismissLegacy(); setVisible(false) }}>Pomiń</Button>
              <Button size="sm" disabled={busy} onClick={async () => {
                setBusy(true)
                try { const file = await moveLegacy("Moje raporty"); setVisible(false); onMoved(); openProject(file) }
                catch (e) { toast("Nie udało się przenieść raportów", { text: e instanceof Error ? e.message : String(e), tone: "error" }) }
                finally { setBusy(false) }
              }}>Przenieś<ArrowRight /></Button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function Section({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return (
    <motion.section layout="position" className="space-y-4" transition={{ duration: 0.3, ease: EASE_OUT }}>
      <h2 className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">{title}<span className="rounded-md bg-muted px-1.5 text-xs tabular-nums">{count}</span></h2>
      <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">{children}</ul>
    </motion.section>
  )
}

/** Ekran główny: nowe projekty, otwieranie plików i lista ostatnich projektów. */
export function HomeScreen() {
  const theme = useTheme()
  const { items, setItems, refresh } = useRecent()
  const [query, setQuery] = useState("")
  const [sort, setSort] = useState<Sort>("opened")
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<RecentProject | null>(null)
  const [removing, setRemoving] = useState<RecentProject | null>(null)
  const search = useRef<HTMLInputElement>(null)

  // Skróty: ⌘N nowy projekt, ⌘O otwórz, ⌘F lub „/” — szukaj.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey
      const typing = (e.target as HTMLElement).closest("input, textarea, [role=dialog]")
      if (mod && e.key.toLowerCase() === "n") { e.preventDefault(); setCreating(true) }
      else if (mod && e.key.toLowerCase() === "o") { e.preventDefault(); void pickProject() }
      else if ((mod && e.key.toLowerCase() === "f") || (e.key === "/" && !typing)) { e.preventDefault(); search.current?.focus() }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const visible = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    const list = (items ?? []).filter(p => {
      const text = `${p.meta.name} ${p.meta.description} ${p.meta.authors.join(" ")}`.toLowerCase()
      return words.every(w => text.includes(w))
    })
    const compare: Record<Sort, (a: RecentProject, b: RecentProject) => number> = {
      opened: (a, b) => b.openedAt - a.openedAt,
      updated: (a, b) => b.meta.updatedAt.localeCompare(a.meta.updatedAt),
      name: (a, b) => a.meta.name.localeCompare(b.meta.name, "pl", { numeric: true }),
    }
    return list.sort(compare[sort])
  }, [items, query, sort])

  const pinned = query ? [] : visible.filter(p => p.pinned)
  const rest = query ? visible : visible.filter(p => !p.pinned)

  const actionsFor = (p: RecentProject) => ({
    open: () => void openProjectRef(p.ref),
    edit: () => setEditing(p),
    pin: () => {
      setItems(list => list?.map(x => x.ref === p.ref ? { ...x, pinned: !p.pinned } : x) ?? null)
      void backend().pin(p.ref, !p.pinned).catch(() => refresh())
    },
    forget: () => {
      if (!isDesktop) { setRemoving(p); return }
      setItems(list => list?.filter(x => x.ref !== p.ref) ?? null)
      void backend().forget(p.ref).then(() => toast("Usunięto z listy", { text: "Plik projektu został na dysku." }))
    },
    reveal: backend().reveal ? () => void backend().reveal!(p.ref).catch(e => toast("Nie znaleziono pliku", { text: String(e instanceof Error ? e.message : e), tone: "error" })) : undefined,
    exportFile: backend().exportFile ? () => void backend().exportFile!(p.ref) : undefined,
    locate: isDesktop ? () => void pickProject().then(file => { if (file) void backend().forget(p.ref) }) : undefined,
  })

  const total = items?.length ?? 0

  return (
    <div className="relative isolate flex min-h-[calc(100svh-var(--titlebar-height))]">
      {/* Tło: animowane warstwice terenu (React Bits „Topography”), wygaszone u góry pod nagłówkiem. */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-(--titlebar-height) bottom-0 -z-10">
        <Topography color={theme === "dark" ? "#38bdf8" : "#0284c7"} lightMode={theme === "light"} opacity={theme === "dark" ? 0.28 : 0.22}
          lineCount={24} speed={0.14} glow={theme === "dark" ? 0.25 : 0.1} brightness={0.8} clickEffect="pulse" />
        {/* Gradient zamiast maski CSS — maska na płótnie WebGL bywa pomijana przy składaniu warstw. */}
        <div className="absolute inset-x-0 top-0 h-[48%] bg-gradient-to-b from-background via-background/80 to-transparent" />
      </div>

      {/* Lewa kolumna: znak, główne działania i krótki opis pracy. */}
      <aside className="sticky top-(--titlebar-height) hidden h-[calc(100svh-var(--titlebar-height))] w-[300px] shrink-0 flex-col border-r bg-sidebar/80 px-6 py-8 backdrop-blur-xl lg:flex xl:w-[340px] xl:px-8">
        <motion.div {...fade} className="flex items-center gap-3">
          <AppLogo className="size-10" draw />
          <div className="min-w-0">
            <p className="font-semibold tracking-tight">GEO5 Analyzer</p>
            <p className="text-xs text-muted-foreground">Ściana kątowa · wersja {APP_VERSION}</p>
          </div>
        </motion.div>

        <motion.div {...fade} transition={{ ...fade.transition, delay: 0.08 }} className="mt-10 space-y-2.5">
          <Button size="lg" className="w-full justify-start gap-3" onClick={() => setCreating(true)}>
            <Plus />Nowy projekt<Kbd className="ml-auto bg-primary-foreground/15 text-primary-foreground">{MOD_KEY} N</Kbd>
          </Button>
          <Button size="lg" variant="outline" className="w-full justify-start gap-3" onClick={() => void pickProject()}>
            <FolderOpen />{isDesktop ? "Otwórz projekt…" : "Importuj plik .g5a"}<Kbd className="ml-auto">{MOD_KEY} O</Kbd>
          </Button>
        </motion.div>

        <motion.div {...fade} transition={{ ...fade.transition, delay: 0.16 }} className="mt-12">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Jak pracować</p>
          <ol className="relative mt-5 space-y-5 before:absolute before:top-2 before:bottom-2 before:left-[15px] before:w-px before:bg-border">
            {STEPS.map((step, i) => (
              <motion.li key={step.title} className="relative flex gap-3.5" initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.45, ease: EASE_OUT, delay: 0.25 + i * 0.07 }}>
                <span className="relative grid size-8 shrink-0 place-items-center rounded-full border bg-background text-muted-foreground"><step.icon className="size-4" /></span>
                <span className="pt-0.5">
                  <span className="block text-sm font-medium">{step.title}</span>
                  <span className="block text-xs leading-relaxed text-muted-foreground">{step.text}</span>
                </span>
              </motion.li>
            ))}
          </ol>
        </motion.div>

        <div className="mt-auto flex items-center justify-between pt-8">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><BookOpenText className="size-3.5" />Projekt GTwB</p>
          <Button variant="ghost" size="icon" className="size-8" aria-label="Przełącz motyw" onClick={e => switchTheme(theme === "dark" ? "light" : "dark", centerOf(e.currentTarget))}>
            {theme === "dark" ? <Sun /> : <Moon />}
          </Button>
        </div>
      </aside>

      {/* Prawa część: lista projektów. */}
      <main className="min-w-0 flex-1 px-6 py-10 sm:px-10 lg:px-14 lg:py-12">
        <div className="mx-auto max-w-[1280px]">
          <motion.header {...fade} className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <h1 className="text-3xl font-semibold tracking-tight">Projekty</h1>
              <p className="mt-1.5 text-[15px] text-muted-foreground">
                {items === null ? "Wczytywanie…" : total ? `Ostatnio używane projekty (${total}). Kliknij kartę, aby otworzyć.` : "Nie masz jeszcze żadnego projektu."}
              </p>
            </div>
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <div className="relative flex-1 sm:w-72 sm:flex-none">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input ref={search} value={query} onChange={e => setQuery(e.target.value)} placeholder="Szukaj projektu…" className="h-9 pr-12 pl-9" aria-label="Szukaj projektu" />
                <Kbd className="absolute top-1/2 right-2 -translate-y-1/2">/</Kbd>
              </div>
              <Select value={sort} onValueChange={v => setSort(v as Sort)}>
                <SelectTrigger size="sm" className="h-9 w-[200px]" aria-label="Sortowanie"><ArrowUpDown className="size-3.5 text-muted-foreground" /><SelectValue /></SelectTrigger>
                <SelectContent align="end">{(Object.keys(SORT_LABEL) as Sort[]).map(s => <SelectItem key={s} value={s}>{SORT_LABEL[s]}</SelectItem>)}</SelectContent>
              </Select>
              <Button className="lg:hidden" onClick={() => setCreating(true)}><Plus />Nowy</Button>
            </div>
          </motion.header>

          <div className="mt-10">
            <LegacyBanner onMoved={() => void refresh()} />

            {items === null ? (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">
                {Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-[214px] rounded-xl" />)}
              </div>
            ) : !total ? (
              <EmptyState onCreate={() => setCreating(true)} onOpen={() => void pickProject()} />
            ) : !visible.length ? (
              <motion.div {...fade} className="py-24 text-center">
                <Search className="mx-auto size-8 text-muted-foreground/60" />
                <p className="mt-4 font-medium">Brak projektów pasujących do „{query}”</p>
                <p className="mt-1 text-sm text-muted-foreground">Szukamy w nazwie, opisie i autorach.</p>
                <Button variant="link" onClick={() => setQuery("")}>Wyczyść wyszukiwanie</Button>
              </motion.div>
            ) : (
              <div className="space-y-10">
                <AnimatePresence mode="popLayout" initial={false}>
                  {pinned.length > 0 && (
                    <Section key="pinned" title="Przypięte" count={pinned.length}>
                      <AnimatePresence mode="popLayout">{pinned.map((p, i) => <ProjectCard key={p.ref} project={p} index={i} actions={actionsFor(p)} />)}</AnimatePresence>
                    </Section>
                  )}
                  {rest.length > 0 && (
                    <Section key="recent" title={query ? "Wyniki wyszukiwania" : pinned.length ? "Pozostałe" : "Ostatnie"} count={rest.length}>
                      <AnimatePresence mode="popLayout">{rest.map((p, i) => <ProjectCard key={p.ref} project={p} index={i} actions={actionsFor(p)} />)}</AnimatePresence>
                    </Section>
                  )}
                </AnimatePresence>
              </div>
            )}
          </div>
        </div>
      </main>

      <ProjectDialog open={creating} onOpenChange={setCreating} onSubmit={createProject} />
      <ProjectDialog open={!!editing} onOpenChange={open => { if (!open) setEditing(null) }} initial={editing?.meta}
        onSubmit={async values => {
          if (!editing) return
          await backend().setMeta(editing.ref, { ...editing.meta, name: values.name, description: values.description, authors: values.authors, updatedAt: new Date().toISOString() })
          await refresh()
          toast("Zapisano zmiany projektu", { tone: "success" })
        }} />

      <AlertDialog open={!!removing} onOpenChange={open => { if (!open) setRemoving(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Usunąć projekt „{removing?.meta.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              Projekt zostanie usunięty z tej przeglądarki razem z {variantsLabel(removing?.meta.summary.runs ?? 0)} i raportami PDF. Tej operacji nie można cofnąć — jeśli chcesz zachować kopię, najpierw pobierz plik .g5a.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anuluj</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-white hover:bg-destructive/90" onClick={() => {
              const target = removing
              if (!target) return
              setItems(list => list?.filter(x => x.ref !== target.ref) ?? null)
              void backend().forget(target.ref).then(() => toast("Usunięto projekt", { tone: "success" }))
            }}>Usuń projekt</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
