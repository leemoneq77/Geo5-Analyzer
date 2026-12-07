import { useSyncExternalStore } from "react"
import { toast as sonner } from "sonner"
import type { Run } from "./types"

export type ViewId = "reports" | "results" | "optimize" | "compare" | "sensitivity" | "settings"
export type Theme = "dark" | "light"

interface State {
  runs: Run[]
  activeId: string | null
  view: ViewId
  theme: Theme
  compareA: string | null
  compareB: string | null
  nominalId: string | null
  preview: { runId: string; page: number; text?: string } | null
}

const KEY = "geo5a.runs.v1"
const UI_KEY = "geo5a.ui.v1"

function load(): State {
  let runs: Run[] = []
  let ui: Partial<State> = {}
  try { runs = JSON.parse(localStorage.getItem(KEY) ?? "[]") } catch { runs = [] }
  try { ui = JSON.parse(localStorage.getItem(UI_KEY) ?? "{}") } catch { ui = {} }
  const saved = localStorage.getItem("geo5a.theme")
  const theme: Theme = saved === "light" || saved === "dark" ? saved : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
  const has = (id: string | null | undefined) => (id && runs.some(r => r.id === id) ? id : null)
  return {
    runs,
    activeId: has(ui.activeId) ?? runs[0]?.id ?? null,
    view: runs.length ? "results" : "reports",
    theme,
    compareA: has(ui.compareA),
    compareB: has(ui.compareB),
    nominalId: has(ui.nominalId),
    preview: null,
  }
}

let state: State = load()
const listeners = new Set<() => void>()

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state.runs))
    localStorage.setItem(UI_KEY, JSON.stringify({ activeId: state.activeId, compareA: state.compareA, compareB: state.compareB, nominalId: state.nominalId }))
  } catch {
    /* pełny localStorage — dane zostają w pamięci */
  }
}

function set(patch: Partial<State> | ((s: State) => Partial<State>)) {
  state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) }
  persist()
  listeners.forEach(l => l())
}

const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l) }

export function useStore<T>(select: (s: State) => T): T {
  return useSyncExternalStore(subscribe, () => select(state))
}

export const getState = () => state

export const useRuns = () => useStore(s => s.runs)
export const useView = () => useStore(s => s.view)
export const useTheme = () => useStore(s => s.theme)
export const useActiveRun = () => useStore(s => s.runs.find(r => r.id === s.activeId) ?? null)

export function navigate(view: ViewId) {
  set({ view })
}

export function setTheme(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark")
  localStorage.setItem("geo5a.theme", theme)
  set({ theme })
}

export function addRuns(runs: Run[]) {
  set(s => {
    const all = [...runs, ...s.runs]
    return {
      runs: all,
      activeId: runs[0]?.id ?? s.activeId,
      nominalId: s.nominalId ?? runs.find(r => r.scenario === "nominal")?.id ?? null,
    }
  })
}

export function updateRun(id: string, patch: Partial<Run> | ((r: Run) => Run)) {
  set(s => ({ runs: s.runs.map(r => (r.id === id ? (typeof patch === "function" ? patch(r) : { ...r, ...patch }) : r)) }))
}

export function removeRun(id: string) {
  set(s => {
    const runs = s.runs.filter(r => r.id !== id)
    const fix = (v: string | null) => (v === id ? null : v)
    return { runs, activeId: s.activeId === id ? runs[0]?.id ?? null : s.activeId, compareA: fix(s.compareA), compareB: fix(s.compareB), nominalId: fix(s.nominalId) }
  })
}

export function clearRuns() {
  set({ runs: [], activeId: null, compareA: null, compareB: null, nominalId: null })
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
