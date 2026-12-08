import { useSyncExternalStore } from "react"
import { toast as sonner } from "sonner"
import { CONDITION_KEYS, type Run } from "../domain/types"
import { markRepeatedCaseResults } from "../domain/comparison/caseComparison"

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

const LEGACY_KEY = "geo5a.runs.v1"
const RECORD_PREFIX = "geo5a.run.v2."
const UI_KEY = "geo5a.ui.v2"

function readRuns(): Run[] {
  // The old snapshot remains readable. Per-record overrides isolate independent tabs.
  const legacy = JSON.parse(localStorage.getItem(LEGACY_KEY) ?? "[]")
  const runs = new Map<string, Run>()
  if (Array.isArray(legacy)) for (const run of legacy) if (run?.id) runs.set(run.id, run)
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(RECORD_PREFIX)) continue
    const id = key.slice(RECORD_PREFIX.length)
    const record = JSON.parse(localStorage.getItem(key) ?? "null") as Run | null
    if (record?.id === id) runs.set(id, record)
    else if (record === null) runs.delete(id)
  }
  for (const run of runs.values()) {
    // Starszy zapis może mieć wynik rozstrzygający nawet po utracie kopii PDF.
    if (run.source === "pdf" && run.reviewVersion != null && run.reviewVersion >= 2 && run.reviewVersion < 10)
      for (const key of CONDITION_KEYS) markRepeatedCaseResults(run, key)
  }
  return [...runs.values()].sort((a, b) => b.importedAt.localeCompare(a.importedAt))
}

export function hasStoredRun(id: string) {
  return readRuns().some(run => run.id === id)
}

function load(): State {
  let runs: Run[] = []
  let ui: Partial<State> = {}
  let theme: Theme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
  try {
    runs = readRuns()
    ui = JSON.parse(sessionStorage.getItem(UI_KEY) ?? localStorage.getItem("geo5a.ui.v1") ?? "{}")
    const saved = localStorage.getItem("geo5a.theme")
    if (saved === "light" || saved === "dark") theme = saved
  } catch { /* The app can still display the import screen when storage is unavailable. */ }
  const has = (id?: string | null) => runs.find(r => r.id === id)?.id ?? null
  const hash = parseHash()
  return {
    runs, theme, activeId: has(ui.activeId) ?? runs[0]?.id ?? null,
    view: hash.view ?? (runs.length ? "assessment" : "start"), sub: hash.sub, compareA: has(ui.compareA), compareB: has(ui.compareB),
    nominalId: has(ui.nominalId) ?? runs.find(r => r.scenario === "nominal")?.id ?? null, preview: null,
  }
}

let state: State = load()
const listeners = new Set<() => void>()

function set(patch: Partial<State>) {
  state = { ...state, ...patch }
  const { activeId, compareA, compareB, nominalId } = state
  try { sessionStorage.setItem(UI_KEY, JSON.stringify({ activeId, compareA, compareB, nominalId })) }
  catch { /* Only the tab's selection is ephemeral. */ }
  listeners.forEach(l => l())
}

function syncRuns(patch: Partial<State> = {}) {
  const runs = readRuns()
  const next = { ...state, ...patch }
  const has = (id: string | null) => runs.some(r => r.id === id) ? id : null
  set({ ...patch, runs, activeId: has(next.activeId) ?? runs[0]?.id ?? null,
    nominalId: has(next.nominalId) ?? runs.find(r => r.scenario === "nominal")?.id ?? null,
    compareA: has(next.compareA), compareB: has(next.compareB),
    preview: next.preview && has(next.preview.runId) ? next.preview : null })
}

function saveChanges(change: () => void, patch: Partial<State> = {}): boolean {
  try { change(); syncRuns(patch); return true }
  catch {
    try { syncRuns() } catch { /* Keep the current in-memory view. */ }
    toast("Nie udało się zapisać projektu", { text: "Sprawdź dostępne miejsce i ustawienia pamięci przeglądarki. Otwórz listę raportów, aby sprawdzić zapisane pozycje.", tone: "error", duration: 9000 })
    return false
  }
}

window.addEventListener("storage", event => {
  if (event.storageArea !== localStorage) return
  if (event.key === null || event.key === LEGACY_KEY || event.key.startsWith(RECORD_PREFIX)) {
    try { syncRuns() } catch { toast("Nie można odczytać zmian z drugiej karty", { tone: "error" }) }
  }
})

const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l) }

export function useStore<T>(select: (s: State) => T): T {
  return useSyncExternalStore(subscribe, () => select(state))
}

export const getState = () => state

export const useRuns = () => useStore(s => s.runs)
export const useView = () => useStore(s => s.view)
export const useTheme = () => useStore(s => s.theme)
export const useActiveRun = () => useStore(s => s.runs.find(r => r.id === s.activeId) ?? null)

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
  if (view && (view !== state.view || sub !== state.sub)) set({ view, sub })
})

export function setTheme(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark")
  try { localStorage.setItem("geo5a.theme", theme) } catch { /* Keep this tab's theme. */ }
  set({ theme })
}

export function addRuns(runs: Run[]): boolean {
  if (!runs.length) return true
  return saveChanges(() => {
    const known = new Set(readRuns().map(r => r.id))
    for (const run of runs) {
      if (known.has(run.id)) continue
      localStorage.setItem(RECORD_PREFIX + run.id, JSON.stringify(run))
      known.add(run.id)
    }
  }, { activeId: runs[0].id, nominalId: state.nominalId ?? runs.find(r => r.scenario === "nominal")?.id ?? null })
}

export function updateRun(id: string, patch: Partial<Run> | ((r: Run) => Run), expected?: Run): boolean {
  let saved = false
  const ok = saveChanges(() => {
    const current = readRuns().find(r => r.id === id)
    if (!current || (expected && JSON.stringify(expected) !== JSON.stringify(current))) {
      toast("Wariant zmienił się w innej karcie", { text: "Otwórz bieżącą wersję przed zapisem.", tone: "error" })
      return
    }
    const next = typeof patch === "function" ? patch(current) : { ...current, ...patch }
    localStorage.setItem(RECORD_PREFIX + id, JSON.stringify(next))
    saved = true
  })
  return ok && saved
}

export function removeRun(id: string): boolean {
  return saveChanges(() => {
    const legacy: Run[] = JSON.parse(localStorage.getItem(LEGACY_KEY) ?? "[]")
    if (Array.isArray(legacy) && legacy.some(r => r.id === id)) localStorage.setItem(RECORD_PREFIX + id, "null")
    else localStorage.removeItem(RECORD_PREFIX + id)
  })
}

export function clearRuns(): boolean {
  return saveChanges(() => {
    localStorage.removeItem(LEGACY_KEY)
    for (const key of Object.keys(localStorage)) if (key.startsWith(RECORD_PREFIX)) localStorage.removeItem(key)
  })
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
