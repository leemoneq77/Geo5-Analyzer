/*
 * Iteracje optymalizacji: kolejne raporty GEO5 tej samej ściany.
 * Każda liczba pochodzi z wczytanych raportów. Ocena postępu porównuje odległość
 * od zakresu docelowego 75–95%, liczbę przekroczeń i liczbę warunków w zakresie.
 */
import { analyze, type Analysis } from "../assessment/analysis"
import { CONDITIONS, TARGET_MAX, TARGET_MIN } from "../assessment/conditions"
import { modelDifferences, type ModelDifference } from "../comparison/scenarioReview"
import { geo5 } from "../geo5/geo5Controls"
import { CONDITION_KEYS, type ConditionKey, type Run } from "../types"

/** Zmiany mniejsze niż 0,05 p.p. traktujemy jak brak zmiany (dokładność zapisu w PDF). */
export const EPS = 0.05

/** Odległość wykorzystania od zakresu docelowego 75–95% w punktach procentowych (0 w zakresie). */
export function bandDistance(u: number): number {
  return u < TARGET_MIN ? TARGET_MIN - u : u > TARGET_MAX ? u - TARGET_MAX : 0
}

export const runName = (r: Run) => r.meta.variant || r.fileName.replace(/\.pdf$/i, "")

/* ───────────────────────────── Ścieżka iteracji ───────────────────────────── */

/** Pierwszy raport ścieżki (bez rodzica lub z rodzicem, którego już nie ma). */
export function rootOf(run: Run, runs: Run[]): Run {
  const seen = new Set<string>([run.id])
  let current = run
  while (current.parentId) {
    const parent = runs.find(r => r.id === current.parentId)
    if (!parent || seen.has(parent.id)) break
    seen.add(parent.id)
    current = parent
  }
  return current
}

const byImport = (a: Run, b: Run) => a.importedAt.localeCompare(b.importedAt)

/**
 * Ścieżka zawierająca wskazany raport: od raportu bazowego do ostatniej iteracji.
 * Gdy raport ma kilka kolejnych wersji, dalej prowadzi najpóźniej wczytana.
 */
export function iterationChain(runs: Run[], id: string | null | undefined): Run[] {
  const start = runs.find(r => r.id === id)
  if (!start) return []
  const up: Run[] = [start]
  const seen = new Set([start.id])
  let current = start
  while (current.parentId) {
    const parent = runs.find(r => r.id === current.parentId)
    if (!parent || seen.has(parent.id)) break
    up.unshift(parent)
    seen.add(parent.id)
    current = parent
  }
  current = start
  for (;;) {
    const children = runs.filter(r => r.parentId === current.id && !seen.has(r.id)).sort(byImport)
    const next = children.at(-1)
    if (!next) break
    up.push(next)
    seen.add(next.id)
    current = next
  }
  return up
}

/** Wszystkie ścieżki: po jednej dla każdego raportu bazowego. */
export function allChains(runs: Run[]): Run[][] {
  const roots = runs.filter(r => rootOf(r, runs).id === r.id).sort(byImport)
  return roots.map(root => iterationChain(runs, root.id))
}

/* ───────────────────────────── Miary jednej iteracji ───────────────────────────── */

export interface IterationMetrics {
  run: Run
  /** Numer iteracji liczony od 1. */
  index: number
  analysis: Analysis
  u: Partial<Record<ConditionKey, number>>
  /** Liczba warunków niespełnionych (wykorzystanie > 100% lub werdykt GEO5). */
  failed: number
  /** Liczba warunków w zakresie 75–95%. */
  inBand: number
  /** Suma odległości od zakresu 75–95% [p.p.]. */
  deviation: number
  /** Pięć wyników bez sprzeczności — tylko takie iteracje biorą udział w rankingu. */
  comparable: boolean
}

export function iterationMetrics(run: Run, index: number): IterationMetrics {
  const analysis = analyze(run)
  const u: Partial<Record<ConditionKey, number>> = {}
  for (const row of analysis.rows) u[row.key] = row.u
  const values = Object.values(u) as number[]
  return {
    run, index, analysis, u,
    failed: analysis.failedKeys.length,
    inBand: analysis.rows.filter(r => r.band === "optimal").length,
    deviation: values.reduce((sum, v) => sum + bandDistance(v), 0),
    comparable: values.length === CONDITION_KEYS.length && analysis.conflicts.length === 0,
  }
}

/**
 * Porządek „lepsza iteracja”: (1) mniej niespełnionych warunków, (2) mniejsza suma
 * odległości od zakresu 75–95%, (3) więcej warunków w zakresie. Wynik < 0: `a` lepsza.
 */
export function compareIterations(a: IterationMetrics, b: IterationMetrics): number {
  if (a.comparable !== b.comparable) return a.comparable ? -1 : 1
  if (a.failed !== b.failed) return a.failed - b.failed
  if (Math.abs(a.deviation - b.deviation) >= EPS) return a.deviation - b.deviation
  return b.inBand - a.inBand
}

/* ───────────────────────────── Zmiana między iteracjami ───────────────────────────── */

export type Trend = "better" | "worse" | "same" | "unknown"

export interface ConditionDelta {
  key: ConditionKey
  before: number | null
  after: number | null
  delta: number | null
  trend: Trend
  note: string
}

/** Ocena zmiany jednego warunku względem celu 75–95% (a nie samej wartości). */
export function conditionDelta(key: ConditionKey, before: number | null | undefined, after: number | null | undefined): ConditionDelta {
  const b = before ?? null, a = after ?? null
  if (b == null || a == null) return { key, before: b, after: a, delta: null, trend: "unknown", note: "brak wyniku w jednym z raportów" }
  const delta = a - b
  if (Math.abs(delta) < EPS) return { key, before: b, after: a, delta, trend: "same", note: "bez zmian" }
  if (b <= 100 && a > 100) return { key, before: b, after: a, delta, trend: "worse", note: "przekroczenie 100%" }
  if (b > 100 && a <= 100) return { key, before: b, after: a, delta, trend: "better", note: "warunek znów spełniony" }
  const db = bandDistance(b), da = bandDistance(a)
  if (da < db - EPS) return { key, before: b, after: a, delta, trend: "better", note: da === 0 ? "wszedł do zakresu 75–95%" : "bliżej zakresu 75–95%" }
  if (da > db + EPS) return { key, before: b, after: a, delta, trend: "worse", note: db === 0 ? "wyszedł z zakresu 75–95%" : "dalej od zakresu 75–95%" }
  return { key, before: b, after: a, delta, trend: "same", note: "w zakresie 75–95%" }
}

/* ───────────────────────────── Parametry śledzone w GEO5 ───────────────────────────── */

export type TrackedId = "heel" | "toe" | "stem" | "footing" | "tooth" | "height" | "water"

export interface TrackedParam {
  id: TrackedId
  label: string
  unit: string
  path: string
  /** Element z macierzy wpływu (INFLUENCE), którego dotyczy parametr. */
  element?: string
  /** Wzrost parametru odpowiada kierunkowi „increase” elementu z macierzy wpływu. */
  sameDirection?: boolean
  get: (r: Run) => number | null
}

export const TRACKED: TrackedParam[] = [
  { id: "heel", label: "Pięta (v₂)", unit: "m", path: geo5.heel, element: "Szerokość pięty", sameDirection: true, get: r => r.geometry.heel },
  { id: "toe", label: "Palec (v₁)", unit: "m", path: geo5.toe, element: "Szerokość palca", sameDirection: true, get: r => r.geometry.toe },
  { id: "stem", label: "Grubość trzonu (k)", unit: "m", path: geo5.stem, element: "Grubość trzonu", sameDirection: true, get: r => r.geometry.stemTop },
  { id: "footing", label: "Grubość płyty (xx)", unit: "m", path: geo5.slab, element: "Grubość stopy", sameDirection: true, get: r => r.geometry.footingThickness },
  { id: "tooth", label: "Głębokość zęba", unit: "m", path: geo5.tooth, element: "Odsadzka pionowa (ząb)", sameDirection: true,
    get: r => r.geometry.tooth?.depth ?? (r.geometry.points.length >= 3 ? 0 : null) },
  { id: "height", label: "Wysokość ściany", unit: "m", path: geo5.geometry, get: r => r.geometry.height },
  { id: "water", label: "Głębokość wody za ścianą", unit: "m", path: geo5.water, element: "Drenaż (niższe ZWG)", sameDirection: true, get: r => r.waterDepth },
]

const trackedOfKey: Record<string, TrackedId> = {
  "geometry/heel": "heel", "geometry/toe": "toe", "geometry/stemTop": "stem", "geometry/stemBottom": "stem",
  "geometry/footingThickness": "footing", "tooth": "tooth", "geometry/height": "height", "water": "water",
}
/** Wielkości wynikające z innych wymiarów lub metadane bez wpływu na obliczenia. */
const DEPENDENT = new Set(["program", "version", "polygon", "geometry/area", "geometry/totalDepth", "geometry/baseWidth", "waterMode"])

export interface InputChange {
  changes: ModelDifference[]
  /** Parametry śledzone, które się zmieniły. */
  tracked: TrackedId[]
  /** Pozostałe zmiany danych wejściowych (grunty, obciążenia, ustawienia…). */
  other: ModelDifference[]
  /** Dokładnie jedna zmiana śledzonego parametru i nic poza nim. */
  single: { param: TrackedParam; from: number; to: number } | null
}

export function inputChange(a: Run, b: Run): InputChange {
  const changes = modelDifferences(a, b).filter(c => !DEPENDENT.has(c.key))
  const tracked = new Set<TrackedId>()
  const other: ModelDifference[] = []
  for (const c of changes) {
    const id = trackedOfKey[c.key]
    if (id) tracked.add(id)
    else other.push(c)
  }
  // Grubsza płyta przy tej samej wysokości trzonu zmienia też całkowitą wysokość ściany.
  if (tracked.has("footing") && tracked.has("height")) tracked.delete("height")
  const list = [...tracked]
  let single: InputChange["single"] = null
  if (list.length === 1 && !other.length) {
    const param = TRACKED.find(p => p.id === list[0])!
    const from = param.get(a), to = param.get(b)
    if (from != null && to != null && Math.abs(to - from) > 1e-9) single = { param, from, to }
  }
  return { changes, tracked: list, other, single }
}

/* ───────────────────────────── Obserwowany wpływ ───────────────────────────── */

export interface Observation {
  param: TrackedParam
  from: number
  to: number
  fromIndex: number
  toIndex: number
  /** Zmiana wykorzystania na jednostkę parametru [p.p./jednostkę]. */
  slope: Partial<Record<ConditionKey, number>>
  delta: Partial<Record<ConditionKey, number>>
}

export interface Transition {
  from: IterationMetrics
  to: IterationMetrics
  deltas: ConditionDelta[]
  input: InputChange
  verdict: Trend
  better: number
  worse: number
  summary: string
  observation: Observation | null
}

function transition(from: IterationMetrics, to: IterationMetrics): Transition {
  const deltas = CONDITION_KEYS.map(k => conditionDelta(k, from.u[k], to.u[k]))
  const input = inputChange(from.run, to.run)
  const better = deltas.filter(d => d.trend === "better").length
  const worse = deltas.filter(d => d.trend === "worse").length
  const order = from.comparable && to.comparable ? compareIterations(to, from) : NaN
  const verdict: Trend = Number.isNaN(order) ? "unknown" : order < 0 ? "better" : order > 0 ? "worse" : "same"
  const parts: string[] = []
  if (to.failed !== from.failed) parts.push(`niespełnione ${from.failed} → ${to.failed}`)
  if (Math.abs(to.deviation - from.deviation) >= EPS) parts.push(`odległość od celu ${fmt1(from.deviation)} → ${fmt1(to.deviation)} p.p.`)
  if (to.inBand !== from.inBand) parts.push(`w zakresie ${from.inBand}/5 → ${to.inBand}/5`)
  const summary = verdict === "unknown" ? "Brakuje pełnych wyników do oceny tej zmiany."
    : parts.length ? parts.join(" · ") : "Wyniki bez istotnej zmiany."
  let observation: Observation | null = null
  if (input.single) {
    const { param, from: x0, to: x1 } = input.single
    const slope: Observation["slope"] = {}, delta: Observation["delta"] = {}
    for (const d of deltas) if (d.delta != null) { delta[d.key] = d.delta; slope[d.key] = d.delta / (x1 - x0) }
    observation = { param, from: x0, to: x1, fromIndex: from.index, toIndex: to.index, slope, delta }
  }
  return { from, to, deltas, input, verdict, better, worse, summary, observation }
}

const fmt1 = (v: number) => v.toLocaleString("pl-PL", { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export interface Progress {
  chain: Run[]
  iterations: IterationMetrics[]
  transitions: Transition[]
  /** Najlepsza iteracja wg porządku `compareIterations` (tylko porównywalne). */
  best: IterationMetrics | null
  /** Najnowsza obserwacja dla każdego parametru (jedna zmiana między kolejnymi raportami). */
  observations: Partial<Record<TrackedId, Observation>>
}

export function progress(chain: Run[]): Progress {
  const iterations = chain.map((run, i) => iterationMetrics(run, i + 1))
  const transitions = iterations.slice(1).map((m, i) => transition(iterations[i], m))
  const ranked = iterations.filter(m => m.comparable).sort(compareIterations)
  const observations: Progress["observations"] = {}
  for (const t of transitions) if (t.observation) observations[t.observation.param.id] = t.observation
  return { chain, iterations, transitions, best: ranked[0] ?? null, observations }
}

/** Tekst trendu do etykiet i czytników ekranu. */
export const TREND_LABEL: Record<Trend, string> = { better: "poprawa", worse: "pogorszenie", same: "bez zmiany", unknown: "brak oceny" }

/** Krótki opis warunku do tabel. */
export const conditionShort = (k: ConditionKey) => CONDITIONS[k].short
