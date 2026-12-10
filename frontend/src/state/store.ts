import { useSyncExternalStore } from "react"
import { toast as sonner } from "sonner"
import { CONDITION_KEYS, type Run } from "../domain/types"
import { markRepeatedCaseResults } from "../domain/comparison/caseComparison"
import { backend, type ProjectFile, type ProjectMeta } from "../platform"
import { summarize } from "../platform/project"

export type ViewId = "start" | "data" | "assessment" | "optimization" | "iterations" | "compare" | "methodology" | "sensitivity" | "settings"

/** Adres widoku w pasku przeglądarki (#/ocena) — działa też w pliku HTML otwartym lokalnie. */
export const VIEW_SLUG: Record<ViewId, string> = {
  start: "raporty", data: "dane", assessment: "ocena", optimization: "optymalizacja", iterations: "iteracje",
  compare: "porownanie", methodology: "metodyka", sensitivity: "wrazliwosc", settings: "ustawienia",
}
/** `#/ocena/krok-po-kroku` → widok „assessment” i podzakładka „krok-po-kroku”. */
function parseHash(): { view: ViewId | null; sub: string | null } {
  const [slug, sub] = location.hash.replace(/^#\/?/, "").split("/")
  const view = (Object.keys(VIEW_SLUG) as ViewId[]).find(id => VIEW_SLUG[id] === slug) ?? null
  return { view, sub: view && sub ? sub : null }
}
const hashOf = (view: ViewId, sub?: string | null) => "#/" + VIEW_SLUG[view] + (sub ? "/" + sub : "")
export type Theme = "dark" | "light"

interface State {
  /** Otwarty projekt; `null` → ekran główny z listą projektów. */
  project: ProjectMeta | null
  /** Ścieżka pliku `.g5a` (aplikacja) albo identyfikator projektu (przeglądarka). */
  projectRef: string | null
  saving: SaveState
  runs: Run[]
  activeId: string | null
  view: ViewId
  /** Podzakładka bieżącego widoku (część adresu po ukośniku). */
  sub: string | null
  theme: Theme
  compareA: string | null
  compareB: string | null
  nominalId: string | null
  preview: { runId: string; page: number; text?: string } | null
}

export type SaveState = "saved" | "pending" | "saving" | "error"

const UI_KEY = "geo5a.ui.v3."
/** Projekt otwarty w tej karcie / oknie — po odświeżeniu otwiera się ponownie. */
const SESSION_KEY = "geo5a.session.project"

const byDate = (runs: Run[]) => [...runs].sort((a, b) => b.importedAt.localeCompare(a.importedAt))

function initialTheme(): Theme {
  try {
    const saved = localStorage.getItem("geo5a.theme")
    if (saved === "light" || saved === "dark") return saved
  } catch { /* Bez pamięci — motyw systemu. */ }
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
}

let state: State = {
  project: null, projectRef: null, saving: "saved", runs: [], activeId: null, view: "start", sub: null,
  theme: initialTheme(), compareA: null, compareB: null, nominalId: null, preview: null,
}
const listeners = new Set<() => void>()

function set(patch: Partial<State>) {
  state = { ...state, ...patch }
  const { project, activeId, compareA, compareB, nominalId } = state
  if (project) {
    try { sessionStorage.setItem(UI_KEY + project.id, JSON.stringify({ activeId, compareA, compareB, nominalId })) }
    catch { /* Tylko wybór w tej karcie jest ulotny. */ }
  }
  listeners.forEach(l => l())
}

/** Po zmianie listy wariantów: wybory wskazujące na usunięte warianty wracają do domyślnych. */
function setRuns(runs: Run[], patch: Partial<State> = {}) {
  const next = { ...state, ...patch }
  const has = (id: string | null) => runs.some(r => r.id === id) ? id : null
  set({ ...patch, runs, activeId: has(next.activeId) ?? runs[0]?.id ?? null,
    nominalId: has(next.nominalId) ?? runs.find(r => r.scenario === "nominal")?.id ?? null,
    compareA: has(next.compareA), compareB: has(next.compareB),
    preview: next.preview && has(next.preview.runId) ? next.preview : null })
  scheduleSave()
}

/* ───────────────────────────── Zapis projektu ───────────────────────────── */

let timer: ReturnType<typeof setTimeout> | null = null
let writing: Promise<void> = Promise.resolve()
let dirty = false

function scheduleSave() {
  if (!state.project) return
  dirty = true
  if (state.saving !== "saving") set({ saving: "pending" })
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => { timer = null; void persist() }, 350)
}

/** Zapisuje bieżący stan; kolejne zapisy czekają na poprzedni (bez wyścigu). */
function persist(): Promise<void> {
  writing = writing.then(async () => {
    const { project, projectRef, runs } = state
    if (!dirty || !project || !projectRef) return
    dirty = false
    const meta: ProjectMeta = { ...project, updatedAt: new Date().toISOString(), summary: summarize(runs) }
    set({ saving: "saving" })
    try {
      await backend().save(projectRef, meta, runs)
      // Nazwa lub opis mogły się zmienić w trakcie zapisu — aktualizujemy tylko datę i podsumowanie.
      if (state.projectRef === projectRef && state.project)
        set({ project: { ...state.project, updatedAt: meta.updatedAt, summary: meta.summary }, saving: dirty ? "pending" : "saved" })
    } catch (error) {
      dirty = true
      if (state.projectRef === projectRef) set({ saving: "error" })
      toast("Nie udało się zapisać projektu", { text: error instanceof Error ? error.message : String(error), tone: "error", duration: 9000 })
    }
  })
  return writing
}

/** Natychmiastowy zapis oczekujących zmian (zamknięcie projektu lub okna). */
export async function flushSave() {
  if (timer) { clearTimeout(timer); timer = null }
  await persist()
}

/* ───────────────────────────── Projekty ───────────────────────────── */

/** Otwiera projekt w obszarze roboczym. Adres (#/ocena…) zostaje, jeśli wskazuje widok. */
export function openProject(file: ProjectFile) {
  const runs = byDate(file.runs)
  for (const run of runs) {
    // Starszy zapis może mieć wynik rozstrzygający nawet po utracie kopii PDF.
    if (run.source === "pdf" && run.reviewVersion != null && run.reviewVersion >= 2 && run.reviewVersion < 10)
      for (const key of CONDITION_KEYS) markRepeatedCaseResults(run, key)
  }
  let ui: { activeId?: string | null; compareA?: string | null; compareB?: string | null; nominalId?: string | null } = {}
  try {
    ui = JSON.parse(sessionStorage.getItem(UI_KEY + file.meta.id) ?? "{}")
    sessionStorage.setItem(SESSION_KEY, file.ref)
  } catch { /* Wybór domyślny. */ }
  const has = (id?: string | null) => runs.find(r => r.id === id)?.id ?? null
  const hash = parseHash()
  const view = hash.view ?? (runs.length ? "assessment" : "start")
  if (!hash.view) history.replaceState(null, "", hashOf(view))
  dirty = false
  set({
    project: file.meta, projectRef: file.ref, saving: "saved", runs, view, sub: hash.sub,
    activeId: has(ui.activeId) ?? runs[0]?.id ?? null, compareA: has(ui.compareA), compareB: has(ui.compareB),
    nominalId: has(ui.nominalId) ?? runs.find(r => r.scenario === "nominal")?.id ?? null, preview: null,
  })
}

/** Zapisuje zmiany i wraca do ekranu głównego. */
export async function closeProject() {
  await flushSave()
  try { sessionStorage.removeItem(SESSION_KEY) } catch { /* pomijamy */ }
  history.replaceState(null, "", location.pathname + location.search)
  set({ project: null, projectRef: null, runs: [], activeId: null, compareA: null, compareB: null, nominalId: null, preview: null, view: "start", sub: null, saving: "saved" })
}

/** Projekt otwarty przed odświeżeniem tej karty / okna. */
export function sessionProject(): string | null {
  try { return sessionStorage.getItem(SESSION_KEY) } catch { return null }
}

export function updateProject(patch: Partial<Pick<ProjectMeta, "name" | "description" | "authors">>) {
  if (!state.project) return
  set({ project: { ...state.project, ...patch } })
  scheduleSave()
}

/* ───────────────────────────── Odczyt stanu ───────────────────────────── */

const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l) }

export function useStore<T>(select: (s: State) => T): T {
  return useSyncExternalStore(subscribe, () => select(state))
}

export const getState = () => state

export const useRuns = () => useStore(s => s.runs)
export const useView = () => useStore(s => s.view)
export const useTheme = () => useStore(s => s.theme)
export const useProject = () => useStore(s => s.project)
export const useActiveRun = () => useStore(s => s.runs.find(r => r.id === s.activeId) ?? null)

export function hasStoredRun(id: string) {
  return state.runs.some(run => run.id === id)
}

export function navigate(view: ViewId, sub?: string) {
  const hash = hashOf(view, sub)
  if (location.hash !== hash) history.pushState(null, "", hash)
  set({ view, sub: sub ?? null })
}

/** Zmiana podzakładki nie dodaje wpisu historii — „wstecz” wraca do poprzedniego ekranu. */
export function setSub(sub: string) {
  const hash = hashOf(state.view, sub)
  if (location.hash !== hash) history.replaceState(null, "", hash)
  set({ sub })
}

/** Aktywna podzakładka widoku; nieznana lub brak → `fallback`. */
export function useSubTab<T extends string>(ids: readonly T[], fallback: T): [T, (t: T) => void] {
  const sub = useStore(s => s.sub)
  return [ids.includes(sub as T) ? sub as T : fallback, setSub]
}

window.addEventListener("popstate", () => {
  const { view, sub } = parseHash()
  if (state.project && view && (view !== state.view || sub !== state.sub)) set({ view, sub })
})

export function setTheme(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark")
  try { localStorage.setItem("geo5a.theme", theme) } catch { /* Keep this tab's theme. */ }
  set({ theme })
}

/* ───────────────────────────── Zmiany wariantów ───────────────────────────── */

export function addRuns(runs: Run[]): boolean {
  if (!runs.length) return true
  if (!state.project) return false
  const known = new Set(state.runs.map(r => r.id))
  const fresh = runs.filter(r => !known.has(r.id))
  setRuns(byDate([...fresh, ...state.runs]), { activeId: runs[0].id, nominalId: state.nominalId ?? runs.find(r => r.scenario === "nominal")?.id ?? null })
  return true
}

export function updateRun(id: string, patch: Partial<Run> | ((r: Run) => Run), expected?: Run): boolean {
  const current = state.runs.find(r => r.id === id)
  if (!current || (expected && JSON.stringify(expected) !== JSON.stringify(current))) {
    toast("Wariant zmienił się w międzyczasie", { text: "Otwórz bieżącą wersję przed zapisem.", tone: "error" })
    return false
  }
  const next = typeof patch === "function" ? patch(current) : { ...current, ...patch }
  setRuns(byDate(state.runs.map(r => r.id === id ? next : r)))
  return true
}

export function removeRun(id: string): boolean {
  setRuns(state.runs.filter(r => r.id !== id))
  return true
}

export function clearRuns(): boolean {
  setRuns([])
  return true
}

export function setActive(id: string) {
  set({ activeId: id })
}

/** Ustawia parę „przed / po” do porównania. */
export function setComparePair(before: string, after: string) {
  set({ compareA: before, compareB: after })
}

export function setCompare(side: "A" | "B", id: string | null) {
  set(side === "A" ? { compareA: id } : { compareB: id })
}

export function setNominal(id: string | null) {
  set({ nominalId: id })
}

export function toast(title: string, opts: { text?: string; tone?: "info" | "success" | "error"; duration?: number } = {}) {
  const fn = opts.tone === "success" ? sonner.success : opts.tone === "error" ? sonner.error : sonner
  fn(title, { description: opts.text, duration: opts.duration ?? 4200 })
}

export function openSource(runId: string, page: number, text?: string) {
  set({ preview: { runId, page, text } })
}

export function closeSource() {
  set({ preview: null })
}
