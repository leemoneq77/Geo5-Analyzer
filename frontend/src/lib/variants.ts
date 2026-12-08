/**
 * Warianty pliku źródłowego GEO5 (*.guz): plik bazowy, kolejne iteracje
 * ze zmianami wprowadzonymi przez program i powiązane raporty PDF z GEO5.
 *
 * Metadane są w localStorage, bajty plików bazowych w IndexedDB.
 * Plik wariantu nie jest przechowywany — powstaje zawsze z pliku bazowego
 * i zapisanych wartości, więc jest powtarzalny.
 */
import { useSyncExternalStore } from "react"
import { applyChanges, parseGuz, verifyWritten, type DimKey, type GuzField, type GuzProject, type ParseOptions, type Patch } from "./guz"
import { predict, sectionCapacity, type Prediction } from "./guzPredict"
import { CONDITIONS, TARGET_MAX, TARGET_MIN } from "./conditions"
import { CONDITION_KEYS, type ConditionKey, type Run } from "./types"

export interface Change {
  fieldId: string
  label: string
  unit: string
  before: number
  after: number
  geo5: string
  group: GuzField["group"]
}

export type VariantOrigin = "base" | "auto" | "manual" | "sensitivity"

export interface GuzVariant {
  id: string
  sourceId: string
  parentId: string | null
  /** Numer iteracji (W0 = plik źródłowy). */
  iteration: number
  name: string
  createdAt: string
  origin: VariantOrigin
  reason: string
  /** Pełny zestaw wartości zmienionych względem pliku źródłowego. */
  values: Record<string, number>
  changes: Change[]
  prediction: Prediction | null
  /** Raport PDF z GEO5 policzony dla tego wariantu. */
  runId?: string
  downloadedAt?: string
}

export interface GuzSource {
  id: string
  fileName: string
  importedAt: string
  size: number
  version: string
  /** Raport PDF policzony dla pliku źródłowego (podstawa prognoz). */
  runId?: string
}

interface State { sources: GuzSource[]; variants: GuzVariant[]; activeSource: string | null; calibration: Record<string, Array<DimKey | null>> }

const KEY = "geo5a.guz.v1"
const CAL_KEY = "geo5a.guzCalibration.v1"

function load(): State {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}")
    const calibration = JSON.parse(localStorage.getItem(CAL_KEY) ?? "{}")
    return { sources: raw.sources ?? [], variants: raw.variants ?? [], activeSource: raw.activeSource ?? raw.sources?.[0]?.id ?? null, calibration }
  } catch { return { sources: [], variants: [], activeSource: null, calibration: {} } }
}

let state: State = load()
const listeners = new Set<() => void>()

function commit(next: Partial<State>) {
  state = { ...state, ...next }
  try {
    localStorage.setItem(KEY, JSON.stringify({ sources: state.sources, variants: state.variants, activeSource: state.activeSource }))
    localStorage.setItem(CAL_KEY, JSON.stringify(state.calibration))
  } catch { /* brak miejsca — dane zostają w tej karcie */ }
  listeners.forEach(l => l())
}

window.addEventListener("storage", e => { if (e.key === KEY || e.key === CAL_KEY) { state = load(); listeners.forEach(l => l()) } })

export function useGuz<T>(select: (s: State) => T): T {
  return useSyncExternalStore(l => { listeners.add(l); return () => listeners.delete(l) }, () => select(state))
}
export const guzState = () => state

/* ─────────────────────────── IndexedDB na bajty ─────────────────────────── */

const DB = "geo5a-guz", STORE = "files"
function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE)
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}
async function putBytes(id: string, data: Uint8Array) {
  const d = await db()
  await new Promise<void>((resolve, reject) => {
    const tx = d.transaction(STORE, "readwrite")
    tx.objectStore(STORE).put(data, id)
    tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error)
  }).finally(() => d.close())
}
const cache = new Map<string, Uint8Array>()
export async function sourceBytes(id: string): Promise<Uint8Array | null> {
  if (cache.has(id)) return cache.get(id)!
  try {
    const d = await db()
    const v = await new Promise<Uint8Array | null>((resolve, reject) => {
      const r = d.transaction(STORE).objectStore(STORE).get(id)
      r.onsuccess = () => resolve(r.result ? new Uint8Array(r.result) : null); r.onerror = () => reject(r.error)
    }).finally(() => d.close())
    if (v) cache.set(id, v)
    return v
  } catch { return null }
}
async function deleteBytes(id: string) {
  cache.delete(id)
  try { const d = await db(); d.transaction(STORE, "readwrite").objectStore(STORE).delete(id) } catch { /* pomijamy */ }
}

/* ─────────────────────────── operacje ─────────────────────────── */

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)

/** Zbrojenie trzonu z raportu — pomaga rozpoznać właściwy rekord w pliku. */
export function reportedRebar(run?: Run | null): ParseOptions["reportedRebar"] {
  const m = run?.stem?.reinforcement.match(/(\d+)\s*profil\s*(\d+(?:,\d+)?)\s*mm,\s*otulina\s*(\d+(?:,\d+)?)/i)
  return m ? { count: Number(m[1]), dia: Number(m[2].replace(",", ".")), cover: Number(m[3].replace(",", ".")) } : undefined
}

export function parseOptions(run?: Run | null): ParseOptions {
  return { calibration: state.calibration, reportedRebar: reportedRebar(run) }
}

/** Dopasowanie raportu do pliku: te same wymiary ściany. */
export function matchesGeometry(d: Partial<Record<DimKey, number>> | undefined, run: Run) {
  const g = run.geometry
  if (!d) return false
  const pairs: Array<[number | undefined, number | null]> = [[d.heel, g.heel], [d.toe, g.toe], [d.stem, g.stemTop], [d.footing, g.footingThickness], [d.baseWidth, g.baseWidth]]
  const known = pairs.filter(([a, b]) => a != null && b != null)
  return known.length >= 3 && known.every(([a, b]) => Math.abs(a! - b!) < 0.006)
}

export async function importGuz(file: File, runs: Run[]): Promise<{ source: GuzSource; project: GuzProject; linked?: Run }> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const probe = parseGuz(bytes, file.name, { calibration: state.calibration })
  const linked = runs.find(r => r.source === "pdf" && matchesGeometry(probe.shape?.dims, r))
  const project = parseGuz(bytes, file.name, parseOptions(linked))
  const source: GuzSource = { id: uid(), fileName: file.name, importedAt: new Date().toISOString(), size: bytes.length, version: project.version, runId: linked?.id }
  await putBytes(source.id, bytes)
  cache.set(source.id, bytes)
  const base: GuzVariant = { id: uid(), sourceId: source.id, parentId: null, iteration: 0, name: "W0 · plik źródłowy", createdAt: source.importedAt,
    origin: "base", reason: "Plik wczytany z GEO5 bez zmian.", values: {}, changes: [], prediction: null, runId: linked?.id }
  commit({ sources: [source, ...state.sources], variants: [...state.variants, base], activeSource: source.id })
  return { source, project, linked }
}

export function setActiveSource(id: string) { commit({ activeSource: id }) }

export async function removeSource(id: string) {
  commit({ sources: state.sources.filter(s => s.id !== id), variants: state.variants.filter(v => v.sourceId !== id),
    activeSource: state.activeSource === id ? state.sources.find(s => s.id !== id)?.id ?? null : state.activeSource })
  await deleteBytes(id)
}

export function linkSourceRun(sourceId: string, runId: string | undefined) {
  commit({ sources: state.sources.map(s => s.id === sourceId ? { ...s, runId } : s),
    variants: state.variants.map(v => v.sourceId === sourceId && v.iteration === 0 ? { ...v, runId } : v) })
}

export function linkVariantRun(variantId: string, runId: string | undefined) {
  commit({ variants: state.variants.map(v => v.id === variantId ? { ...v, runId } : v) })
}

export function markDownloaded(variantId: string) {
  commit({ variants: state.variants.map(v => v.id === variantId ? { ...v, downloadedAt: new Date().toISOString() } : v) })
}

export function removeVariant(id: string) {
  const drop = new Set([id])
  let grew = true
  while (grew) { grew = false; for (const v of state.variants) if (v.parentId && drop.has(v.parentId) && !drop.has(v.id)) { drop.add(v.id); grew = true } }
  commit({ variants: state.variants.filter(v => !drop.has(v.id) || v.iteration === 0) })
}

export function saveCalibration(key: string, mapping: Array<DimKey | null>) {
  commit({ calibration: { ...state.calibration, [key]: mapping } })
}

export function describeChanges(project: GuzProject, values: Record<string, number>): Change[] {
  return project.fields.filter(f => values[f.id] != null && Math.abs(values[f.id] - f.value) > 1e-9)
    .map(f => ({ fieldId: f.id, label: f.label, unit: f.unit, before: f.value, after: values[f.id], geo5: f.geo5, group: f.group }))
}

/** Projekt „przesunięty” do wartości wariantu — wartości pól traktowane jako stan wyjściowy. */
export function rebase(project: GuzProject, values: Record<string, number>): GuzProject {
  return { ...project, fields: project.fields.map(f => (values[f.id] != null ? { ...f, value: values[f.id] } : f)) }
}

/**
 * Podstawa prognozy: najbliższy przodek (lub sam wariant) z raportem z GEO5.
 * Prognoza liczy wtedy tylko różnicę względem faktycznie policzonego stanu.
 */
export function basisFor(variant: GuzVariant | null, all: GuzVariant[], runs: Run[]): { values: Record<string, number>; run: Run | null; variant: GuzVariant | null } {
  const chain = variant ? chainOf(variant, all) : []
  for (let i = chain.length - 1; i >= 0; i--) {
    const run = runs.find(r => r.id === chain[i].runId)
    if (run) return { values: chain[i].values, run, variant: chain[i] }
  }
  return { values: {}, run: null, variant: null }
}

export function predictVariant(project: GuzProject, values: Record<string, number>, basis: { values: Record<string, number>; run: Run | null }) {
  return predict(rebase(project, basis.values), values, basis.run)
}

export function addVariant(input: { sourceId: string; parentId: string | null; name: string; origin: VariantOrigin; reason: string; values: Record<string, number>; project: GuzProject; basis: { values: Record<string, number>; run: Run | null } }): GuzVariant {
  const parent = state.variants.find(v => v.id === input.parentId)
  const values = Object.fromEntries(Object.entries(input.values).filter(([id, v]) => {
    const f = input.project.fields.find(x => x.id === id)
    return f && Math.abs(f.value - v) > 1e-9
  }))
  const v: GuzVariant = { id: uid(), sourceId: input.sourceId, parentId: input.parentId, iteration: (parent?.iteration ?? 0) + 1,
    name: input.name, createdAt: new Date().toISOString(), origin: input.origin, reason: input.reason, values,
    changes: describeChanges(input.project, values), prediction: predictVariant(input.project, values, input.basis) }
  commit({ variants: [...state.variants, v] })
  return v
}

export function chainOf(variant: GuzVariant, all: GuzVariant[]): GuzVariant[] {
  const out = [variant]
  let cur = variant
  while (cur.parentId) {
    const p = all.find(v => v.id === cur.parentId)
    if (!p || out.includes(p)) break
    out.unshift(p); cur = p
  }
  return out
}

/* ─────────────────────────── plik do pobrania ─────────────────────────── */

export function variantFileName(source: GuzSource, v: GuzVariant) {
  const stem = source.fileName.replace(/\.guz$/i, "")
  if (v.iteration === 0) return source.fileName
  const slug = v.name.replace(/^W\d+\s*·\s*/, "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ł/g, "l").replace(/Ł/g, "L")
    .replace(/[^A-Za-z0-9.,+-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 40)
  return `${stem}_W${v.iteration}_${slug}.guz`
}

export interface BuiltFile { bytes: Uint8Array; patches: Patch[]; problems: string[] }

export function buildVariant(bytes: Uint8Array, project: GuzProject, values: Record<string, number>, opts: ParseOptions): BuiltFile | { error: string } {
  const r = applyChanges(bytes, project, values)
  if ("error" in r) return r
  return { ...r, problems: verifyWritten(bytes, r.bytes, r.patches, values, opts) }
}

export function download(bytes: Uint8Array, name: string) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/octet-stream" }))
  const a = document.createElement("a")
  a.href = url; a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

/* ─────────────────────────── generator wariantów ─────────────────────────── */

export interface Proposal {
  key: string
  title: string
  reason: string
  origin: VariantOrigin
  values: Record<string, number>
  prediction: Prediction
  score: number | null
}

const inBand = (u: number | null) => u != null && u >= TARGET_MIN && u < TARGET_MAX
const effective = (p: Prediction, k: ConditionKey) => p.rows[k].after ?? p.rows[k].before

/** Ocena: ile warunków w paśmie 75–95%, kara za > 95% i za przekroczenie. */
export function score(p: Prediction) {
  let s = 0
  for (const k of CONDITION_KEYS) {
    const u = effective(p, k)
    if (u == null) continue
    if (u > 100) s -= 100
    else if (u >= TARGET_MAX) s -= 10 + (u - TARGET_MAX)
    else if (inBand(u)) s += 10 - Math.abs(u - 85) / 5
    else s -= (TARGET_MIN - u) / 10
  }
  return s
}

const r2 = (v: number) => Math.round(v * 100) / 100
const fmtNum = (v: number, d = 2) => v.toFixed(d).replace(".", ",")

/**
 * Propozycje kolejnej iteracji: zmiany pól edytowalnych dobrane prognozą tak,
 * aby warunek ograniczający trafił do pasma 75–95% bez przekroczeń w pozostałych.
 */
export function generateProposals(project: GuzProject, base: Record<string, number>, run: Run | null): Proposal[] {
  const field = (id: string) => project.fields.find(f => f.id === id)
  const cur = (id: string) => base[id] ?? field(id)?.value ?? NaN
  const now = predict(project, base, run)
  const out: Proposal[] = []
  const push = (key: string, title: string, reason: string, values: Record<string, number>, origin: VariantOrigin = "auto") => {
    const all = { ...base, ...values }
    const prediction = predict(project, all, run)
    out.push({ key, title, reason, origin, values: all, prediction, score: run ? score(prediction) : null })
  }
  if (!run) return []

  const u = (p: Prediction, k: ConditionKey) => effective(p, k) ?? 0
  const maxU = (p: Prediction) => Math.max(...(["obrot", "przesuw", "nosnosc"] as ConditionKey[]).map(k => u(p, k)))

  /* 1. Pięta: sterowanie obrotem, przesuwem i nośnością. */
  const heel = field("geom.heel")
  if (heel?.editable) {
    const h0 = cur(heel.id)
    const trial = (h: number) => predict(project, { ...base, [heel.id]: r2(h) }, run)
    const limiting = (["obrot", "przesuw", "nosnosc"] as ConditionKey[]).sort((a, b) => u(now, b) - u(now, a))[0]
    if (maxU(now) >= 92) {
      // Najkrótsze wydłużenie, po którym największe z trzech wykorzystań spada do ≤ 88%.
      for (let h = h0 + 0.05; h <= Math.min(heel.max, h0 + 2.5) + 1e-9; h += 0.05) {
        const p = trial(h)
        if (maxU(p) <= 88) {
          push("heel-up", `Pięta ${fmtNum(r2(h))} m`, `${CONDITIONS[limiting].name} ma ${fmtNum(u(now, limiting), 1)}% — blisko górnej granicy pasma 75–95%. Najkrótsze wydłużenie pięty (krok 5 cm), które według prognozy obniża obrót, przesuw i nośność do ≤ 88%.`, { [heel.id]: r2(h) })
          break
        }
      }
    } else if (maxU(now) < 80) {
      // Oszczędność: najkrótsza pięta, przy której nic nie przekracza 92%.
      let best: number | null = null
      for (let h = h0 - 0.05; h >= Math.max(heel.min, 0.3) - 1e-9; h -= 0.05) { if (maxU(trial(h)) <= 92) best = h; else break }
      if (best != null) push("heel-down", `Pięta ${fmtNum(r2(best))} m (oszczędność)`, `Największe wykorzystanie obrotu, przesuwu i nośności to ${fmtNum(maxU(now), 1)}%. Krótsza pięta zmniejsza zużycie betonu i gruntu nad płytą, a prognoza utrzymuje te warunki ≤ 92%.`, { [heel.id]: r2(best) })
    }
    // Wariant pośredni: lekkie wydłużenie, gdy warunek ograniczający jest w paśmie, ale blisko 95%.
    if (maxU(now) >= 88 && maxU(now) < 92) {
      const h = h0 + 0.1
      push("heel-small", `Pięta ${fmtNum(r2(h))} m (zapas)`, `Wydłużenie o 10 cm daje większy zapas dla warunku ograniczającego (${CONDITIONS[limiting].name}).`, { [heel.id]: r2(h) })
    }
  }

  /* 2. Zbrojenie trzonu: najmniejsze As z wykorzystaniem 80–92%. */
  const cnt = project.fields.find(f => f.group === "zbrojenie" && f.id.endsWith(".count") && f.label.includes("trzon"))
  const dia = cnt && field(cnt.id.replace(".count", ".dia"))
  const ut = now.rows.trzon.after ?? now.rows.trzon.before
  if (cnt && dia && run.stem && ut != null && (ut < 80 || ut > 92)) {
    const options: Array<{ n: number; d: number; As: number; u: number }> = []
    for (const d of [10, 12, 14, 16, 20]) for (let n = 4; n <= 15; n++) {
      if (1000 / n < d + 25) continue
      const p = predict(project, { ...base, [cnt.id]: n, [dia.id]: d }, run)
      const uu = p.rows.trzon.after
      if (uu == null || uu > 92 || uu < 70 || p.warnings.some(w => /ρmin|x_max/.test(w))) continue
      options.push({ n, d, As: sectionCapacity({ b: 1, h: 0.4, count: n, dia: d, cover: 30, fck: 20, fyk: 500 }).As, u: uu })
    }
    const best = options.sort((a, b) => a.As - b.As)[0]
    if (best && !(best.n === cur(cnt.id) && best.d === cur(dia.id))) {
      const As0 = Math.PI * cur(dia.id) ** 2 / 4 * cur(cnt.id)
      push("rebar", `Zbrojenie trzonu ${best.n}×⌀${best.d}`, ut > 92
        ? `Trzon ma ${fmtNum(ut, 1)}%. Najmniejsze zbrojenie, które według EN 1992-1-1 daje ≤ 92%.`
        : `Trzon ma ${fmtNum(ut, 1)}%. Mniej stali (As ${fmtNum(As0, 0)} → ${fmtNum(best.As, 0)} mm²/m, ${fmtNum((1 - best.As / As0) * 100, 1)}% mniej) przy wykorzystaniu ≤ 92%.`,
        { [cnt.id]: best.n, [dia.id]: best.d })
    }
  }

  /* 3. Połączenie najlepszych zmian. */
  const geo = out.find(p => p.key.startsWith("heel"))
  const reb = out.find(p => p.key === "rebar")
  if (geo && reb) push("combo", `${geo.title} + ${reb.title.replace("Zbrojenie trzonu ", "zbrojenie ")}`, "Obie zmiany razem — wpływają na różne warunki, więc ich efekty się sumują.", { ...geo.values, ...reb.values })

  return out.sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
}

/** Seria wrażliwości (M21–M23): jedna zmiana na plik względem modelu nominalnego. */
export function sensitivityProposals(project: GuzProject, base: Record<string, number>, run: Run | null): Proposal[] {
  const out: Proposal[] = []
  const add = (key: string, title: string, reason: string, change: Record<string, number>) => {
    const values = { ...base, ...change }
    out.push({ key, title, reason, origin: "sensitivity", values, prediction: predict(project, values, run), score: null })
  }
  const phi = project.fields.find(f => f.id.endsWith(".phi") && f.id.startsWith("soil.1."))
  const water = project.fields.find(f => f.id.startsWith("water."))
  const q = project.fields.find(f => f.id.startsWith("surcharge."))
  const val = (f: GuzField) => base[f.id] ?? f.value
  if (phi) for (const d of [-2, 2]) add(`phi${d}`, `Wrażliwość: φ zasypki ${fmtNum(val(phi) + d, 1)}°`, `M21 — kąt tarcia gruntu zasypki ${d > 0 ? "+" : "−"}2° względem modelu nominalnego (${fmtNum(val(phi), 1)}°).`, { [phi.id]: val(phi) + d })
  if (water) for (const d of [-1, 1]) if (val(water) + d >= 0) add(`water${d}`, `Wrażliwość: ZWG na głębokości ${fmtNum(val(water) + d, 1)} m`, `M22 — zwierciadło wody ${d < 0 ? "wyżej" : "niżej"} o 1 m (nominalnie ${fmtNum(val(water), 1)} m).`, { [water.id]: val(water) + d })
  if (q) for (const f of [0.8, 1.2]) add(`q${f}`, `Wrażliwość: q = ${fmtNum(val(q) * f, 1)} kN/m²`, `M23 — obciążenie naziomu ${f < 1 ? "−" : "+"}20% (nominalnie ${fmtNum(val(q), 1)} kN/m²).`, { [q.id]: r2(val(q) * f) })
  return out
}

export function bandHits(p: Prediction | null, run: Run | null) {
  return CONDITION_KEYS.filter(k => inBand(p ? effective(p, k) : run?.conditions[k].utilization ?? null)).length
}
