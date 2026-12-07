import { CONDITION_KEYS, type BearingRow, type CheckCase, type ConditionKey, type ConditionResult, type ForceTable, type Geometry, type Issue, type ProfileLayer, type Run, type Soil, type StemCheck, type Surcharge } from "./types"
import { CONDITIONS } from "./conditions"

/** Linia tekstu odtworzona z pozycji elementów PDF. */
export interface Line { page: number; text: string }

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
      out.push({ page: index + 1, text: text.replace(/\s+/g, " ").trim() })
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
  const footTop = toeZs.length ? Math.min(...toeZs) : footBottom
  const top = points.filter(p => Math.abs(p[1] - topZ) < eps).map(p => p[0])
  g.stemTop = top.length > 1 ? Math.max(...top) - Math.min(...top) : null
  // Lico tylne: od punktu startowego w dół; lico przednie: od ostatniego punktu w górę.
  let back: [number, number] | undefined
  for (let i = 1; i < points.length; i++) if (points[i][1] >= footTop - eps) { back = points[i]; break }
  let front: [number, number] | undefined
  for (let i = points.length - 1; i > 0; i--) if (points[i][1] >= footTop - eps) { front = points[i]; break }
  if (back && front) {
    g.stemBottom = back[0] - front[0]
    g.heel = maxX - back[0]
    g.toe = front[0] - minX
  }
  g.baseWidth = maxX - minX
  g.height = footBottom - topZ
  g.totalDepth = maxZ - topZ
  g.footingThickness = footBottom - footTop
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

/** Parser raportu GEO5 „Ściana kątowa” (PL, częściowo EN). */
export function parseReport(lines: Line[], fileName: string, pageCount: number): Run {
  const run = emptyRun(fileName, "pdf")
  run.pageCount = pageCount
  const L = lines.filter(l => !isNoise(l.text))
  const issues: Issue[] = []
  const c = run.conditions

  let section: Section = "input"
  let combo = ""
  let subTitle = ""
  let dimTitle = ""
  let analysisNo = ""
  let forceTable: ForceTable | null = null
  let soilBlock: Soil | null = null
  let soilsDone = false
  let lastSoilName = ""
  let pendingPair: { key: ConditionKey; res?: number; act?: number; page: number; text: string; resLabel: string; actLabel: string; unit: string } | null = null
  let stemCase: StemCheck | null = null
  const stems: Array<StemCheck & { page: number; title: string }> = []
  const geomPts: Array<[number, number]> = []
  let inGeom = false
  let area: number | null = null
  let inProfile = false
  let inSurcharge = false
  let inSurchargeNames = false
  let inSoilTable = false
  let inBearingTable = false
  let stabCombo = ""
  let stabCenter: { x?: number; z?: number } = {}
  let partialGroup = ""
  let pendingBearing: { sigma: number; page: number; text: string } | null = null
  const factorSeen = new Set<string>()
  const settingsSeen = new Set<string>()

  const caseLabel = () => [analysisNo, combo].filter(Boolean).join(" · ") || "wynik"
  const pushCase = (key: ConditionKey, cs: CheckCase) => {
    c[key].cases.push(cs)
  }
  const flushPair = () => {
    if (!pendingPair) return
    const p = pendingPair
    if (p.res != null && p.act != null && p.res > 0) {
      pushCase(p.key, { label: caseLabel(), utilization: (p.act / p.res) * 100, resisting: p.res, acting: p.act, resistingLabel: p.resLabel, actingLabel: p.actLabel, unit: p.unit, source: { page: p.page, text: p.text } })
    }
    pendingPair = null
  }

  for (let i = 0; i < L.length; i++) {
    const { text: t, page } = L[i]
    const src = { page, text: t }

    /* ── Metadane ── */
    let m: RegExpMatchArray | null
    if (!run.meta.task && (m = t.match(/^(?:Zadanie|Task|Project)\s*:\s*(.+)$/))) { run.meta.task = m[1].trim(); continue }
    if (!run.meta.author && (m = t.match(/^(?:Autor|Author)\s*:\s*(.+)$/))) { run.meta.author = m[1].trim(); continue }
    if (!run.meta.date && (m = t.match(/^(?:Data|Date)\s*:\s*(.+)$/))) { run.meta.date = m[1].trim(); continue }
    if (!run.meta.variant && (m = t.match(/^(?:Wariant|Variant)\s*:\s*(.+)$/))) { run.meta.variant = m[1].trim(); continue }

    /* ── Zmiana sekcji ── */
    if (/^Analiza stateczności zbocza|^Slope stability analysis/i.test(t) && !/\(Bishop|\(Petterson|\(Spencer|\(Janbu|\(Sarma|\(Morgenstern|\(Fellenius/i.test(t)) { flushPair(); section = "stability"; soilsDone = true; continue }
    if ((m = t.match(/^(Analiza|Analysis|Weryfikacja|Verification)\s+Nr\s*(\d+)/i))) { flushPair(); section = "analysis"; analysisNo = `Analiza ${m[2]}`; combo = ""; continue }
    if (/^Nośność gruntu$|^Bearing capacity$/i.test(t)) { flushPair(); section = "bearing"; continue }
    if ((m = t.match(/^(Wymiarowanie|Dimensioning)\s+Nr\s*(\d+)/i))) { flushPair(); section = "dimension"; dimTitle = `Wymiarowanie ${m[2]}`; continue }

    /* ── Dane wejściowe ── */
    if (section === "input") {
      if (/^Geometria konstrukcji/i.test(t)) { inGeom = true; continue }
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
      if (/^Zdefiniowane obciążenie powierzchniowe|^Obciążenie naziomu/i.test(t)) { inSurcharge = true; continue }
      if (inSurcharge) {
        if ((m = t.match(/^(\d+)\s+(?:Tak|Nie)\s+(.*?)(stałe|zmienne|wyjątkowe|permanent|variable)\s*(.*)$/i))) {
          const v = nums(m[4])
          const s: Surcharge = { name: `Obciążenie ${m[1]}`, value: v[0] ?? 0, action: m[3], x: null, length: null, depth: "na powierzchni" }
          if (v.length === 3) { s.x = v[1]; s.length = v[2] }
          else if (v.length >= 4) { s.value2 = v[1]; s.x = v[2]; s.length = v[3] }
          run.surcharges.push(s)
          continue
        }
        if (/^Nr Nazwa/i.test(t)) { inSurchargeNames = true; continue }
        if (inSurchargeNames && (m = t.match(/^(\d+)\s+(.+)$/))) {
          const s = run.surcharges[Number(m[1]) - 1]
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

    /* ── Tabele sił ── */
    if ((m = t.match(/^Wyznaczone siły oddziałujące na konstrukcję\s*-\s*(kombinacja\s*\d+)/i)) || (m = t.match(/^Forces acting on construction\s*-\s*(combination\s*\d+)/i))) {
      flushPair()
      combo = m[1].replace(/^k/, "K").replace(/^c/, "C")
      const title = section === "dimension" ? `${dimTitle}${subTitle ? ` · ${subTitle}` : ""}` : analysisNo || "Analiza"
      forceTable = { title, combo, rows: [], page }
      run.forces.push(forceTable)
      continue
    }
    if (forceTable) {
      if ((m = t.match(new RegExp(`^([A-Za-ząćęłńóśźżĄĆĘŁŃÓŚŹŻ][^\\d]*?)\\s+(${NUM})\\s+(${NUM})\\s+(${NUM})\\s+(${NUM})(?:\\s+${NUM})*$`)))) {
        forceTable.rows.push({ name: m[1].trim(), fhor: num(m[2])!, zhor: num(m[3])!, fvert: num(m[4])!, xvert: num(m[5])! })
        continue
      }
      if (/^Nazwa|^\[kN/.test(t)) continue
      forceTable = null
    }

    /* ── Sprawdzenie całej ściany: obrót i przesuw ── */
    if (/^Sprawdzenie na obrót|^Check for overturning/i.test(t)) { flushPair(); pendingPair = { key: "obrot", page, text: t, resLabel: "M_res", actLabel: "M_ovr", unit: "kNm/m" }; continue }
    if (/^Sprawdzenie na przesuw|^Check for slip/i.test(t)) { flushPair(); pendingPair = { key: "przesuw", page, text: t, resLabel: "H_res", actLabel: "H_act", unit: "kN/m" }; continue }
    if (pendingPair) {
      if ((m = t.match(/\b(Mres|Hres)\s*=\s*([\d.,]+)/))) { pendingPair.res = num(m[2])!; pendingPair.text = t; pendingPair.page = page; continue }
      if ((m = t.match(/\b(Movr|Hact)\s*=\s*([\d.,]+)/))) {
        pendingPair.act = num(m[2])!; pendingPair.text = `${pendingPair.text} · ${t}`
        continue
      }
      if ((m = t.match(/Wykorzystanie\s*:?\s*([\d.,]+)\s*%/i))) {
        const p = pendingPair
        pushCase(p.key, { label: caseLabel(), utilization: num(m[1])!, resisting: p.res, acting: p.act, resistingLabel: p.resLabel, actingLabel: p.actLabel, unit: p.unit, source: src })
        pendingPair = null
        continue
      }
      if ((m = t.match(/(?:Współczynnik bezpieczeństwa|Factor of safety|SF)\s*=\s*([\d.,]+)\s*[>≥<]\s*([\d.,]+)/i))) {
        const sf = num(m[1])!, req = num(m[2])!
        const p = pendingPair
        if (sf > 0) pushCase(p.key, { label: caseLabel(), utilization: (req / sf) * 100, resisting: p.res, acting: p.act, resistingLabel: p.resLabel, actingLabel: p.actLabel, unit: p.unit, source: src })
        pendingPair = null
        continue
      }
      if (/^(Obrót|Overturning)\s*-/i.test(t) || /^(Przesuw|Slip)\s*-/i.test(t)) {
        const key = /^(Obrót|Overturning)/i.test(t) ? "obrot" : "przesuw"
        const v = verdictOf(t)
        flushPair()
        const last = c[key].cases[c[key].cases.length - 1]
        if (last) last.satisfied = v
        if (v != null) c[key].geo5Verdict = c[key].geo5Verdict === false ? false : v
        continue
      }
    }
    if (/^(Obrót|Overturning)\s*-.*SPEŁNIA|^(Przesuw|Slip)\s*-.*SPEŁNIA/i.test(t)) {
      const key: ConditionKey = /^(Obrót|Overturning)/i.test(t) ? "obrot" : "przesuw"
      const v = verdictOf(t)
      const last = c[key].cases[c[key].cases.length - 1]
      if (last && last.satisfied == null) last.satisfied = v
      if (v != null) c[key].geo5Verdict = c[key].geo5Verdict === false ? false : v
      continue
    }

    /* ── Nośność podłoża ── */
    if (section === "bearing") {
      if (/^Siły oddziałujące w środku podstawy/i.test(t)) { inBearingTable = true; continue }
      if (inBearingTable) {
        if ((m = t.match(new RegExp(`^(\\d+)\\s+(${NUM})\\s+(${NUM})\\s+(${NUM})\\s+(${NUM})\\s+(${NUM})$`)))) {
          run.bearing.rows.push({ nr: Number(m[1]), moment: num(m[2])!, normal: num(m[3])!, shear: num(m[4])!, eccentricity: num(m[5])!, stress: num(m[6])! } as BearingRow)
          continue
        }
        if (/^Nr|^\[|^Moment/.test(t)) continue
        inBearingTable = false
      }
      if ((m = t.match(/mimośród siły normalnej\s+e\s*=\s*([\d.,]+)/i))) { run.bearing.e = Math.max(run.bearing.e ?? 0, num(m[1])!); continue }
      if ((m = t.match(/dozwolony mimośród\s+ealw\s*=\s*([\d.,]+)/i))) { run.bearing.eAlw = num(m[1]); continue }
      if ((m = t.match(/naprężenie w poziomie posadowienia\s+σ\s*=\s*([\d.,]+)/i)) || (m = t.match(/^Max\.? stress.*σ\s*=\s*([\d.,]+)/i))) { run.bearing.sigma = num(m[1]); pendingBearing = { sigma: num(m[1])!, page, text: t }; continue }
      if ((m = t.match(/\bRd\s*=\s*([\d.,]+)\s*kPa/))) {
        run.bearing.rd = num(m[1])
        if (pendingBearing && run.bearing.rd) {
          pushCase("nosnosc", { label: analysisNo || "nośność", utilization: (pendingBearing.sigma / run.bearing.rd) * 100, acting: pendingBearing.sigma, resisting: run.bearing.rd, actingLabel: "σ", resistingLabel: "R_d", unit: "kPa", source: { page: pendingBearing.page, text: `${pendingBearing.text} · ${t}` } })
          pendingBearing = null
        }
        continue
      }
      if ((m = t.match(/Wykorzystanie\s*:?\s*([\d.,]+)\s*%/i))) {
        const last = c.nosnosc.cases[c.nosnosc.cases.length - 1]
        if (last) last.utilization = num(m[1])!
        continue
      }
      if (/^Nośność gruntu\s+(NIE\s+)?SPEŁNIA/i.test(t)) {
        const v = verdictOf(t)
        const last = c.nosnosc.cases[c.nosnosc.cases.length - 1]
        if (last) last.satisfied = v
        c.nosnosc.geo5Verdict = c.nosnosc.geo5Verdict === false ? false : v
        continue
      }
    }

    /* ── Wymiarowanie trzonu ── */
    if (section === "dimension") {
      if (/^Sprawdzenie\s+(trzonu|odsadzki|ściany|przedniej|tylnej|wspornika)/i.test(t) && !/przekroju roboczym/i.test(t)) {
        subTitle = t.replace(/^Sprawdzenie\s+/i, "")
        if (stemCase && stems.length && stems[stems.length - 1] === stemCase) stemCase = null
        continue
      }
      if ((m = t.match(/przekroju roboczym\s+(.+)$/i)) || (m = t.match(/^Sprawdzenie ściany w przekroju\s+(.+)$/i))) {
        stemCase = { section: m[1].trim(), reinforcement: "", asProv: null, asReq: null, width: null, height: null, rho: null, rhoMin: null, x: null, xMax: null, vRd: null, vEd: null, mRd: null, mEd: null, satisfied: null }
        stems.push({ ...stemCase, page, title: subTitle })
        stemCase = stems[stems.length - 1]
        continue
      }
      if (stemCase) {
        if ((m = t.match(/^(\d+\s+profil.+)$/i))) { stemCase.reinforcement = m[1]; continue }
        if ((m = t.match(/Zdefiniowana powierzchnia zbrojenia\s*=\s*([\d.,]+)/i))) { stemCase.asProv = num(m[1]); continue }
        if ((m = t.match(/Wymagany przekrój zbrojenia\s*=\s*([\d.,]+)/i))) { stemCase.asReq = num(m[1]); continue }
        if ((m = t.match(/Szerokość przekroju\s*=\s*([\d.,]+)/i))) { stemCase.width = num(m[1]); continue }
        if ((m = t.match(/Wysokość przekroju\s*=\s*([\d.,]+)/i))) { stemCase.height = num(m[1]); continue }
        if ((m = t.match(/ρ\s*=\s*([\d.,]+)\s*%\s*[<>≤≥]\s*([\d.,]+)\s*%/))) { stemCase.rho = num(m[1]); stemCase.rhoMin = num(m[2]); continue }
        if ((m = t.match(/\bx\s*=\s*([\d.,]+)\s*m\s*[<>≤≥]\s*([\d.,]+)\s*m\s*=\s*xmax/i))) { stemCase.x = num(m[1]); stemCase.xMax = num(m[2]); continue }
        if ((m = t.match(/VRd\s*=\s*([\d.,]+)\s*kN\s*[<>≤≥=]\s*([\d.,]+)\s*kN/))) { stemCase.vRd = num(m[1]); stemCase.vEd = num(m[2]); continue }
        if ((m = t.match(/MRd\s*=\s*([\d.,]+)\s*kNm\s*[<>≤≥=]\s*([\d.,]+)\s*kNm/))) { stemCase.mRd = num(m[1]); stemCase.mEd = num(m[2]); continue }
        if (/^Przekrój\s+(NIE\s+)?SPEŁNIA/i.test(t)) { stemCase.satisfied = verdictOf(t); continue }
      }
    }

    /* ── Stateczność ogólna ── */
    if (section === "stability") {
      if ((m = t.match(/^x\s*=\s*(-?[\d.,]+)\s*\[m\].*?α1\s*=\s*(-?[\d.,]+)/))) { stabCenter.x = num(m[1])!; ensureStab(run).centerX = num(m[1]); ensureStab(run).alpha1 = num(m[2]); continue }
      if ((m = t.match(/^z\s*=\s*(-?[\d.,]+)\s*\[m\].*?α2\s*=\s*(-?[\d.,]+)/))) { stabCenter.z = num(m[1])!; ensureStab(run).centerZ = num(m[1]); ensureStab(run).alpha2 = num(m[2]); continue }
      if ((m = t.match(/Promień\s*:\s*R\s*=\s*([\d.,]+)/i))) { ensureStab(run).radius = num(m[1]); continue }
      if ((m = t.match(/Całkowity ciężar gruntu nad powierzchnią poślizgu:\s*([\d.,]+)/i))) { ensureStab(run).weight = num(m[1]); continue }
      if ((m = t.match(/^Analiza stateczności zbocza\s*\((\w+)\)/i))) { ensureStab(run).method = m[1]; continue }
      if ((m = t.match(/^(Kombinacja\s*\d+)$/i))) { stabCombo = m[1]; continue }
      const st = run.stability
      if (st) {
        const cur = () => {
          let row = st.combos.find(r => r.label === (stabCombo || "wynik"))
          if (!row) { row = { label: stabCombo || "wynik", fa: null, fp: null, ma: null, mp: null, utilization: NaN, satisfied: null }; st.combos.push(row) }
          return row
        }
        if ((m = t.match(/\bFa\s*=\s*([\d.,]+)/))) { cur().fa = num(m[1]); continue }
        if ((m = t.match(/\bFp\s*=\s*([\d.,]+)/))) { cur().fp = num(m[1]); continue }
        if ((m = t.match(/\bMa\s*=\s*([\d.,]+)/))) { cur().ma = num(m[1]); continue }
        if ((m = t.match(/\bMp\s*=\s*([\d.,]+)/))) { cur().mp = num(m[1]); continue }
        if ((m = t.match(/^Wykorzystanie\s*:\s*([\d.,]+)\s*%/i))) {
          const row = cur()
          row.utilization = num(m[1])!
          pushCase("statecznosc", { label: row.label, utilization: row.utilization, acting: row.ma ?? undefined, resisting: row.mp ?? undefined, actingLabel: "M_a", resistingLabel: "M_p", unit: "kNm/m", source: src })
          continue
        }
        if ((m = t.match(/(?:Stopień stateczności|Factor of safety)\s*(?:SF)?\s*=\s*([\d.,]+)\s*[<>≥≤]\s*([\d.,]+)/i))) {
          const row = cur()
          const sf = num(m[1])!, req = num(m[2])!
          row.utilization = (req / sf) * 100
          pushCase("statecznosc", { label: row.label, utilization: row.utilization, actingLabel: "SF_req", resistingLabel: "SF", acting: req, resisting: sf, unit: "–", source: src })
          continue
        }
        if (/^Stateczność zbocza\s+(NIE\s+)?SPEŁNIA/i.test(t)) {
          const v = verdictOf(t)
          const row = st.combos[st.combos.length - 1]
          if (row && row.satisfied == null) row.satisfied = v
          const last = c.statecznosc.cases[c.statecznosc.cases.length - 1]
          if (last && last.satisfied == null) last.satisfied = v
          c.statecznosc.geo5Verdict = c.statecznosc.geo5Verdict === false ? false : v
          continue
        }
      }
    }

    // Program i wersja ze stopki
    if (!run.meta.program && (m = t.match(/^\[?GEO5\s*-\s*([^|(]+)/))) run.meta.program = `GEO5 – ${m[1].trim()}`
  }
  flushPair()

  // Stopka bywa odfiltrowana jako szum — odczytujemy ją z surowych linii.
  for (const l of lines) {
    const m = l.text.match(/\[GEO5\s*-\s*([^|(]+?)\s*(?:\(|\|).*?wersja\s+([\d.]+)/i)
    if (m) { run.meta.program = `GEO5 – ${m[1].trim()}`; run.meta.version = m[2]; break }
  }

  /* ── Geometria ── */
  run.geometry = deriveGeometry(geomPts, area)

  /* ── Wymiarowanie trzonu: wybieramy przekrój trzonu z największym wykorzystaniem ── */
  const stemCandidates = stems.filter(s => /trzon|ściany|stem|wall/i.test(s.title || "trzon") || !s.title)
  for (const s of stemCandidates.length ? stemCandidates : stems) {
    const ratios: Array<{ u: number; label: string; act: number; res: number; a: string; r: string; unit: string }> = []
    if (s.mRd && s.mEd != null) ratios.push({ u: (s.mEd / s.mRd) * 100, label: "zginanie", act: s.mEd, res: s.mRd, a: "M_Ed", r: "M_Rd", unit: "kNm" })
    if (s.vRd && s.vEd != null) ratios.push({ u: (s.vEd / s.vRd) * 100, label: "ścinanie", act: s.vEd, res: s.vRd, a: "V_Ed", r: "V_Rd", unit: "kN" })
    for (const r of ratios) pushCase("trzon", { label: `${s.section} · ${r.label}`, utilization: r.u, acting: r.act, resisting: r.res, actingLabel: r.a, resistingLabel: r.r, unit: r.unit, satisfied: s.satisfied, source: { page: s.page, text: `${r.r} = ${r.res} · ${r.a} = ${r.act}` } })
    if (s.satisfied != null) c.trzon.geo5Verdict = c.trzon.geo5Verdict === false ? false : s.satisfied
  }
  if (stems.length) {
    const best = [...(stemCandidates.length ? stemCandidates : stems)].sort((a, b) => Math.max(b.mEd! / b.mRd!, b.vEd! / b.vRd!) - Math.max(a.mEd! / a.mRd!, a.vEd! / a.vRd!))[0]
    const { page: _p, title: _t, ...rest } = best
    void _p; void _t
    run.stem = rest
  }

  /* ── Wykorzystanie decydujące = maksimum z przypadków ── */
  for (const key of CONDITION_KEYS) {
    const cond = c[key]
    const valid = cond.cases.filter(x => Number.isFinite(x.utilization))
    if (!valid.length) continue
    const top = valid.reduce((a, b) => (b.utilization > a.utilization ? b : a))
    cond.utilization = Math.round(top.utilization * 10) / 10
    cond.decisive = top.label
    cond.source = top.source
  }
  if (run.stability) run.stability.combos = run.stability.combos.filter(r => Number.isFinite(r.utilization))

  /* ── Walidacja odczytu (M4) ── */
  if (!/ściany kątowej|Ściana kątowa|cantilever wall/i.test(lines.map(l => l.text).join(" "))) issues.push({ level: "warning", message: "Raport nie wygląda na raport GEO5 „Ściana kątowa”. Odczyt może być niepełny." })
  for (const key of CONDITION_KEYS) {
    if (c[key].utilization == null) issues.push({ level: "error", field: key, message: `Nie znaleziono wyniku: ${CONDITIONS[key].name}. Uzupełnij ręcznie.` })
  }
  const analyses = new Set(run.forces.filter(f => /^Analiza/.test(f.title)).map(f => f.title))
  if (analyses.size > 1) issues.push({ level: "info", message: `Raport zawiera ${analyses.size} analizy — przyjęto najbardziej niekorzystne wyniki.` })
  if (!geomPts.length) issues.push({ level: "warning", field: "geometry", message: "Nie odczytano geometrii konstrukcji — wymiary można wpisać ręcznie." })
  run.issues = issues
  return run

  // pomocnicze w zasięgu funkcji
  function ensureStab(r: Run) {
    if (!r.stability) r.stability = { method: "", centerX: null, centerZ: null, radius: null, alpha1: null, alpha2: null, weight: null, combos: [] }
    return r.stability
  }
}

export type { ProfileLayer }
