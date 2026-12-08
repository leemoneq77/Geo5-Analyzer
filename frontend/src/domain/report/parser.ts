import { CONDITION_KEYS, type BearingRow, type CheckCase, type ConditionKey, type ConditionResult, type ForceTable, type Geometry, type Issue, type ProfileLayer, type Run, type Soil, type SourceRef, type StabilityResult, type StemCheck, type Surcharge } from "../types"
import { CONDITIONS } from "../assessment/conditions"
import { readLayerTables } from "./layerDrawings"
import { dimensioningRow } from "./dimensioning"
import { markRepeatedCaseResults } from "../comparison/caseComparison"

export const REVIEW_VERSION = 12

/** Linia tekstu odtworzona z pozycji elementów PDF. */
export interface Line { page: number; text: string; items?: TextItemLite[] }

/** Minimalny opis elementu tekstu z PDF.js (x, y, szerokość). */
export interface TextItemLite { str: string; x: number; y: number; w: number; h: number }

/** Składa elementy tekstu w linie: grupuje po współrzędnej y, sortuje po x. */
export function itemsToLines(pages: TextItemLite[][]): Line[] {
  const out: Line[] = []
  pages.forEach((items, index) => {
    const rows: Array<{ y: number; items: TextItemLite[] }> = []
    for (const it of [...items].sort((a, b) => b.y - a.y || a.x - b.x)) {
      if (!it.str.trim()) continue
      const tol = Math.max(2.4, Math.min(3.4, (it.h || 8) * 0.38))
      const row = rows.find(r => Math.abs(r.y - it.y) < tol)
      if (row) row.items.push(it)
      else rows.push({ y: it.y, items: [it] })
    }
    rows.sort((a, b) => b.y - a.y)
    for (const row of rows) {
      row.items.sort((a, b) => a.x - b.x)
      let text = ""
      let end: number | null = null
      for (const it of row.items) {
        if (end != null && it.x - end > 1.2 && !text.endsWith(" ")) text += " "
        text += it.str
        end = it.x + it.w
      }
      out.push({ page: index + 1, text: text.replace(/\s+/g, " ").trim(), items: row.items })
    }
  })
  return out
}

const NUM = String.raw`-?\d+(?:[.,]\d+)?`
const num = (s: string | undefined | null): number | null => {
  if (s == null) return null
  const v = Number(s.replace(/\s/g, "").replace(",", "."))
  return Number.isFinite(v) ? v : null
}
const nums = (s: string) => (s.match(new RegExp(NUM, "g")) ?? []).map(x => num(x)!)

// Nagłówki i wartości bywają różnie wyrównane. Granice kolumn leżą pomiędzy
// środkami nagłówków, więc pusta komórka zachowuje swoje miejsce w tabeli.
function loadColumns(line: Line): number[] | undefined {
  const cols = [/^Wart\.\s*1$/i, /^Wart\.\s*2$/i, /^Wsp\.\s*X$/i, /^Długość$/i, /^Głębokość$/i]
  const centers = cols.map(pattern => {
    const item = line.items?.find(it => pattern.test(it.str.trim()))
    return item ? item.x + item.w / 2 : NaN
  })
  if (!centers.every((x,i) => Number.isFinite(x) && (!i || x > centers[i-1]))) return
  return [centers[0] - (centers[1] - centers[0])/2, ...centers.slice(1).map((v,i) => (v+centers[i])/2)]
}

function loadCells(line: Line, bounds: number[], adjacent: Line[]) {
  const cells = bounds.map(() => "")
  for (const it of line.items ?? []) {
    const center = it.x + it.w / 2
    const col = bounds.findLastIndex(x => x <= center)
    if (col >= 0) cells[col] += it.str
  }
  const ref = line.items?.[0]
  const depth = ref && adjacent.filter(l => l?.page === line.page && l.items?.every(it =>
    it.x >= bounds[4] && Math.abs(it.y - ref.y) <= ref.h * 1.25))
  const parts = [...(depth ?? []).flatMap(l => l.items ?? []), ...(line.items ?? []).filter(it => it.x >= bounds[4])]
  cells[4] = parts.sort((a,b) => b.y-a.y || a.x-b.x).map(it => it.str.trim()).join(" ")
  return cells
}

const isNoise = (t: string) => /^! Program|^\[GEO5|^Copyright|^\d{1,3}$/.test(t)

function verdictOf(text: string): boolean | null {
  if (/NIE\s+SPEŁNIA|NOT\s+SATISFACTORY|NIEVYHOVUJE|NIE SPEŁNIA/i.test(text)) return false
  if (/SPEŁNIA|IS SATISFACTORY|VYHOVUJE/i.test(text)) return true
  return null
}

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`)

export function emptyConditions(): Record<ConditionKey, ConditionResult> {
  const out = {} as Record<ConditionKey, ConditionResult>
  for (const key of CONDITION_KEYS) out[key] = { key, utilization: null, geo5Verdict: null, cases: [], formula: CONDITIONS[key].formula }
  return out
}

export function emptyGeometry(): Geometry {
  return { points: [], area: null, height: null, totalDepth: null, baseWidth: null, heel: null, toe: null, stemTop: null, stemBottom: null, footingThickness: null, tooth: null }
}

export function emptyRun(fileName: string, source: Run["source"]): Run {
  return {
    id: uid(), fileName, importedAt: new Date().toISOString(), source, pageCount: 0,
    meta: { task: "", author: "", date: "", variant: "", program: "", version: "" },
    settings: [], partialFactors: [], materials: [], geometry: emptyGeometry(), soils: [], profile: [],
    waterDepth: null, waterText: "", surcharges: [], frontSoil: null, terrain: "", forces: [],
    bearing: { rows: [], e: null, eAlw: null, sigma: null, rd: null }, stem: null, stability: null,
    conditions: emptyConditions(), issues: [], scenario: "none", notes: "",
  }
}

/** Wyznacza wymiary ściany z punktów przekroju GEO5 (początek w prawym górnym punkcie, z w dół). */
export function deriveGeometry(points: Array<[number, number]>, area: number | null): Geometry {
  const g = emptyGeometry()
  g.points = points
  if (points.length < 4) return g
  const eps = 1e-6
  const xs = points.map(p => p[0])
  const zs = points.map(p => p[1])
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const topZ = Math.min(...zs)
  const maxZ = Math.max(...zs)
  // Spód stopy = najniższy punkt przy krawędzi palca; głębiej jest już odsadzka.
  const toeZs = points.filter(p => Math.abs(p[0] - minX) < eps).map(p => p[1])
  const footBottom = toeZs.length ? Math.max(...toeZs) : maxZ
  let footTop: number | null = Math.min(...toeZs)
  const top = points.filter(p => Math.abs(p[1] - topZ) < eps).map(p => p[0])
  g.stemTop = top.length > 1 ? Math.max(...top) - Math.min(...top) : null
  // Ujednolić początek i kierunek obiegu bez zmiany współrzędnych źródłowych.
  const start = points.findIndex(p => Math.abs(p[1] - topZ) < eps && Math.abs(p[0] - Math.max(...top)) < eps)
  const cycle = [...points.slice(start), ...points.slice(0, start)]
  if (cycle.length > 2 && Math.abs(cycle[1][1] - topZ) < eps) cycle.splice(1, cycle.length - 1, ...cycle.slice(1).reverse())
  // Przy braku palca przednia krawędź sięga aż do korony. Górę poziomej płyty wyznacza wtedy odcinek na pięcie.
  if (footTop <= topZ + eps) {
    const heelLevels = cycle.filter(([x, z], i) => {
      const [nextX, nextZ] = cycle[(i + 1) % cycle.length]
      return z > topZ + eps && z < footBottom - eps && Math.abs(nextZ - z) < eps &&
        nextX > x + eps && Math.abs(nextX - maxX) < eps
    })
    footTop = heelLevels.length === 1 ? heelLevels[0][1] : null
  }
  // Lico tylne: od punktu startowego w dół; lico przednie: od ostatniego punktu w górę.
  let back: [number, number] | undefined
  let front: [number, number] | undefined
  if (footTop != null) {
    for (let i = 1; i < cycle.length; i++) if (cycle[i][1] >= footTop - eps) { back = cycle[i]; break }
    for (let i = cycle.length - 1; i > 0; i--) if (cycle[i][1] >= footTop - eps) { front = cycle[i]; break }
  }
  if (back && front) {
    g.stemBottom = back[0] - front[0]
    g.heel = maxX - back[0]
    g.toe = front[0] - minX
  }
  g.baseWidth = maxX - minX
  g.height = footBottom - topZ
  g.totalDepth = maxZ - topZ
  g.footingThickness = footTop != null ? footBottom - footTop : null
  const deeper = points.filter(p => p[1] > footBottom + eps)
  if (deeper.length) {
    const dx = deeper.map(p => p[0])
    g.tooth = { width: Math.round((Math.max(...dx) - Math.min(...dx)) * 1000) / 1000, depth: Math.round((maxZ - footBottom) * 1000) / 1000, x: Math.min(...dx) }
  }
  g.area = area ?? shoelace(points)
  const r = (v: number | null) => (v == null ? null : Math.round(v * 1000) / 1000)
  for (const k of ["stemTop", "stemBottom", "heel", "toe", "baseWidth", "height", "totalDepth", "footingThickness", "area"] as const) g[k] = r(g[k])
  return g
}

function shoelace(pts: Array<[number, number]>) {
  let s = 0
  for (let i = 0; i < pts.length; i++) {
    const [x1, z1] = pts[i]
    const [x2, z2] = pts[(i + 1) % pts.length]
    s += x1 * z2 - x2 * z1
  }
  return Math.abs(s) / 2
}

type Section = "input" | "analysis" | "bearing" | "dimension" | "stability"

type Quantity = { value: number; source: SourceRef }
type PairKey = "obrot" | "przesuw" | "nosnosc"
interface PrintedResult {
  printed?: Quantity
  conflictingPrints?: { message: string; source: SourceRef }
}
function recordPrint(block: PrintedResult, value: number, source: SourceRef) {
  const prior = block.printed
  if (prior && prior.value !== value) {
    block.conflictingPrints ??= {
      message: `sprzeczne wartości wykorzystania w jednym przypadku: ${prior.value}% (str. ${prior.source.page}) i ${value}% (str. ${source.page})`,
      source,
    }
  }
  block.printed ??= { value, source }
}
interface Pair extends PrintedResult {
  key: PairKey
  label: string
  source: SourceRef
  res?: Quantity
  act?: Quantity
  direct?: Quantity
  verdict?: boolean | null
  problems: string[]
  unreadableSource?: SourceRef
}
const pairUnits = {
  obrot: { res: "Mres", act: "Movr", unit: "kNm/m" },
  przesuw: { res: "Hres", act: "Hact", unit: "kN/m" },
  nosnosc: { res: "Rd", act: "σ", unit: "kPa" },
} as const
const NUMBER_WITH_GROUPS = String.raw`[+-]?(?:\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)(?:[.,]\d+)?`
const quantityLine = new RegExp(`^\\s*(${NUMBER_WITH_GROUPS})\\s*([^\\s]+)\\s*$`)
const groupedPct = new RegExp(`^(?:Wykorzystanie|Utili[sz]ation)\\s*:?\\s*(${NUMBER_WITH_GROUPS})\\s*%\\s*$`, "i")
const safetyFactor = new RegExp(`(?:Współczynnik bezpieczeństwa|Factor of safety|Stopień stateczności|SF)\\s*(?:SF)?\\s*=\\s*(${NUMBER_WITH_GROUPS})\\s*[<>≥≤]=?\\s*(${NUMBER_WITH_GROUPS})`, "i")
const unitFactors: Record<string, Record<string, number>> = {
  "kN/m": { "kN/m": 1, "N/m": 0.001, "MN/m": 1000 },
  "kNm/m": { "kNm/m": 1, "Nm/m": 0.001, "MNm/m": 1000 },
  kPa: { kPa: 1, Pa: 0.001, MPa: 1000, "kN/m2": 1, "kN/m²": 1 },
  kN: { kN: 1, N: 0.001, MN: 1000 },
  kNm: { kNm: 1, Nm: 0.001, MNm: 1000 },
}

function readQuantity(text: string, unit: string, source: SourceRef): Quantity | null {
  const m = text.trim().replace(/[·⋅*]/g, "").replace(/^(.+)\s+\[([^\]]+)\]$/, "$1 $2").match(quantityLine)
  if (!m) return null
  const v = num(m[1])
  const factor = unitFactors[unit]?.[m[2]]
  return v != null && factor != null && Number.isFinite(v * factor) ? { value: v * factor, source } : null
}
const newPair = (key: PairKey, label: string, source: SourceRef): Pair => ({ key, label, source, problems: [] })
interface BearingBlock {
  source: SourceRef
  pair: Pair
  inputResistance?: Quantity
  eccentricity?: SourceRef
  e: number | null
  limit: number | null
  eVerdict?: boolean
  verdictSource?: SourceRef
  summary?: boolean
}
interface StemBlock extends StemCheck {
  label: string
  source: SourceRef
  bending?: SourceRef
  shear?: SourceRef
  shearDemand?: SourceRef
  reinforcementRatio?: SourceRef
  verdictSource?: SourceRef
  barCount?: string
  barDiameter?: string
  cover?: string
}
interface StabilBlock extends PrintedResult {
  label: string
  source: SourceRef
  result?: CheckCase
  fa: number | null
  fp: number | null
  ma: number | null
  mp: number | null
  maSource?: SourceRef
  mpSource?: SourceRef
  satisfied: boolean | null
}
function emptyStability(): StabilityResult {
  return { method: "", centerX: null, centerZ: null, radius: null, alpha1: null, alpha2: null, weight: null, combos: [] }
}
function idOf(key: ConditionKey, n: number) { return key + "/" + n }


/** Parser raportu GEO5 „Ściana kątowa” (PL, częściowo EN). */
export function parseReport(lines: Line[], fileName: string, pageCount: number): Run {
  const run = emptyRun(fileName, "pdf")
  run.pageCount = pageCount
  run.reviewVersion = REVIEW_VERSION
  // Stopki identyfikują fizyczne strony także wtedy, gdy numeracja analiz zaczyna się od nowa.
  const modulePages = new Map<string, Set<number>>()
  for (const line of lines) {
    const name = line.text.normalize("NFC").match(/\[GEO5\s*[-–]\s*([^|(\]]+)/i)?.[1].trim()
    if (!name) continue
    const pages = modulePages.get(name) ?? new Set<number>()
    pages.add(line.page)
    modulePages.set(name, pages)
  }
  if ([...modulePages.keys()].some(name => !/^(?:ściana kątowa|cantilever wall|stateczność zbocza|slope stability)$/i.test(name))) {
    const scope = [...modulePages].map(([name, pages]) => `${name} (str. ${[...pages].join(", ")})`).join("; ")
    run.issues = [{ level: "error", field: "reportModules", message: `PDF zawiera moduły: ${scope}. Wczytaj osobny raport ściany kątowej. Możesz dołączyć jej analizę stateczności zbocza.` }]
    return run
  }
  const failedRows: NonNullable<Run["failedDimensioningRows"]> = []
  run.failedDimensioningRows = failedRows
  const dimensioningVerdicts: NonNullable<Run["dimensioningVerdicts"]> = []
  run.dimensioningVerdicts = dimensioningVerdicts
  run.layerTables = readLayerTables(lines)
  const L = lines.filter(l => !isNoise(l.text))
  const issues: Issue[] = run.issues
  const c = run.conditions

  let section: Section = "input"
  let combo = ""
  let subTitle = ""
  let phase = ""
  let analysisScope = 0
  let stabCalculation = ""
  let dimTitle = ""
  let sectionLocation = ""
  let sectionEvidence: SourceRef[] = []
  let savedEvidence: SourceRef[] | undefined
  const dimensionCombos = new Map<string, Set<string>>()
  let analysisNo = ""
  let forceTable: ForceTable | null = null
  let soilBlock: Soil | null = null
  let soilsDone = false
  let lastSoilName = ""
  let pair: Pair | null = null
  let wallGroup: { label: string; source: SourceRef; checks: Set<ConditionKey> } | null = null
  let bearing: BearingBlock | null = null
  let stem: StemBlock | null = null
  let stemHeading: SourceRef | null = null
  let stab = emptyStability()
  let stabRow: StabilBlock | null = null
  let maxStem = -1, maxStab = -1, maxBearing = -1
  let forceWidth = 7
  const geomPts: Array<[number, number]> = []
  let inGeom = false
  const ribDefinitions: NonNullable<Run["ribs"]>[] = []
  let area: number | null = null
  let inProfile = false
  let inSurcharge = false
  let inSurchargeNames = false
  let columnBounds: number[] | undefined
  const loadNumbers = new Map<number, Surcharge>()
  const loadSources = new Map<Surcharge, SourceRef>()
  let inSoilTable = false
  let inBearingTable = false
  let partialGroup = ""
  const factorSeen = new Set<string>()
  const settingsSeen = new Set<string>()

  const label = (...parts: string[]) => parts.filter(Boolean).join(" · ") || "Sprawdzenie"
  function pushCase(key: ConditionKey, cs: CheckCase) {
    cs.id = idOf(key, c[key].cases.length + 1)
    c[key].cases.push(cs)
  }
  function recordVerdict(key: ConditionKey, v: boolean | null | undefined) {
    if (v != null) c[key].geo5Verdict = c[key].geo5Verdict === false ? false : v
  }
  function incomplete(key: ConditionKey, name: string, missing: string[], source: SourceRef) {
    const cond = c[key]
    ;(cond.incompleteCases ??= []).push({ label: name, missing, source })
    issues.push({ level: "error", field: key, source, message: `${CONDITIONS[key].name} · ${name} (str. ${source.page}). Do sprawdzenia: ${missing.join(", ")}.` })
  }
  function setQuantity(p: Pair, side: "act" | "res", q: Quantity | null) {
    const names = pairUnits[p.key]
    if (!q) { p.problems.push(`${names[side]}: liczba lub jednostka (oczekiwano ${names.unit})`); return }
    if (p[side] && p[side]!.value !== q.value) p.problems.push(`sprzeczne wartości ${names[side]}`)
    p[side] = q
  }
  function finishPair(p: Pair): CheckCase | null {
    if (p.conflictingPrints) {
      recordVerdict(p.key, p.verdict)
      incomplete(p.key, p.label, [p.conflictingPrints.message], p.conflictingPrints.source)
      return null
    }
    const names = pairUnits[p.key]
    const { res, act } = p
    const problems = [...p.problems]
    if (res && res.value <= 0) problems.push(`${names.res} musi być dodatnie`)
    if (act && act.value < 0) problems.push(`ujemna wartość ${names.act}`)
    // Sam wynik z raportu jest użyteczny. Przy urwanej parze nie ukrywamy brakującego składnika.
    const needsPair = !p.direct || !!res || !!act
    if (needsPair && !res) problems.push(names.res)
    if (needsPair && !act && !p.unreadableSource) problems.push(names.act)
    if (p.direct && p.direct.value < 0) problems.push("ujemne wykorzystanie")
    recordVerdict(p.key, p.verdict)
    if (problems.length) { incomplete(p.key, p.label, problems, p.unreadableSource ?? (res && res.value <= 0 ? res.source : p.source)); return null }
    const ratio = res && act ? act.value / res.value * 100 : null
    const reported = p.direct?.value
    if (ratio != null && reported != null && Math.abs(ratio - reported) > 0.11) {
      incomplete(p.key, p.label, [`niezgodność ilorazu (${ratio.toFixed(2)}%) i wyniku GEO5 (${reported}%)`], p.direct!.source)
      return null
    }
    const u = ratio ?? reported
    if (u == null || !Number.isFinite(u)) { incomplete(p.key, p.label, ["wykorzystanie"], p.source); return null }
    const source = res && act ? {
      page: res.source.page,
      text: [res.source, act.source].map(v => v.page === res.source.page ? v.text : `str. ${v.page}: ${v.text}`).join(" · "),
    } : p.direct!.source
    const cs: CheckCase = { label: p.label, utilization: u, resisting: res?.value, acting: act?.value, resistingLabel: names.res, actingLabel: names.act, unit: names.unit, actingSource: act?.source, resistingSource: res?.source, source, satisfied: p.verdict }
    if (p.key !== "nosnosc") cs.scopeId = "analysis/" + analysisScope
    pushCase(p.key, cs)
    return cs
  }
  function flushWall() {
    if (pair) finishPair(pair)
    pair = null
  }
  function flushWallGroup() {
    flushWall()
    if (wallGroup) {
      for (const key of ["obrot", "przesuw"] as const) if (!wallGroup.checks.has(key)) incomplete(key, wallGroup.label, ["sprawdzenie w tej kombinacji"], wallGroup.source)
      wallGroup = null
    }
  }
  function closeBearing() {
    if (!bearing) return
    const b = bearing
    if (b.eccentricity) {
      if (b.e == null || b.limit == null) incomplete("nosnosc", b.pair.label, [b.e == null ? "mimośród e" : "dopuszczalny mimośród ealw"], b.eccentricity)
      const numeric = b.e != null && b.limit != null ? Math.abs(b.e) <= b.limit : null
      const checks = c.nosnosc.extraChecks ??= []
      if (numeric != null) {
        checks.push({ label: `Mimośród |e| = ${Math.abs(b.e!)} · dopuszczalny ${b.limit}`, scopeLabel: b.pair.label, satisfied: numeric, source: b.eccentricity })
        if (!numeric) recordVerdict("nosnosc", false)
      }
      if (b.eVerdict != null) {
        checks.push({ label: "Sprawdzenie mimośrodu w GEO5", scopeLabel: b.pair.label, satisfied: b.eVerdict, source: b.verdictSource ?? b.eccentricity })
        recordVerdict("nosnosc", b.eVerdict)
      }
      if (numeric != null && b.eVerdict != null && numeric !== b.eVerdict) incomplete("nosnosc", b.pair.label, ["sprzeczny werdykt sprawdzenia mimośrodu"], b.eccentricity)
    }
    recordVerdict("nosnosc", b.summary)
    if (!b.pair.res && b.inputResistance && b.inputResistance.value <= 0) {
      recordVerdict("nosnosc", b.pair.verdict)
      incomplete("nosnosc", b.pair.label, ["R musi być dodatnie"], b.inputResistance.source)
      bearing = null
      return
    }
    const cs = finishPair(b.pair)
    if (cs && cs.utilization > maxBearing) {
      maxBearing = cs.utilization
      Object.assign(run.bearing, { sigma: cs.acting ?? null, rd: cs.resisting ?? null, e: b.e, eAlw: b.limit })
    }
    bearing = null
  }
  function startStem(sectionName: string, source: SourceRef) {
    stemHeading = null
    return { source, label: label(phase, dimTitle, subTitle, sectionName), section: sectionName || subTitle,
      reinforcement: "", asProv: null, asReq: null, width: null, height: null, rho: null, rhoMin: null,
      x: null, xMax: null, vRd: null, vEd: null, mRd: null, mEd: null, satisfied: null }
  }
  function closeStem() {
    if (!stem) return
    const s = stem
    if (!s.reinforcement && s.barCount && s.barDiameter) {
      s.reinforcement = `${s.barCount} profil ${s.barDiameter} mm` + (s.cover ? `, otulina ${s.cover} mm` : "")
    }
    const sectionValues: number[] = []
    const bendingOnly = /[-–]\s*MEd$/i.test(subTitle)
    const shearOnly = /[-–]\s*VEd$/i.test(subTitle)
    const horizontal = /poziome zbrojenie/i.test(subTitle)
    const reportedShear = !!s.shearDemand && !s.shear && s.vEd != null && s.verdictSource && s.satisfied != null
    const reportedReinforcement = horizontal && s.reinforcementRatio && s.verdictSource && s.satisfied != null
    for (const [mechanism, act, res, a, r, unit, source] of [
      ["zginanie", s.mEd, s.mRd, "M_Ed", "M_Rd", "kNm", s.bending],
      ["ścinanie", s.vEd, s.vRd, "V_Ed", "V_Rd", "kN", s.shear],
    ] as const) {
      const name = label(s.label, mechanism)
      if (mechanism === "ścinanie" && (bendingOnly || reportedShear)) continue
      if (mechanism === "zginanie" && (shearOnly || (reportedReinforcement && !s.bending))) continue
      if (act == null || res == null || res <= 0 || act < 0 || !source) {
        incomplete("trzon", name, [`poprawna para ${a}/${r} [${unit}]`], source ?? s.source)
        continue
      }
      const utilization = act / res * 100
      pushCase("trzon", { label: name, combinations: [...(dimensionCombos.get(subTitle) ?? [])], utilization, acting: act, resisting: res, actingLabel: a, resistingLabel: r, unit, source, actingSource: source, resistingSource: source })
      sectionValues.push(utilization)
      if (utilization > maxStem) { maxStem = utilization; run.stem = s }
    }
    // Werdykt przekroju obejmuje łącznie jego sprawdzenia.
    if ((reportedShear || reportedReinforcement) && s.verdictSource && s.satisfied != null) {
      const observations = [s.shearDemand, s.reinforcementRatio].filter((v): v is SourceRef => !!v)
      ;(c.trzon.reportedSections ??= []).push({ label: s.label, satisfied: s.satisfied, source: s.verdictSource, observations })
    }
    const expected = bendingOnly || shearOnly ? 1 : 2
    const knownFailure = sectionValues.some(u => u > 100) || (s.rho != null && s.rhoMin != null && s.rho < s.rhoMin)
    if (s.satisfied != null && ((knownFailure && s.satisfied) ||
        (!s.satisfied && sectionValues.length === expected && !knownFailure && !reportedReinforcement && !reportedShear))) {
      incomplete("trzon", s.label, ["rozbieżność między sprawdzeniami liczbowymi i werdyktem GEO5 dla przekroju"], s.verdictSource ?? s.source)
    }
    recordVerdict("trzon", s.satisfied)
    stem = null
  }
  function closeStabilityRow() {
    if (!stabRow) return
    const row = stabRow
    const cs = row.result
    recordVerdict("statecznosc", row.satisfied)
    if (row.conflictingPrints) {
      incomplete("statecznosc", row.label, [row.conflictingPrints.message], row.conflictingPrints.source)
    } else if (cs && Number.isFinite(cs.utilization) && cs.utilization >= 0) {
      cs.satisfied = row.satisfied
      if (cs.actingLabel === "M_a") {
        cs.acting = row.ma ?? undefined
        cs.resisting = row.mp ?? undefined
        cs.actingSource = row.maSource
        cs.resistingSource = row.mpSource
      }
      pushCase("statecznosc", cs)
      stab.combos.push({ label: row.label, fa: row.fa, fp: row.fp, ma: row.ma, mp: row.mp, utilization: cs.utilization, satisfied: row.satisfied })
      if (cs.utilization > maxStab) { maxStab = cs.utilization; run.stability = stab }
    } else incomplete("statecznosc", row.label, ["wykorzystanie lub współczynnik stateczności"], row.source)
    stabRow = null
  }
  function closeScope() {
    sectionLocation = ""
    sectionEvidence = []
    flushWallGroup()
    closeBearing()
    closeStem()
    if (stemHeading) incomplete("trzon", label(phase, dimTitle, subTitle), ["przekrój roboczy trzonu"], stemHeading)
    stemHeading = null
    closeStabilityRow()
    forceTable = null
    inBearingTable = false
  }

  for (let i = 0; i < L.length; i++) {
    const line = L[i]
    const { page, text } = line
    const src = { page, text }
    const t = text.normalize("NFC").replace(/[−–](?=\d)/g, "-")

    /* ── Metadane ── */
    let m: RegExpMatchArray | null
    if (!run.meta.task && (m = t.match(/^(?:Zadanie|Task|Project)\s*:\s*(.+)$/))) { run.meta.task = m[1].trim(); continue }
    if (!run.meta.author && (m = t.match(/^(?:Autor|Author)\s*:\s*(.+)$/))) { run.meta.author = m[1].trim(); continue }
    if (!run.meta.date && (m = t.match(/^(?:Data|Date)\s*:\s*(.+)$/))) { run.meta.date = m[1].trim(); continue }
    if (!run.meta.variant && (m = t.match(/^(?:Wariant|Variant)\s*:\s*(.+)$/))) { run.meta.variant = m[1].trim(); continue }

    /* ── Zmiana sekcji. Odczyt liczby nigdy nie wykracza poza jej blok. ── */
    if (/^(?:Analiza stateczności zbocza|Slope stability analysis)\s*$/i.test(t)) {
      closeScope(); section = "stability"; phase = ""; stabCalculation = ""; stab = emptyStability(); soilsDone = true; continue
    }
    if ((m = t.match(/^(?:Wyniki|Dane wejściowe|Results|Input data)\s*\((?:Faza budowy|Construction stage)\s*(\d+)\)/i))) {
      closeScope(); analysisScope++; phase = "Faza " + m[1]; stabCalculation = ""; stab = emptyStability(); analysisNo = ""; combo = ""; subTitle = ""
      if (section !== "stability") section = "input"
      continue
    }
    if ((m = t.match(/^(?:Analiza|Analysis|Weryfikacja|Verification)\s+(?:Nr\.?|No\.?)\s*(\d+)/i))) {
      closeScope(); analysisScope++; if (section === "stability") phase = ""; section = "analysis"; analysisNo = `Analiza ${m[1]}`; combo = ""; continue
    }
    if (/^(Nośność gruntu|Bearing capacity)$/i.test(t)) {
      closeScope(); section = "bearing"; combo = ""
      bearing = { source: src, pair: newPair("nosnosc", label(phase, analysisNo || "Nośność"), src), e: null, limit: null }
      continue
    }
    if ((m = t.match(/^(?:Wymiarowanie|Dimensioning)\s+(?:Nr\.?|No\.?)\s*(\d+)/i))) {
      closeScope(); dimensionCombos.clear(); if (section === "stability") phase = ""; section = "dimension"; dimTitle = `Wymiarowanie ${m[1]}`; combo = ""; subTitle = ""; continue
    }

    /* ── Dane wejściowe ── */
    if (section === "input") {
      if (/^(?:Żebra|Ribs)$/i.test(t)) {
        inGeom = false
        const typeLine = L[i + 1], spacingLine = L[i + 2]
        const type = typeLine?.text.match(/^(?:Rodzaj|Type)\s*:\s*(.+)$/i)?.[1]?.trim()
        if (type) {
          const ribs: NonNullable<Run["ribs"]> = { type, source: { page: typeLine.page, text: typeLine.text } }
          const spacing = spacingLine?.text.match(/^(?:Rozstaw|Spacing)\s+l\s*=\s*(\d+(?:[.,]\d+)?)\s*m$/i)
          const value = num(spacing?.[1])
          if (value != null && value > 0) ribs.spacing = { value, source: { page: spacingLine.page, text: spacingLine.text } }
          ribDefinitions.push(ribs)
        }
        continue
      }
      if (/^Geometria konstrukcji/i.test(t)) { run.geometrySource ??= src; inGeom = true; continue }
      if (inGeom) {
        if ((m = t.match(new RegExp(`^(\\d+)\\s+(${NUM})\\s+(${NUM})$`)))) { geomPts.push([num(m[2])!, num(m[3])!]); continue }
        if ((m = t.match(/Powierzchnia przekroju ściany\s*=\s*([\d.,]+)/i))) { area = num(m[1]); inGeom = false; continue }
        if (/^Podstawowe parametry|^Parametry gruntu/i.test(t)) inGeom = false
        else continue
      }
      if (/^Podstawowe parametry gruntów/i.test(t)) { inSoilTable = true; continue }
      if (inSoilTable) {
        if ((m = t.match(new RegExp(`^(\\d+)\\s+(.+?)\\s+((?:${NUM}\\s*){3,6})$`)))) {
          const v = nums(m[3])
          if (/[A-Za-ząćęłńóśźżĄĆĘŁŃÓŚŹŻ]/.test(m[2])) {
            const name = m[2].trim()
            if (!run.soils.find(s => s.name === name)) run.soils.push({ name, phi: v[0] ?? null, c: v[1] ?? null, gamma: v[2] ?? null, gammaSu: v[3] ?? null, delta: v[4] ?? null, gammaSat: null })
            continue
          }
        }
        if (/^W obliczeniach|^Parametry gruntu/i.test(t)) inSoilTable = false
        else if (/^Nr |^\[|^φ/.test(t)) continue
      }
      if (!soilsDone && /^Ciężar objętościowy\s*:/i.test(t)) {
        const name = L[i - 1]?.text.trim() ?? ""
        if (name && !/:/.test(name)) {
          lastSoilName = name
          soilBlock = run.soils.find(s => s.name === name) ?? null
          if (!soilBlock) { soilBlock = { name, phi: null, c: null, gamma: null, gammaSu: null, delta: null, gammaSat: null }; run.soils.push(soilBlock) }
          soilBlock.gamma = num(t.match(/=\s*(-?[\d.,]+)/)?.[1]) ?? soilBlock.gamma
        }
        continue
      }
      if (soilBlock && lastSoilName) {
        if ((m = t.match(/^Kąt tarcia wewnętrznego\s*:.*=\s*(-?[\d.,]+)/i))) { soilBlock.phi = num(m[1]); continue }
        if ((m = t.match(/^Spójność gruntu\s*:.*=\s*(-?[\d.,]+)/i))) { soilBlock.c = num(m[1]); continue }
        if ((m = t.match(/^Kąt tarcia konstrukcja-grunt\s*:.*=\s*(-?[\d.,]+)/i))) { soilBlock.delta = num(m[1]); continue }
        if ((m = t.match(/^Grunt\s*:\s*(\S+)/i))) { soilBlock.type = m[1]; continue }
        if ((m = t.match(/^Ciężar gruntu nawodn\.\s*:.*=\s*(-?[\d.,]+)/i))) { soilBlock.gammaSat = num(m[1]); continue }
      }
      if (/^Profil geologiczny/i.test(t)) { inProfile = true; soilBlock = null; continue }
      if (inProfile) {
        if ((m = t.match(/^(\d+)\s+([\d.,]+|-)\s+([\d.,]+)\s*\.\.\s*([\d.,]+|¥|∞|-)\s+(.+)$/))) {
          run.profile.push({ nr: Number(m[1]), thickness: num(m[2]), from: num(m[3])!, to: num(m[4]), soil: m[5].trim() })
          continue
        }
        if (/^Fundament|^Kształt terenu|^Wpływ wody/i.test(t)) inProfile = false
        else continue
      }
      if ((m = t.match(/^Teren za konstrukcją (.+)$/i))) { run.terrain = `Teren za konstrukcją ${m[1]}`; continue }
      if (/ZWG|wody|Bez wpływu wody/i.test(t) && /^(ZWG|Bez wpływu|Woda gruntowa|Brak wody)/i.test(t)) {
        run.waterText = run.waterText ? `${run.waterText} ${t}` : t
        if ((m = t.match(/ZWG za konstrukcją jest na głębokości\s*([\d.,]+)/i))) run.waterDepth = num(m[1])
        continue
      }
      if (/^Zdefiniowane obciążenie powierzchniowe|^Obciążenie naziomu/i.test(t)) {
        inSurcharge = true; inSurchargeNames = false; columnBounds = undefined; loadNumbers.clear(); continue
      }
      if (inSurcharge) {
        if (/Wart\.\s*1/i.test(t)) columnBounds = loadColumns(line)
        if ((m = t.match(/^(\d+)\s+(?:Tak|Nie)\s+(.*?)(stałe|zmienne|wyjątkowe|permanent|variable)\s*(.*)$/i))) {
          const cells = columnBounds ? loadCells(line, columnBounds, [L[i-1],L[i+1]]) : []
          const numberAt = (col: number) => new RegExp(`^${NUM}$`).test(cells[col]?.trim() ?? "") ? num(cells[col]) : null
          const s: Surcharge = { source: src, name: `Obciążenie ${m[1]}`, value: numberAt(0), value2: numberAt(1), x: numberAt(2),
            length: numberAt(3), action: m[3], depth: cells[4] ?? "" }
          loadSources.set(s, src)
          loadNumbers.set(Number(m[1]), s)
          run.surcharges.push(s)
          continue
        }
        if (/^(?:Nr\.?|Liczba)\s+Nazwa\b/i.test(t)) { inSurchargeNames = true; continue }
        if (inSurchargeNames && (m = t.match(/^(\d+)\s+(.+)$/))) {
          const s = loadNumbers.get(Number(m[1]))
          if (s) s.name = m[2].trim()
          continue
        }
        if (/^Odpór|^Ustawienia|^Analiza/i.test(t)) { inSurcharge = false; inSurchargeNames = false }
        else continue
      }
      if ((m = t.match(/^Grunt przed konstrukcją\s*-\s*(.+)$/i))) { run.frontSoil = { soil: m[1].trim(), h: run.frontSoil?.h ?? null }; continue }
      if ((m = t.match(/^Miąższość gruntu przed konstrukcją\s*h\s*=\s*([\d.,]+)/i))) { run.frontSoil = { soil: run.frontSoil?.soil ?? "", h: num(m[1]) }; continue }

      // Współczynniki częściowe
      if (/^Współczynniki częściowe do oddziaływań \(A\)/i.test(t)) { partialGroup = "Oddziaływania (A)"; continue }
      if (/^Współczynniki częściowe do parametrów gruntowych/i.test(t)) { partialGroup = "Parametry gruntowe (M)"; continue }
      if (/^Współczynniki częściowe do oddziaływań zmiennych/i.test(t)) { partialGroup = "Oddziaływania zmienne (ψ)"; continue }
      if (partialGroup && (m = t.match(/^(.+?)\s*:\s*(\S{1,4})\s*=\s*(.+)$/))) {
        const values = nums(m[3]).map(v => v.toFixed(2).replace(".", ","))
        const k = partialGroup + m[1]
        if (values.length && !factorSeen.has(k)) { factorSeen.add(k); run.partialFactors.push({ group: partialGroup, label: m[1].trim(), symbol: m[2], values }) }
        continue
      }
      // Materiały
      if ((m = t.match(/^Beton:\s*(.+)$/i))) { run.materials.push({ label: "Beton", value: m[1].trim() }); continue }
      if ((m = t.match(/^Zbrojenie podłużne:\s*(.+)$/i))) { run.materials.push({ label: "Stal zbrojeniowa", value: m[1].trim() }); continue }
      if ((m = t.match(/^(Wytrzymałość na ściskanie|Wytrzymałość na rozciąganie|Moduł sprężystości|Granica plastyczności)\s+(\S+)\s*=\s*([\d.,]+)\s*(\S+)/i))) { run.materials.push({ label: `${m[1]} ${m[2]}`, value: `${m[3]} ${m[4]}` }); continue }
      if ((m = t.match(/^Ciężar objętościowy\s+γ\s*=\s*([\d.,]+)\s*(\S+)/i))) { run.materials.push({ label: "Ciężar objętościowy konstrukcji", value: `${m[1]} ${m[2]}` }); continue }
      // Ustawienia (pary „etykieta : wartość”)
      if ((m = t.match(/^([A-ZŁŚŻŹĆ][^:=]{3,60}?)\s*:\s*(.+)$/)) && !/=/.test(t)) {
        const label = m[1].trim()
        if (!settingsSeen.has(label) && !(soilBlock && /^Stan naprężeń|^Wytrzymałość/.test(label))) { settingsSeen.add(label); run.settings.push({ label, value: m[2].trim() }) }
        continue
      }
      if (/^Standardowe\s*-|^Standard\s*-/i.test(t) && !settingsSeen.has("Ustawienia")) { settingsSeen.add("Ustawienia"); run.settings.unshift({ label: "Ustawienia", value: t }); continue }
    }

    /* ── Tabele sił. Liczbę kolumn określa nagłówek, także gdy nazwa zawiera cyfrę. ── */
    if ((m = t.match(/^(?:Wyznaczone siły oddziałujące na konstrukcję|Forces acting on construction)\s*[-–]\s*((?:kombinacja|combination)\s*\d+)/i))) {
      flushWallGroup()
      combo = m[1].replace(/^k/i, "K").replace(/^c/i, "C")
      const title = section === "dimension" ? label(dimTitle, subTitle) : analysisNo || "Analiza"
      if (section === "dimension") {
        const combos = dimensionCombos.get(subTitle) ?? new Set<string>()
        combos.add(combo)
        dimensionCombos.set(subTitle, combos)
      }
      forceTable = { title, combo, rows: [], page }; forceWidth = 7
      run.forces.push(forceTable)
      if (section === "analysis") wallGroup = { label: label(phase, analysisNo, combo), source: src, checks: new Set() }
      continue
    }
    if (forceTable) {
      if (/^(Nazwa|Name)\s/i.test(t)) {
        const extras = t.match(/\bWsp\.|\bCoeff\./gi)
        forceWidth = 4 + (extras?.length ?? 0)
        continue
      }
      if (/^\[kN/.test(t)) continue
      const cells = t.split(/\s+/)
      const numbers = cells.slice(-forceWidth)
      if (cells.length > forceWidth && numbers.every(n => new RegExp(`^${NUM}$`).test(n))) {
        const [fhor, zhor, fvert, xvert] = numbers.map(n => num(n)!)
        forceTable.rows.push({ name: cells.slice(0, -forceWidth).join(" "), fhor, zhor, fvert, xvert })
        continue
      }
      if (/^[\p{L}].*\s-?\d+[.,]\d+\s+[-\d]/u.test(t)) issues.push({ level: "warning", field: "forces", source: src, message: `Tabela sił · ${forceTable.combo}, str. ${page}: niepewny układ kolumn w wierszu „${t}”.` })
      forceTable = null
    }

    /* ── Obrót i przesuw ── */
    const wallHeader = t.match(/^(?:Sprawdzenie na (obrót|przesuw)|Check for (overturning|slip(?:ping)?|sliding))\b/i)
    if (wallHeader) {
      flushWall()
      const key = /obrót|overturn/i.test(wallHeader[0]) ? "obrot" : "przesuw"
      wallGroup?.checks.add(key)
      pair = newPair(key, label(phase, analysisNo, combo), src)
      continue
    }
    if (pair) {
      const names = pairUnits[pair.key]
      const val = t.match(/\b(Mres|Hres|Movr|Hact)\s*=\s*(.+)$/i)
      if (val) {
        const token = val[1].toLowerCase()
        if (token === names.res.toLowerCase() || token === names.act.toLowerCase()) {
          setQuantity(pair, token === names.res.toLowerCase() ? "res" : "act", readQuantity(val[2], names.unit, src))
        } else pair.problems.push(`nieoczekiwany symbol ${val[1]}`)
        continue
      }
      if ((m = t.match(groupedPct))) { recordPrint(pair, num(m[1])!, src); pair.direct = pair.printed; continue }
      if ((m = t.match(safetyFactor))) {
        const sf = num(m[1])!, required = num(m[2])!
        if (sf <= 0 || required <= 0) pair.problems.push("dodatni współczynnik bezpieczeństwa")
        else {
          // Wartość porównywana z celem SF różnym od 1 nie jest prostym ilorazem oddziaływań.
          pair.direct = { value: required / sf * 100, source: src }
          pair.res = undefined; pair.act = undefined
        }
        continue
      }
    }
    if (/^(Obrót|Overturning|Przesuw|Slip(?:ping)?|Sliding)\s*[-–]/i.test(t)) {
      const key = /^(?:Obrót|Overturning)/i.test(t) ? "obrot" : "przesuw"
      const v = verdictOf(t)
      if (pair?.key === key) { pair.verdict = v; flushWall() }
      else if (!wallGroup?.checks.has(key)) {
        wallGroup?.checks.add(key)
        incomplete(key, label(phase, analysisNo, combo), ["wartości przed werdyktem GEO5"], src)
      }
      recordVerdict(key, v)
      continue
    }

    /* ── Nośność podłoża i niezależny warunek mimośrodu ── */
    if (section === "bearing" && bearing) {
      const b = bearing
      if (/^Siły oddziałujące w środku podstawy/i.test(t)) { inBearingTable = true; continue }
      if (inBearingTable) {
        if ((m = t.match(new RegExp(`^(\\d+)\\s+(${NUM})\\s+(${NUM})\\s+(${NUM})\\s+(${NUM})\\s+(${NUM})$`)))) {
          run.bearing.rows.push({ nr: Number(m[1]), moment: num(m[2])!, normal: num(m[3])!, shear: num(m[4])!, eccentricity: num(m[5])!, stress: num(m[6])! } as BearingRow)
          continue
        }
        if (/^Nr|^\[|^Moment/.test(t)) continue
        inBearingTable = false
      }
      if (/^Sprawdzenie mimośrodu/i.test(t)) { b.eccentricity = src; continue }
      if ((m = t.match(/mimośród siły normalnej\s+e\s*=\s*([+-]?[\d.,]+)/i))) { b.e = num(m[1]); b.eccentricity = src; continue }
      if ((m = t.match(/dozwolony mimośród\s+ealw\s*=\s*([+-]?[\d.,]+)/i))) { b.limit = num(m[1]); b.eccentricity ??= src; continue }
      if (/^(?:(?:Max\.|Max|Maksymalne)\s+)?naprężenie w poziomie posadowienia\b|^Max\.? stress\b/i.test(t)) {
        const value = t.match(/\s[σs]\s*=\s*(.+)$/iu)
        const stress = value && readQuantity(value[1], "kPa", src)
        if (stress) setQuantity(b.pair, "act", stress)
        else {
          b.pair.unreadableSource = src
          b.pair.problems.push("rozpoznano wiersz naprężenia, ale nie odczytano wartości z jednostką")
        }
        continue
      }
      if ((m = t.match(/\bRd\s*=\s*(.+)$/i))) { setQuantity(b.pair, "res", readQuantity(m[1], "kPa", src)); continue }
      if ((m = t.match(/^Nośność gruntu pod fundamentem\s*:?\s*R\s*=\s*(.+)$/i))) {
        b.inputResistance = readQuantity(m[1], "kPa", src) ?? undefined
        continue
      }
      if ((m = t.match(groupedPct))) { recordPrint(b.pair, num(m[1])!, src); b.pair.direct = b.pair.printed; continue }
      const verdict = verdictOf(t)
      if (verdict != null) {
        if (/^Mimośród siły normalnej/i.test(t)) { b.eVerdict = verdict; b.eccentricity ??= src; b.verdictSource = src }
        else if (/^Nośność gruntu/i.test(t)) b.pair.verdict = verdict
        else if (/^Sprawdzenie ogólne.*nośnoś/i.test(t)) b.summary = verdict
      }
    }

    /* ── Wymiarowanie trzonu ── */
    if (section === "dimension") {
      if ((m = t.match(/przekroju roboczym\s+(.+)$/i)) || (m = t.match(/^Sprawdzenie ściany w przekroju\s+(.+)$/i))) {
        sectionLocation = m[1].trim()
        sectionEvidence = []
        closeStem()
        if (!subTitle && /^Sprawdzenie ściany w przekroju/i.test(t)) subTitle = "ściany"
        if (!(subTitle ? /^(?:trzon|ścian|stem|wall)/i.test(subTitle) : /trzon|ścian|stem|wall/i.test(t))) continue
        stem = startStem(m[1].trim(), src)
        continue
      }
      if ((/^Sprawdzenie\s+/i.test(t) && dimensioningRow(t)) || /^Analiza (?:przedniej|tylnej) odsadzki ściany$/i.test(t)) {
        sectionLocation = ""
        sectionEvidence = []
        closeStem()
        const next = t.replace(/^(?:Sprawdzenie|Analiza)\s+/i, "")
        const detailOfHeading = /\s+[-–]\s*[MV]Ed$/i.test(next) && next.replace(/\s+[-–]\s*[MV]Ed$/i, "") === subTitle
        if (stemHeading && next !== subTitle && !detailOfHeading) incomplete("trzon", label(phase, dimTitle, subTitle), ["przekrój roboczy trzonu"], stemHeading)
        subTitle = next
        stemHeading = /^(?:trzon|ścian)/i.test(next) ? src : null
        continue
      }
      if (/^Zbrojenie i wymiary przekroju/i.test(t)) sectionEvidence = []
      if (/^Przekrój\s+SPEŁNIA/i.test(t)) sectionEvidence = []
      if (/\b[MV]Rd\s*=|ρ\s*=|\bx\s*=|\bwk\s*=|^Zdefiniowana powierzchnia zbrojenia|^Wymagany przekrój zbrojenia|^Przekrój należy zazbroić strzemionami|^\d+\s+profil\b|^Szerokość przekroju\s*=/i.test(t)) {
        if (savedEvidence === sectionEvidence) sectionEvidence = []
        sectionEvidence.push(src)
      }
      if (/^Przekrój\s+(?:NIE\s+)?SPEŁNIA/i.test(t)) {
        const row = dimensioningRow(subTitle)
        const scope = label(phase, dimTitle)
        const satisfied = verdictOf(t)
        if (row && satisfied != null) dimensioningVerdicts.push({ scope, row, location: sectionLocation, satisfied, source: src })
        if (row && satisfied === false) {
          let failure = failedRows.find(item => item.scope === scope && item.row === row)
          if (!failure) {
            failure = { scope, row, source: src, sections: [] }
            failedRows.push(failure)
          }
          const sections = failure.sections!
          const previous = sections.at(-1)
          if (previous?.evidence === sectionEvidence) previous.verdicts.push(src)
          else sections.push({ location: sectionLocation, evidence: sectionEvidence, verdicts: [src] })
          savedEvidence = sectionEvidence
        }
      }
      if (!stem && stemHeading && (m = t.match(/^(Przednie|Tylne) zbrojenie nie jest wymagane\.?$/i))
          && subTitle.toLowerCase().includes(m[1].toLowerCase())) {
        const exemptions = c.trzon.unrequiredReinforcement ??= []
        exemptions.push({ label: label(phase, dimTitle, subTitle), source: src })
        stemHeading = null
        continue
      }
      if (!stem && stemHeading && (/poziome zbrojenie/i.test(subTitle) || /^trzonu ściany$/i.test(subTitle)) && /^Zbrojenie i wymiary przekroju/i.test(t)) {
        stem = startStem("", stemHeading)
      }
      if (stem) {
        if ((m = t.match(/^Średnica pręta\s*=\s*(\d+(?:[.,]\d+)?)\s*mm$/i))) { stem.barDiameter = m[1]; continue }
        if ((m = t.match(/^Liczba prętów\s*=\s*(\d+)$/i))) { stem.barCount = m[1]; continue }
        if ((m = t.match(/^Otulina zbrojenia\s*=\s*(\d+(?:[.,]\d+)?)\s*mm$/i))) { stem.cover = m[1]; continue }
        if ((m = t.match(/^(\d+\s+profil.+)$/i))) { stem.reinforcement = m[1]; continue }
        if ((m = t.match(/Zdefiniowana powierzchnia zbrojenia\s*=\s*([\d.,]+)/i))) { stem.asProv = num(m[1]); continue }
        if ((m = t.match(/Wymagany przekrój zbrojenia\s*=\s*([\d.,]+)/i))) { stem.asReq = num(m[1]); continue }
        if ((m = t.match(/Szerokość przekroju\s*=\s*([\d.,]+)/i))) { stem.width = num(m[1]); continue }
        if ((m = t.match(/Wysokość przekroju\s*=\s*([\d.,]+)/i))) { stem.height = num(m[1]); continue }
        if ((m = t.match(/(?:ρ|Stopień zbrojenia\s+r)\s*=\s*([\d.,]+)\s*%\s*[<>≤≥]\s*([\d.,]+)\s*%/i))) { stem.rho = num(m[1]); stem.rhoMin = num(m[2]); stem.reinforcementRatio = src; continue }
        if ((m = t.match(/\bx\s*=\s*([\d.,]+)\s*m\s*[<>≤≥]\s*([\d.,]+)\s*m\s*=\s*xmax/i))) { stem.x = num(m[1]); stem.xMax = num(m[2]); continue }
        if ((m = t.match(/\b([VM])Rd\s*=\s*(.+?)\s*[<>≤≥]=?\s*(.+?)\s*=\s*([VM])Ed\b/i))) {
          const bending = m[1].toUpperCase() === "M"
          const unit = bending ? "kNm" : "kN"
          const res = readQuantity(m[2], unit, src)
          const act = m[4].toUpperCase() === m[1].toUpperCase() ? readQuantity(m[3], unit, src) : null
          if (bending) { stem.mRd = res?.value ?? null; stem.mEd = act?.value ?? null; stem.bending = src }
          else { stem.vRd = res?.value ?? null; stem.vEd = act?.value ?? null; stem.shear = src }
          continue
        }
        if ((m = t.match(/\bVEd\s*=\s*([\d.,]+)\s*kN\s*$/i))) {
          stem.vEd = num(m[1]); stem.shearDemand = src; continue
        }
        if (/^Przekrój\s+(NIE\s+)?SPEŁNIA/i.test(t)) { stem.satisfied = verdictOf(t); stem.verdictSource = src; continue }
      }
    }

    /* ── Każda faza i powierzchnia zachowuje własne sprawdzenia stateczności. ── */
    if (section === "stability") {
      if ((m = t.match(/^(Obliczenie|Calculation)\s+(\d+)\s*$/i))) {
        closeStabilityRow(); stabCalculation = `Obliczenie ${m[2]}`; stab = emptyStability(); continue
      }
      if ((m = t.match(/^x\s*=\s*(-?[\d.,]+)\s*\[m\].*?α1\s*=\s*(-?[\d.,]+)/))) { stab.centerX = num(m[1]); stab.alpha1 = num(m[2]); continue }
      if ((m = t.match(/^z\s*=\s*(-?[\d.,]+)\s*\[m\].*?α2\s*=\s*(-?[\d.,]+)/))) { stab.centerZ = num(m[1]); stab.alpha2 = num(m[2]); continue }
      if ((m = t.match(/Promień\s*:\s*R\s*=\s*([\d.,]+)/i))) { stab.radius = num(m[1]); continue }
      if ((m = t.match(/Całkowity ciężar gruntu nad powierzchnią poślizgu:\s*([\d.,]+)/i))) { stab.weight = num(m[1]); continue }
      if ((m = t.match(/^(?:Analiza stateczności zbocza|Slope stability analysis)\s*\(([^)]+)\)/i))) {
        if (stabRow) closeStabilityRow()
        if (stab.combos.length && stab.method !== m[1]) stab = emptyStability()
        stab.method = m[1]; continue
      }
      if ((m = t.match(/^((?:Kombinacja|Combination)\s*\d+)$/i))) {
        // Nagłówki zestawów współczynników należą do danych wejściowych, nie do wyników.
        if (!stabCalculation && !stab.method) continue
        closeStabilityRow()
        stabRow = { label: label(phase, stabCalculation, stab.method, m[1]), source: src, fa: null, fp: null, ma: null, mp: null, satisfied: null }
        continue
      }
      if (!stabRow && (stabCalculation || stab.method) && (/\b(?:Fa|Fp|Ma|Mp)\s*=/.test(t) || groupedPct.test(t) || safetyFactor.test(t))) {
        stabRow = { label: label(phase, stabCalculation, stab.method), source: src, fa: null, fp: null, ma: null, mp: null, satisfied: null }
      }
      if (stabRow) {
        const row = stabRow
        if ((m = t.match(/\b(Fa|Fp|Ma|Mp)\s*=\s*(.+)$/))) {
          const fld = m[1].toLowerCase() as "fa" | "fp" | "ma" | "mp"
          const quantity = readQuantity(m[2], fld === "ma" || fld === "mp" ? "kNm/m" : "kN/m", src)
          row[fld] = quantity?.value ?? null
          if (fld === "ma") row.maSource = quantity?.source
          if (fld === "mp") row.mpSource = quantity?.source
          continue
        }
        if ((m = t.match(groupedPct))) {
          recordPrint(row, num(m[1])!, src)
          row.result = { label: row.label, utilization: num(m[1])!, actingLabel: "M_a", resistingLabel: "M_p", unit: "kNm/m", source: src }
          continue
        }
        if ((m = t.match(safetyFactor))) {
          const sf = num(m[1])!, req = num(m[2])!
          if (sf > 0 && req > 0) row.result = { label: row.label, utilization: req / sf * 100, actingLabel: "SF_req", resistingLabel: "SF", acting: req, resisting: sf, unit: "–", source: src }
          continue
        }
        if (/^Stateczność zbocza\s+(?:NIE\s+)?SPEŁNIA/i.test(t)) { row.satisfied = verdictOf(t); continue }
      }
    }

    // Program i wersja ze stopki
    if (!run.meta.program && (m = t.match(/^\[?GEO5\s*-\s*([^|(]+)/))) run.meta.program = `GEO5 – ${m[1].trim()}`
  }
  closeScope()

  // Stopka bywa odfiltrowana jako szum — odczytujemy ją z surowych linii.
  for (const l of lines) {
    const m = l.text.match(/\[GEO5\s*-\s*([^|(]+?)\s*(?:\(|\|).*?wersja\s+([\d.]+)/i)
    if (m) { run.meta.program = `GEO5 – ${m[1].trim()}`; run.meta.version = m[2]; break }
  }

  /* ── Geometria ── */
  const firstRibs = ribDefinitions[0]
  if (firstRibs && ribDefinitions.every(r => r.type.toLowerCase() === firstRibs.type.toLowerCase())) {
    run.ribs = { type: firstRibs.type, source: firstRibs.source }
    if (ribDefinitions.every(r => r.spacing?.value === firstRibs.spacing?.value)) run.ribs.spacing = firstRibs.spacing
  }
  run.geometry = deriveGeometry(geomPts, area)

  /* ── Wykorzystanie decydujące = maksimum z przypadków ── */
  for (const key of CONDITION_KEYS) {
    const cond = c[key]
    const valid = cond.cases.filter(x => Number.isFinite(x.utilization))
    markRepeatedCaseResults(run, key)
    if (!valid.length || valid.some(item => item.ambiguous) || cond.incompleteCases?.length || cond.reportedSections?.length) continue
    const top = valid.reduce((a, b) => (b.utilization > a.utilization ? b : a))
    cond.utilization = top.utilization
    cond.decisiveId = top.id
    cond.decisive = top.label
    cond.source = top.source
  }


  /* ── Walidacja odczytu (M4) ── */
  for (const [load, source] of loadSources) {
    const missing = [load.value == null && "q", load.x == null && "położenie x", load.length == null && "długość"].filter(Boolean)
    if (missing.length) issues.push({ level: "warning", field: "surcharges", source,
      message: `${load.name}, str. ${source.page} — ${missing.join(", ")} do sprawdzenia. Zweryfikuj kolumny obciążenia w PDF.` })
  }
  if (!/ściany kątowej|Ściana kątowa|cantilever wall/i.test(lines.map(l => l.text.normalize("NFC")).join(" "))) issues.push({ level: "warning", message: "Raport nie wygląda na raport GEO5 „Ściana kątowa”. Odczyt może być niepełny." })
  for (const key of CONDITION_KEYS) {
    if (c[key].utilization == null && !c[key].incompleteCases?.length && !c[key].reportedSections?.length) issues.push({ level: "error", field: key, message: `Nie odczytano wyniku: ${CONDITIONS[key].name}.` })
  }
  const analyses = new Set(run.forces.filter(f => /^Analiza/.test(f.title)).map(f => f.title))
  if (analyses.size > 1) issues.push({ level: "info", message: `Raport zawiera ${analyses.size} analizy — przyjęto najbardziej niekorzystne wyniki.` })
  if (!geomPts.length) issues.push({ level: "warning", field: "geometry", message: "Nie odczytano geometrii konstrukcji — wymiary można wpisać ręcznie." })
  run.issues = issues
  return run

}

export type { ProfileLayer }
