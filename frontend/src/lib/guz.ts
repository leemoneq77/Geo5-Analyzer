/**
 * Odczyt i zapis pliku źródłowego GEO5 „Ściana kątowa” (*.guz).
 *
 * Format nie jest dokumentowany przez producenta. Plik to strumień obiektów
 * (nazwy klas Delphi poprzedzone długością) z liczbami double little-endian.
 * Część obiektów (np. grunty) zapisuje właściwości jako TLV:
 *   u16 id · u16 wersja · u32 rozmiar · wartość
 * zakończone znacznikiem FF FF 00 00.
 *
 * Zasada bezpieczeństwa: program zmienia wyłącznie istniejące liczby double
 * w miejscu (te same bajty, ta sama długość pliku). Nie dodaje ani nie usuwa
 * obiektów, więc nie przesuwa żadnych przesunięć ani długości w strukturze.
 * Pole jest edytowalne tylko wtedy, gdy jego położenie w pliku jest jednoznaczne.
 */

export type GuzGroup = "geometria" | "grunty" | "woda" | "obciazenie" | "zbrojenie"
export type Confidence = "pewne" | "prawdopodobne"

export interface GuzField {
  id: string
  group: GuzGroup
  label: string
  unit: string
  value: number
  /** Miejsca w pliku (offset bajtu) zapisujące tę samą wielkość. */
  slots: number[]
  editable: boolean
  lockedReason?: string
  confidence: Confidence
  /** Gdzie sprawdzić wartość w GEO5 po otwarciu pliku. */
  geo5: string
  step: number
  min: number
  max: number
  integer?: boolean
  note?: string
}

export type Pt = [number, number]

export type DimKey = "h" | "stem" | "stemBottom" | "toe" | "heel" | "footing" | "toothW" | "toothD" | "toeEnd" | "heelEnd" | "baseWidth" | "height" | "totalDepth" | "footingTooth"

export const DIM_LABEL: Record<DimKey, string> = {
  h: "wysokość trzonu nad płytą", stem: "grubość trzonu (góra)", stemBottom: "grubość trzonu (dół)", toe: "odsadzka przednia (palec)",
  heel: "odsadzka tylna (pięta)", footing: "grubość płyty fundamentowej", toothW: "szerokość zęba", toothD: "głębokość zęba",
  toeEnd: "palec + trzon", heelEnd: "pięta + trzon", baseWidth: "szerokość podstawy", height: "wysokość do spodu płyty",
  totalDepth: "wysokość z zębem", footingTooth: "płyta + ząb",
}

/** Wymiary, które można zmieniać przez transformację wielokąta konstrukcji. */
export const EDITABLE_DIMS: DimKey[] = ["heel", "toe", "h", "stem", "footing", "toothW", "toothD"]

export interface WallShape {
  /** Wszystkie punkty wielokąta TJSPolygon z pliku (z duplikatami). */
  polygon: Pt[]
  polygonOffset: number
  /** Dodatkowe listy punktów konstrukcji (np. lico tylne). */
  lists: Array<{ offset: number; count: number }>
  /** Pojedyncze rzędne zapisane obok list (np. głębokość spodu). */
  scalars: Array<{ offset: number; axis: "z" }>
  params: number[]
  paramsOffset: number
  shapeType: number
  dims: Partial<Record<DimKey, number>>
  /** Dla każdego parametru kształtu: wymiary o tej samej wartości. */
  candidates: DimKey[][]
  /** Ustalone przypisanie parametr → wymiar (z pliku lub z kalibracji). */
  mapping: Array<DimKey | null>
  calibrated: boolean
}

export interface SoilRecord {
  name: string
  copies: number
  fields: string[]
}

export interface GuzProject {
  fileName: string
  size: number
  version: string
  program: string
  shape: WallShape | null
  soils: SoilRecord[]
  fields: GuzField[]
  warnings: string[]
}

export interface Patch {
  offset: number
  before: number
  after: number
  fieldId: string
  what: string
}

const EPS = 1e-6
const near = (a: number, b: number, eps = EPS) => Math.abs(a - b) < eps
const round = (v: number, d = 4) => Math.round(v * 10 ** d) / 10 ** d

class Bin {
  readonly view: DataView
  readonly bytes: Uint8Array
  constructor(bytes: Uint8Array) {
    this.bytes = bytes
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  }
  get size() { return this.bytes.length }
  f64(o: number) { return this.view.getFloat64(o, true) }
  u32(o: number) { return this.view.getUint32(o, true) }
  u16(o: number) { return this.view.getUint16(o, true) }
  u8(o: number) { return this.bytes[o] }
  ascii(o: number, n: number) { let s = ""; for (let i = 0; i < n; i++) s += String.fromCharCode(this.bytes[o + i]); return s }
  utf16(o: number, n: number) { let s = ""; for (let i = 0; i < n; i++) s += String.fromCharCode(this.u16(o + 2 * i)); return s }

  /** Pozycje końca nazwy klasy zapisanej jako u32 długość + ASCII. */
  classEnds(name: string, from = 0, to = this.size): number[] {
    const out: number[] = []
    const first = name.charCodeAt(0)
    for (let i = Math.max(4, from); i + name.length <= to; i++) {
      if (this.bytes[i] !== first || this.u32(i - 4) !== name.length) continue
      let ok = true
      for (let k = 1; k < name.length; k++) if (this.bytes[i + k] !== name.charCodeAt(k)) { ok = false; break }
      if (ok) out.push(i + name.length)
    }
    return out
  }
  classEnd(name: string, from = 0, to = this.size) { return this.classEnds(name, from, to)[0] ?? -1 }
}

const plausibleLength = (v: number) => Number.isFinite(v) && (v === 0 || (Math.abs(v) > 1e-6 && Math.abs(v) < 1000))

/* ─────────────────────────── geometria ściany ─────────────────────────── */

/** Usuwa kolejne duplikaty (GEO5 zapisuje kształt zawsze w 16 punktach, część się pokrywa). */
export function uniquePoints(points: Pt[]): Pt[] {
  const out: Pt[] = []
  for (const p of points) {
    const last = out[out.length - 1]
    if (!last || !near(last[0], p[0]) || !near(last[1], p[1])) out.push(p)
  }
  while (out.length > 1 && near(out[0][0], out[out.length - 1][0]) && near(out[0][1], out[out.length - 1][1])) out.pop()
  return out
}

/** Wymiary ściany z wielokąta (początek w prawym górnym punkcie trzonu, z w dół). */
export function wallDims(polygon: Pt[]): Partial<Record<DimKey, number>> {
  const pts = uniquePoints(polygon)
  if (pts.length < 4) return {}
  const xs = pts.map(p => p[0]), zs = pts.map(p => p[1])
  const minX = Math.min(...xs), maxX = Math.max(...xs), topZ = Math.min(...zs), maxZ = Math.max(...zs)
  const top = pts.filter(p => near(p[1], topZ)).map(p => p[0])
  const backX = Math.max(...top), frontTopX = Math.min(...top)
  const toeZs = pts.filter(p => near(p[0], minX)).map(p => p[1])
  const footTop = Math.min(...toeZs), footBottom = Math.max(...toeZs)
  // Lico przednie trzonu na poziomie góry płyty.
  const frontAtFoot = pts.filter(p => near(p[1], footTop) && p[0] > minX + EPS && p[0] <= backX + EPS).map(p => p[0])
  const frontBottomX = frontAtFoot.length ? Math.min(...frontAtFoot) : frontTopX
  const d: Partial<Record<DimKey, number>> = {}
  d.h = footTop - topZ
  d.stem = backX - frontTopX
  d.stemBottom = backX - frontBottomX
  d.toe = frontBottomX - minX
  d.heel = maxX - backX
  d.footing = footBottom - footTop
  d.toeEnd = backX - minX
  d.heelEnd = maxX - frontBottomX
  d.baseWidth = maxX - minX
  d.height = footBottom - topZ
  d.totalDepth = maxZ - topZ
  const deeper = pts.filter(p => p[1] > footBottom + EPS)
  if (deeper.length) {
    const dx = pts.filter(p => p[1] >= footBottom - EPS && (deeper.some(q => near(q[0], p[0])))).map(p => p[0])
    d.toothW = Math.max(...dx) - Math.min(...dx)
    d.toothD = maxZ - footBottom
    d.footingTooth = maxZ - footTop
  } else {
    d.toothW = 0
    d.toothD = 0
  }
  for (const k of Object.keys(d) as DimKey[]) d[k] = round(d[k]!, 6)
  return d
}

interface Frame { minX: number; maxX: number; backX: number; frontX: number; topZ: number; footTop: number; footBottom: number; maxZ: number; tooth: { x0: number; x1: number } | null }

function frame(polygon: Pt[]): Frame {
  const pts = uniquePoints(polygon)
  const xs = pts.map(p => p[0]), zs = pts.map(p => p[1])
  const minX = Math.min(...xs), maxX = Math.max(...xs), topZ = Math.min(...zs), maxZ = Math.max(...zs)
  const top = pts.filter(p => near(p[1], topZ)).map(p => p[0])
  const toeZs = pts.filter(p => near(p[0], minX)).map(p => p[1])
  const footTop = Math.min(...toeZs), footBottom = Math.max(...toeZs)
  const deeper = pts.filter(p => p[1] > footBottom + EPS).map(p => p[0])
  return { minX, maxX, backX: Math.max(...top), frontX: Math.min(...top), topZ, footTop, footBottom, maxZ,
    tooth: deeper.length ? { x0: Math.min(...deeper), x1: Math.max(...deeper) } : null }
}

type PointMap = (p: Pt) => Pt

/**
 * Zmiana jednego wymiaru jako przesunięcie grupy punktów. Wszystkie listy
 * punktów konstrukcji przechodzą przez tę samą funkcję, więc pozostają zgodne.
 */
function dimTransform(dim: DimKey, delta: number, polygon: Pt[]): PointMap | string {
  const f = frame(polygon)
  const toothAtHeel = f.tooth && near(f.tooth.x1, f.maxX)
  const toothAtToe = f.tooth && near(f.tooth.x0, f.minX)
  const rectStem = near(wallDims(polygon).stem ?? NaN, wallDims(polygon).stemBottom ?? NaN)
  switch (dim) {
    case "heel": {
      // Ząb przy końcu pięty przesuwa się razem z nią.
      const from = toothAtHeel ? f.tooth!.x0 : f.maxX
      if (f.tooth && !toothAtHeel && f.tooth.x1 > f.maxX + delta - EPS) return "Ząb leży w miejscu, które zostałoby obcięte przy skróceniu pięty."
      return ([x, z]) => [x >= from - EPS && x > f.backX + EPS ? x + delta : x, z]
    }
    case "toe": {
      if (toothAtToe) return "Ząb przy krawędzi palca — tej zmiany program nie przenosi automatycznie."
      return ([x, z]) => [near(x, f.minX) ? x - delta : x, z]
    }
    case "h":
      return ([x, z]) => [x, z >= f.footTop - EPS ? z + delta : z]
    case "footing":
      return ([x, z]) => [x, z >= f.footBottom - EPS ? z + delta : z]
    case "toothD":
      if (!f.tooth) return "Ten kształt nie ma zęba."
      return ([x, z]) => [x, near(z, f.maxZ) ? z + delta : z]
    case "toothW": {
      if (!f.tooth) return "Ten kształt nie ma zęba."
      if (!toothAtHeel) return "Ząb nie leży przy końcu pięty — zmianę szerokości wprowadź w GEO5."
      const x0 = f.tooth.x0
      return ([x, z]) => [near(x, x0) && z >= f.footBottom - EPS ? x - delta : x, z]
    }
    case "stem": {
      if (!rectStem) return "Trzon ma pochylone lico — zmień jego grubość w GEO5."
      // Lico przednie i cały palec przesuwają się do przodu, długość palca bez zmian.
      return ([x, z]) => [x <= f.frontX + EPS ? x - delta : x, z]
    }
    default:
      return "Tego wymiaru program nie zmienia."
  }
}

/** Nowy wielokąt po zmianie wymiarów (kolejność: najpierw wymiary pionowe, potem poziome). */
export function transformPolygon(polygon: Pt[], target: Partial<Record<DimKey, number>>): { polygon: Pt[]; map: PointMap } | { error: string } {
  let pts = polygon.map(p => [...p] as Pt)
  const maps: PointMap[] = []
  for (const dim of ["h", "footing", "toothD", "stem", "toothW", "heel", "toe"] as DimKey[]) {
    const want = target[dim]
    if (want == null) continue
    const have = wallDims(pts)[dim]
    if (have == null) return { error: `Nie odczytano wymiaru: ${DIM_LABEL[dim]}.` }
    const delta = round(want - have, 9)
    if (near(delta, 0)) continue
    const t = dimTransform(dim, delta, pts)
    if (typeof t === "string") return { error: t }
    pts = pts.map(t)
    maps.push(t)
    const got = wallDims(pts)[dim]
    if (got == null || !near(got, want, 1e-6)) return { error: `Zmiana „${DIM_LABEL[dim]}” nie daje oczekiwanego kształtu.` }
  }
  return { polygon: pts, map: p => maps.reduce((q, m) => m(q), p) }
}

function candidatesFor(params: number[], dims: Partial<Record<DimKey, number>>): DimKey[][] {
  return params.map(p => (Object.keys(dims) as DimKey[]).filter(k => dims[k] != null && near(dims[k]!, p, 1e-6)))
}

/** Parametr jest przypisany, gdy wartością pasuje do dokładnie jednego wymiaru. */
function inferMapping(candidates: DimKey[][]): Array<DimKey | null> {
  return candidates.map(c => (c.length === 1 ? c[0] : null))
}

/** Klucz kalibracji: ten sam typ kształtu i liczba parametrów. */
export const shapeKey = (s: Pick<WallShape, "shapeType" | "params">) => `shape-${s.shapeType}-${s.params.length}`

/**
 * Sprawdza, czy po zmianie wymiarów każdy parametr kształtu ma jednoznaczną nową wartość.
 * Zwraca nowe parametry albo listę niejednoznaczności.
 */
export function deriveParams(shape: WallShape, newPolygon: Pt[]): { params: number[] } | { error: string } {
  const after = wallDims(newPolygon)
  const params = [...shape.params]
  const problems: string[] = []
  shape.params.forEach((p, i) => {
    const mapped = shape.mapping[i]
    if (mapped) { params[i] = after[mapped] ?? p; return }
    const cands = shape.candidates[i]
    if (!cands.length) return
    const values = new Set(cands.map(k => round(after[k] ?? NaN, 6)))
    if (values.size === 1) { params[i] = [...values][0]; return }
    problems.push(`${String(p).replace(".", ",")} m (${[...new Set(cands.map(k => DIM_LABEL[k]))].join(", ")})`)
  })
  return problems.length
    ? { error: "Kilka wymiarów ma w tym pliku tę samą wartość: " + [...new Set(problems)].join("; ") + ". Nie wiadomo, który parametr kształtu GEO5 je przechowuje." }
    : { params }
}

function readPointList(b: Bin, nameEnd: number) {
  const count = b.u32(nameEnd + 8)
  const offset = nameEnd + 24
  if (count > 1000 || offset + count * 16 > b.size) return null
  return { offset, count }
}

function readShape(b: Bin, warnings: string[], calibration: Record<string, Array<DimKey | null>>): WallShape | null {
  const kons = b.classEnd("TTLKonstrukce")
  if (kons < 0) { warnings.push("Nie znaleziono obiektu konstrukcji (TTLKonstrukce)."); return null }
  const regionEnd = b.classEnd("TTLSpoctenaSilaList", kons)
  const polyEnd = b.classEnd("TJSPolygon", kons, regionEnd)
  const poly = polyEnd > 0 ? readPointList(b, polyEnd) : null
  if (!poly || poly.count < 4) { warnings.push("Nie odczytano wielokąta konstrukcji."); return null }
  const polygon: Pt[] = []
  for (let i = 0; i < poly.count; i++) polygon.push([b.f64(poly.offset + 16 * i), b.f64(poly.offset + 16 * i + 8)])
  if (!polygon.every(p => plausibleLength(p[0]) && plausibleLength(p[1]))) { warnings.push("Współrzędne konstrukcji mają nieoczekiwany format."); return null }

  const lists: WallShape["lists"] = []
  const scalars: WallShape["scalars"] = []
  for (const end of b.classEnds("TXYPtList", polyEnd, regionEnd)) {
    const l = readPointList(b, end)
    if (!l || !l.count) continue
    lists.push(l)
    const after = l.offset + l.count * 16
    // Za listą lica GEO5 zapisuje rzędną spodu konstrukcji (u32 0 + double).
    if (after + 12 <= regionEnd && b.u32(after) === 0 && plausibleLength(b.f64(after + 4))) {
      const z = b.f64(after + 4)
      if (polygon.some(p => near(p[1], z))) scalars.push({ offset: after + 4, axis: "z" })
    }
  }

  const dims = wallDims(polygon)
  // Blok parametrów kształtu: FF FF FF FF 02 00 00 00 01 <typ> 00, potem liczby double.
  let paramsOffset = -1, shapeType = -1
  const from = Math.max(b.classEnd("TTLZasyp"), regionEnd)
  for (let i = from; i > 0 && i + 11 < b.size; i++) {
    if (b.u32(i) !== 0xffffffff || b.u32(i + 4) !== 2 || b.u8(i + 8) !== 1 || b.u8(i + 10) !== 0) continue
    const start = i + 11
    if (!near(b.f64(start + 24), dims.h ?? NaN) && !near(b.f64(start), dims.stem ?? NaN)) continue
    paramsOffset = start; shapeType = b.u8(i + 9); break
  }
  const params: number[] = []
  if (paramsOffset > 0) {
    for (let o = paramsOffset; o + 8 <= b.size && params.length < 40; o += 8) {
      const v = b.f64(o)
      if (!plausibleLength(v)) break
      params.push(v)
    }
  } else warnings.push("Nie znaleziono bloku wymiarów kształtu ściany — geometria tylko do odczytu.")

  const candidates = candidatesFor(params, dims)
  let mapping = inferMapping(candidates)
  let calibrated = false
  const key = shapeKey({ shapeType, params })
  const known = calibration[key]
  if (known && known.length === params.length && known.every((k, i) => !k || near(dims[k] ?? NaN, params[i], 1e-6))) {
    mapping = known.map((k, i) => k ?? mapping[i])
    calibrated = true
  }
  return { polygon, polygonOffset: poly.offset, lists, scalars, params, paramsOffset, shapeType, dims, candidates, mapping, calibrated }
}

/* ─────────────────────────── grunty (TLV) ─────────────────────────── */

interface Tlv { id: number; offset: number; size: number }

function walkTlv(b: Bin, start: number): Tlv[] | null {
  const out: Tlv[] = []
  let o = start
  while (o + 8 <= b.size && out.length < 600) {
    const id = b.u16(o), ver = b.u16(o + 2)
    // Koniec listy właściwości: id = FFFF (kolejne 2 bajty bywają różne).
    if (id === 0xffff) return out
    const size = b.u32(o + 4)
    if (ver === 0 || ver > 20 || size > 65536 || o + 8 + size > b.size) return null
    out.push({ id, offset: o + 8, size })
    o += 8 + size
  }
  return null
}

const SOIL_PROPS: Array<{ key: string; label: string; unit: string; ids: number[]; step: number; min: number; max: number }> = [
  { key: "gamma", label: "ciężar objętościowy γ", unit: "kN/m³", ids: [5], step: 0.5, min: 5, max: 30 },
  { key: "phi", label: "kąt tarcia wewnętrznego φef", unit: "°", ids: [9, 0x68, 0x95], step: 0.5, min: 0, max: 50 },
  { key: "c", label: "spójność cef", unit: "kPa", ids: [0x0a, 0x67], step: 1, min: 0, max: 200 },
  { key: "delta", label: "kąt tarcia konstrukcja–grunt δ", unit: "°", ids: [0x0b, 0x92], step: 0.5, min: 0, max: 45 },
  { key: "gammaSat", label: "ciężar gruntu nawodnionego γsat", unit: "kN/m³", ids: [0x1d], step: 0.5, min: 5, max: 30 },
]

function readSoils(b: Bin): { fields: GuzField[]; soils: SoilRecord[] } {
  // Każda kopia gruntu zaczyna się od właściwości 0 = nazwa (UTF-16).
  const groups = new Map<string, Map<number, number[]>>()
  const copies = new Map<string, number>()
  for (let o = 0; o + 12 < b.size; o++) {
    if (b.u16(o) !== 0 || b.u16(o + 2) !== 1 || b.u8(o + 8) !== 1) continue
    const len = b.u8(o + 9)
    if (!len || b.u32(o + 4) !== 2 + 2 * len) continue
    const chain = walkTlv(b, o)
    if (!chain || !chain.some(t => t.id === 5) || !chain.some(t => t.id === 9)) continue
    // Pomijamy „Materiał konstrukcji” (bryła sztywna w danych stateczności).
    const style = chain.find(t => t.id === 1)
    if (style && style.size > 2 && b.utf16(style.offset + 2, b.u8(style.offset + 1)).includes("RIGID")) continue
    const name = b.utf16(o + 10, len)
    const props = groups.get(name) ?? new Map<number, number[]>()
    for (const t of chain) if (t.size === 8) props.set(t.id, [...(props.get(t.id) ?? []), t.offset])
    groups.set(name, props)
    copies.set(name, (copies.get(name) ?? 0) + 1)
  }
  const fields: GuzField[] = []
  const soils: SoilRecord[] = []
  let n = 0
  for (const [name, props] of groups) {
    n++
    const short = name.split(" - ")[0].trim() || `grunt ${n}`
    const rec: SoilRecord = { name, copies: copies.get(name) ?? 1, fields: [] }
    for (const p of SOIL_PROPS) {
      const main = props.get(p.ids[0])
      if (!main?.length) continue
      const value = b.f64(main[0])
      // Kopie pomocnicze (inne modele gruntu) zmieniamy tylko wtedy, gdy mają tę samą wartość.
      const slots = p.ids.flatMap(id => props.get(id) ?? []).filter(o => near(b.f64(o), value))
      const id = `soil.${n}.${p.key}`
      rec.fields.push(id)
      fields.push({ id, group: "grunty", label: `${short}: ${p.label}`, unit: p.unit, value: round(value, 6), slots, editable: true,
        confidence: "pewne", geo5: "Tryby → Grunty → " + short + " → Edytuj", step: p.step, min: p.min, max: p.max,
        note: rec.copies > 1 ? `Zmieniane we wszystkich ${rec.copies} kopiach gruntu w pliku (ściana i dane stateczności).` : undefined })
    }
    soils.push(rec)
  }
  return { fields, soils }
}

/* ─────────────────────────── woda, obciążenie, zbrojenie ─────────────────────────── */

function readWater(b: Bin): GuzField[] {
  return b.classEnds("TTLVoda").flatMap((end, i, all) => {
    const o = end + 16
    const v = b.f64(o)
    if (!(v >= 0 && v < 100) || b.u32(end + 12) > 20) return []
    return [{ id: `water.${i + 1}`, group: "woda" as const, label: `Głębokość ZWG za konstrukcją${all.length > 1 ? ` (faza ${i + 1})` : ""}`, unit: "m",
      value: round(v, 6), slots: [o], editable: true, confidence: "prawdopodobne" as const, geo5: "Tryby → Woda → ZWG za konstrukcją (h₁)",
      step: 0.1, min: 0, max: 50, note: "Woda w danych stateczności odświeży się po ponownym uruchomieniu „Stateczność” w GEO5." }]
  })
}

function readSurcharges(b: Bin): GuzField[] {
  return b.classEnds("TGEPritizeni").flatMap((end, i) => {
    let o = end + 8
    if (b.u8(o) !== 1) return []
    const len = b.u8(o + 1)
    const name = b.utf16(o + 2, len)
    o += 2 + 2 * len + 6
    const q = b.f64(o)
    if (!(q >= 0 && q < 5000)) return []
    return [{ id: `surcharge.${i + 1}`, group: "obciazenie" as const, label: `Obciążenie naziomu „${name || i + 1}” — wartość q`, unit: "kN/m²",
      value: round(q, 6), slots: [o], editable: true, confidence: "prawdopodobne" as const, geo5: "Tryby → Obciążenie → Edytuj → Wartość",
      step: 1, min: 0, max: 500 }]
  })
}

const BAR_DIAMETERS = [6, 8, 10, 12, 14, 16, 18, 20, 22, 25, 28, 32, 36, 40]

function readRebars(b: Bin, reported?: { count: number; dia: number; cover: number }): GuzField[] {
  const dim = b.classEnd("TUZedDimenzaceList")
  if (dim < 0) return []
  const end = b.classEnd("TDoubleList", dim)
  const recs: number[] = []
  for (let o = dim; o + 32 <= (end > 0 ? end : b.size); o++) {
    const c = b.f64(o), n = b.f64(o + 8), d = b.f64(o + 16)
    if (c >= 10 && c <= 100 && Number.isInteger(n) && n >= 1 && n <= 60 && BAR_DIAMETERS.includes(d) && b.f64(o + 24) === 0) {
      recs.push(o); o += 33
    }
  }
  if (recs.length < 2 || recs.some((o, i) => i && o - recs[i - 1] !== 34)) return []
  const sig = (o: number) => `${b.f64(o)}|${b.f64(o + 8)}|${b.f64(o + 16)}`
  const counts = new Map<string, number>()
  for (const o of recs) counts.set(sig(o), (counts.get(sig(o)) ?? 0) + 1)
  const common = [...counts.entries()].sort((x, y) => y[1] - x[1])[0][0]
  return recs.flatMap((o, i) => {
    if (sig(o) === common && recs.length > 2) return []
    const matches = reported && near(b.f64(o + 8), reported.count) && near(b.f64(o + 16), reported.dia)
    const where = matches ? "trzon (zgodne z raportem)" : `pozycja ${i + 1} z ${recs.length}`
    const base = { group: "zbrojenie" as const, editable: true, confidence: (matches ? "pewne" : "prawdopodobne") as Confidence,
      geo5: "Tryby → Wymiarowanie → wiersz sprawdzenia → Zbrojenie" }
    return [
      { ...base, id: `rebar.${i + 1}.count`, label: `Zbrojenie ${where}: liczba prętów na 1 m`, unit: "szt.", value: b.f64(o + 8), slots: [o + 8], step: 1, min: 2, max: 40, integer: true },
      { ...base, id: `rebar.${i + 1}.dia`, label: `Zbrojenie ${where}: średnica pręta`, unit: "mm", value: b.f64(o + 16), slots: [o + 16], step: 2, min: 6, max: 40, integer: true,
        note: "Dozwolone średnice: " + BAR_DIAMETERS.join(", ") + " mm." },
      { ...base, id: `rebar.${i + 1}.cover`, label: `Zbrojenie ${where}: otulina`, unit: "mm", value: b.f64(o), slots: [o], step: 5, min: 15, max: 100 },
    ]
  })
}

/* ─────────────────────────── API ─────────────────────────── */

export interface ParseOptions {
  calibration?: Record<string, Array<DimKey | null>>
  /** Zbrojenie trzonu odczytane z raportu (pomaga nazwać właściwy rekord). */
  reportedRebar?: { count: number; dia: number; cover: number }
}

export function isGuz(bytes: Uint8Array) {
  const head = "FINE DATA FILE"
  for (let i = 0; i < head.length; i++) if (bytes[i] !== head.charCodeAt(i)) return false
  return true
}

const GEOMETRY_FIELDS: Array<{ dim: DimKey; label: string; geo5: string; min: number; max: number }> = [
  { dim: "heel", label: "Pięta — wysięg za trzonem", geo5: "Tryby → Geometria → wymiar pięty (v₂ / x₂)", min: 0, max: 10 },
  { dim: "toe", label: "Palec — wysięg przed trzonem", geo5: "Tryby → Geometria → wymiar palca (v₁ / x₁)", min: 0, max: 5 },
  { dim: "stem", label: "Grubość trzonu", geo5: "Tryby → Geometria → szerokość trzonu (b)", min: 0.15, max: 2 },
  { dim: "footing", label: "Grubość płyty fundamentowej", geo5: "Tryby → Geometria → grubość płyty (d)", min: 0.2, max: 2 },
  { dim: "toothW", label: "Ząb — szerokość", geo5: "Tryby → Geometria → wymiary zęba", min: 0.1, max: 3 },
  { dim: "toothD", label: "Ząb — głębokość", geo5: "Tryby → Geometria → wymiary zęba", min: 0.1, max: 3 },
  { dim: "h", label: "Wysokość trzonu nad płytą", geo5: "Tryby → Geometria → wysokość (h)", min: 0.5, max: 15 },
]

export function parseGuz(bytes: Uint8Array, fileName: string, opts: ParseOptions = {}): GuzProject {
  const b = new Bin(bytes)
  if (!isGuz(bytes)) throw new Error("To nie jest plik danych GEO5 (brak nagłówka „FINE DATA FILE”).")
  const warnings: string[] = []
  let version = ""
  const text = b.ascii(0, Math.min(400, b.size))
  const m = text.match(/>>> ([^<]+)<<</)
  if (m) version = m[1].trim()
  const program = b.classEnd("TUZedBase") > 0 ? "Ściana kątowa" : "inny program GEO5"
  if (program !== "Ściana kątowa") warnings.push("Plik nie pochodzi z programu GEO5 „Ściana kątowa”. Obsługa może być niepełna.")

  const shape = readShape(b, warnings, opts.calibration ?? {})
  const fields: GuzField[] = []
  if (shape) {
    for (const g of GEOMETRY_FIELDS) {
      const value = shape.dims[g.dim]
      if (value == null || ((g.dim === "toothW" || g.dim === "toothD") && !value)) continue
      const probe = transformPolygon(shape.polygon, { [g.dim]: round(value + 0.05, 6) })
      let lockedReason: string | undefined
      if ("error" in probe) lockedReason = probe.error
      else if (shape.paramsOffset < 0) lockedReason = "Nie znaleziono bloku wymiarów kształtu w pliku."
      else {
        const p = deriveParams(shape, probe.polygon)
        if ("error" in p) lockedReason = p.error + " Wykonaj kalibrację (instrukcja obok), aby odblokować ten wymiar."
      }
      const paramIdx = shape.mapping.indexOf(g.dim)
      fields.push({ id: `geom.${g.dim}`, group: "geometria", label: g.label, unit: "m", value, slots: [], editable: !lockedReason, lockedReason,
        confidence: shape.calibrated || paramIdx >= 0 ? "pewne" : "prawdopodobne", geo5: g.geo5, step: 0.05, min: g.min, max: g.max,
        note: "Zmienia wymiar w bloku kształtu i punkty wielokąta konstrukcji (wszystkie kopie w obiekcie konstrukcji)." })
    }
  }
  fields.push(...readWater(b), ...readSurcharges(b))
  const soils = readSoils(b)
  fields.push(...soils.fields, ...readRebars(b, opts.reportedRebar))
  return { fileName, size: bytes.length, version, program, shape, soils: soils.soils, fields, warnings }
}

/** Tworzy nową treść pliku z podmienionymi wartościami. Plik źródłowy pozostaje bez zmian. */
export function applyChanges(bytes: Uint8Array, project: GuzProject, values: Record<string, number>): { bytes: Uint8Array; patches: Patch[] } | { error: string } {
  const out = new Uint8Array(bytes)
  const view = new DataView(out.buffer)
  const patches: Patch[] = []
  const write = (offset: number, after: number, fieldId: string, what: string) => {
    const before = view.getFloat64(offset, true)
    // Usuwa szum zmiennoprzecinkowy (np. 1,2999999999999998 + 0,3).
    after = Math.round(after * 1e9) / 1e9
    if (Object.is(before, after)) return
    view.setFloat64(offset, after, true)
    patches.push({ offset, before, after, fieldId, what })
  }
  const byId = new Map(project.fields.map(f => [f.id, f]))
  const dimTarget: Partial<Record<DimKey, number>> = {}
  for (const [id, v] of Object.entries(values)) {
    const f = byId.get(id)
    if (!f) return { error: `Pole ${id} nie istnieje w tym pliku.` }
    if (near(v, f.value, 1e-9)) continue
    if (!f.editable) return { error: `Pole „${f.label}” jest zablokowane: ${f.lockedReason ?? ""}` }
    if (!Number.isFinite(v) || v < f.min - EPS || v > f.max + EPS) return { error: `„${f.label}”: wartość ${v} poza zakresem ${f.min}–${f.max} ${f.unit}.` }
    if (f.integer && !Number.isInteger(v)) return { error: `„${f.label}” musi być liczbą całkowitą.` }
    if (id.endsWith(".dia") && !BAR_DIAMETERS.includes(v)) return { error: `Średnica ${v} mm nie jest typowa. Wybierz: ${BAR_DIAMETERS.join(", ")} mm.` }
    if (f.group === "geometria") dimTarget[id.slice(5) as DimKey] = v
    else for (const o of f.slots) write(o, v, id, f.label)
  }
  if (Object.keys(dimTarget).length) {
    const shape = project.shape!
    const t = transformPolygon(shape.polygon, dimTarget)
    if ("error" in t) return { error: t.error }
    const p = deriveParams(shape, t.polygon)
    if ("error" in p) return { error: p.error }
    const fid = "geom." + Object.keys(dimTarget).join("+")
    t.polygon.forEach(([x, z], i) => {
      write(shape.polygonOffset + 16 * i, x, fid, `wielokąt konstrukcji, punkt ${i + 1} — x`)
      write(shape.polygonOffset + 16 * i + 8, z, fid, `wielokąt konstrukcji, punkt ${i + 1} — z`)
    })
    for (const l of shape.lists) for (let i = 0; i < l.count; i++) {
      const o = l.offset + 16 * i
      const [x, z] = t.map([view.getFloat64(o, true), view.getFloat64(o + 8, true)])
      write(o, x, fid, `lista punktów konstrukcji, punkt ${i + 1} — x`)
      write(o + 8, z, fid, `lista punktów konstrukcji, punkt ${i + 1} — z`)
    }
    for (const s of shape.scalars) write(s.offset, t.map([0, view.getFloat64(s.offset, true)])[1], fid, "rzędna spodu konstrukcji")
    p.params.forEach((v, i) => write(shape.paramsOffset + 8 * i, v, fid, `parametr kształtu nr ${i + 1}${shape.mapping[i] ? ` (${DIM_LABEL[shape.mapping[i]!]})` : ""}`))
  }
  return { bytes: out, patches }
}

/** Kontrola zapisu: długość bez zmian, zmienione tylko zgłoszone bajty, nowe wartości odczytane ponownie. */
export function verifyWritten(original: Uint8Array, written: Uint8Array, patches: Patch[], values: Record<string, number>, opts: ParseOptions = {}): string[] {
  const problems: string[] = []
  if (original.length !== written.length) problems.push("Zmieniła się długość pliku.")
  const allowed = new Set<number>()
  for (const p of patches) for (let k = 0; k < 8; k++) allowed.add(p.offset + k)
  for (let i = 0; i < Math.min(original.length, written.length); i++)
    if (original[i] !== written[i] && !allowed.has(i)) { problems.push(`Nieoczekiwana zmiana bajtu ${i}.`); break }
  try {
    const again = parseGuz(written, "kontrola", opts)
    for (const [id, v] of Object.entries(values)) {
      const f = again.fields.find(x => x.id === id)
      if (!f) problems.push(`Po zapisie nie odczytano pola ${id}.`)
      else if (!near(f.value, v, 1e-6)) problems.push(`„${f.label}”: po zapisie ${f.value} zamiast ${v}.`)
    }
  } catch (e) { problems.push("Ponowny odczyt nie powiódł się: " + (e instanceof Error ? e.message : String(e))) }
  return problems
}

/** Kalibracja: plik, w którym wszystkie wymiary są różne, ustala znaczenie parametrów kształtu. */
export function calibrationFrom(project: GuzProject): { key: string; mapping: Array<DimKey | null>; unresolved: number[] } | null {
  const s = project.shape
  if (!s || s.paramsOffset < 0) return null
  const mapping = inferMapping(s.candidates)
  const unresolved = s.params.map((_p, i) => (s.candidates[i].length > 1 ? i : -1)).filter(i => i >= 0)
  return { key: shapeKey(s), mapping, unresolved }
}
