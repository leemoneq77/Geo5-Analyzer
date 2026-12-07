import { bandOf, CONDITIONS, TARGET_MAX, TARGET_MIN, type Band } from "./conditions"
import { CONDITION_KEYS, type ConditionKey, type Run } from "./types"

export const round1 = (v: number) => Math.round(v * 10) / 10

export interface ConditionRow {
  key: ConditionKey
  name: string
  u: number
  reserve: number
  band: Band
  deviation: number
  deviationText: string
  status: string
  limiting: boolean
  largestReserve: boolean
  rank: number
}

export interface Analysis {
  complete: boolean
  missing: ConditionKey[]
  rows: ConditionRow[]
  ranking: ConditionRow[]
  satisfied: boolean
  failed: ConditionRow[]
  max: number
  min: number
  spread: number
  balanced: boolean
  limiting: ConditionRow[]
  reserve: ConditionRow[]
  mean: number
  inTarget: number
  /** Wskaźnik zrównoważenia 0–100: średnia odległość od środka celu. */
  balanceScore: number
}

export function utilizations(run: Run): Partial<Record<ConditionKey, number>> {
  const out: Partial<Record<ConditionKey, number>> = {}
  for (const key of CONDITION_KEYS) {
    const u = run.conditions[key]?.utilization
    if (u != null && Number.isFinite(u)) out[key] = u
  }
  return out
}

/** M5–M14 dla jednego przebiegu. */
export function analyze(run: Run): Analysis {
  const u = utilizations(run)
  const missing = CONDITION_KEYS.filter(k => u[k] == null)
  const present = CONDITION_KEYS.filter(k => u[k] != null)
  const values = present.map(k => u[k]!)
  const max = values.length ? Math.max(...values) : 0
  const min = values.length ? Math.min(...values) : 0
  const spread = round1(max - min)

  const rows: ConditionRow[] = present.map(key => {
    const value = round1(u[key]!)
    const band = bandOf(value)
    let deviation = 0
    let deviationText = "w zakresie"
    if (value < TARGET_MIN) { deviation = round1(TARGET_MIN - value); deviationText = `${fmt(deviation)} p.p. poniżej` }
    else if (value > TARGET_MAX) { deviation = round1(value - TARGET_MAX); deviationText = `${fmt(deviation)} p.p. powyżej` }
    else if (value === TARGET_MAX) deviationText = "na górnej granicy"
    const limiting = values.length > 1 && value === round1(max)
    const largestReserve = values.length > 1 && value === round1(min)
    let status: string
    if (band === "fail") status = "niespełniony"
    else if (band === "near") status = limiting ? "ograniczający · blisko granicy" : "blisko granicy"
    else if (limiting) status = "ograniczający"
    else if (band === "strong") status = largestReserve ? "największa rezerwa" : "duża rezerwa"
    else if (band === "moderate") status = "rezerwa"
    else status = "optymalny"
    return { key, name: CONDITIONS[key].name, u: value, reserve: round1(100 - value), band, deviation, deviationText, status, limiting, largestReserve, rank: 0 }
  })

  const ranking = [...rows].sort((a, b) => b.u - a.u)
  // Remisy dostają ten sam numer.
  ranking.forEach((row, i) => { row.rank = i > 0 && ranking[i - 1].u === row.u ? ranking[i - 1].rank : i + 1 })

  const failed = rows.filter(r => r.u > 100)
  const mean = values.length ? values.reduce((s, v) => s + v, 0) / values.length : 0
  const mid = (TARGET_MIN + TARGET_MAX) / 2
  const avgDist = values.length ? values.reduce((s, v) => s + Math.abs(v - mid), 0) / values.length : 0
  return {
    complete: missing.length === 0,
    missing,
    rows,
    ranking,
    satisfied: failed.length === 0 && missing.length === 0,
    failed,
    max: round1(max),
    min: round1(min),
    spread,
    balanced: spread <= 30,
    limiting: rows.filter(r => r.limiting),
    reserve: rows.filter(r => r.largestReserve),
    mean: round1(mean),
    inTarget: rows.filter(r => r.band === "optimal").length,
    balanceScore: Math.max(0, Math.round(100 - avgDist * 2)),
  }
}

export const fmt = (v: number | null | undefined, digits = 1) =>
  v == null || !Number.isFinite(v) ? "—" : v.toLocaleString("pl-PL", { minimumFractionDigits: digits, maximumFractionDigits: digits })

export const pct = (v: number | null | undefined, digits = 1) => (v == null ? "—" : `${fmt(v, digits)} %`)

/* ───────────────────────────── Reguły R1–R10 i A1–A5 (M16–M18) ───────────────────────────── */

export interface RuleResult {
  id: string
  author: "prowadzący" | "zespół"
  title: string
  condition: string
  action: string
  active: boolean
  severity: "critical" | "warning" | "info" | "success"
  detail?: string
  because?: string
  checks?: string[]
  source?: string
  /** Gdy reguła wymaga potwierdzenia przesłanki spoza raportu. */
  needsConfirmation?: string
}

export function evaluateRules(run: Run, a = analyze(run)): RuleResult[] {
  const rows = a.rows
  const names = (list: ConditionRow[]) => list.map(r => `${r.name} ${pct(r.u)}`).join(", ")
  const inBand = (band: Band) => rows.filter(r => r.band === band)
  const over90 = rows.filter(r => r.u > 90)
  const under60 = rows.filter(r => r.u < 60)
  const get = (k: ConditionKey) => rows.find(r => r.key === k)
  const isLimiting = (k: ConditionKey) => !!get(k)?.limiting
  const results: RuleResult[] = [
    { id: "R1", author: "prowadzący", title: "Przekroczenie nośności", condition: "dowolny warunek > 100 %", action: "projekt nie spełnia wymagań — natychmiastowa korekta", active: inBand("fail").length > 0, severity: "critical", detail: names(inBand("fail")) },
    { id: "R2", author: "prowadzący", title: "Blisko granicy", condition: "warunek w zakresie 95–100 %", action: "warunek bliski granicy — nie zmniejszać dalej geometrii", active: inBand("near").length > 0, severity: "warning", detail: names(inBand("near")) },
    { id: "R3", author: "prowadzący", title: "Silne przewymiarowanie", condition: "warunek < 60 %", action: "silne przewymiarowanie — możliwa dalsza optymalizacja", active: inBand("strong").length > 0, severity: "info", detail: names(inBand("strong")) },
    { id: "R4", author: "prowadzący", title: "Umiarkowane przewymiarowanie", condition: "warunek w zakresie 60–75 %", action: "umiarkowane przewymiarowanie — warto rozważyć optymalizację", active: inBand("moderate").length > 0, severity: "info", detail: names(inBand("moderate")) },
    { id: "R5", author: "prowadzący", title: "Zakres optymalny", condition: "warunek w zakresie 75–95 %", action: "warunek w zakresie optymalnym", active: inBand("optimal").length > 0, severity: "success", detail: names(inBand("optimal")) },
    { id: "R6", author: "prowadzący", title: "Warunek ograniczający", condition: "największe wykorzystanie", action: "warunek ograniczający projekt", active: a.limiting.length > 0, severity: "warning", detail: names(a.limiting) },
    { id: "R7", author: "prowadzący", title: "Największa rezerwa", condition: "najmniejsze wykorzystanie", action: "największa rezerwa projektowa", active: a.reserve.length > 0, severity: "info", detail: names(a.reserve) },
    { id: "R8", author: "prowadzący", title: "Projekt niezrównoważony", condition: "rozrzut MAX − MIN > 30 %", action: "projekt niezrównoważony — ograniczyć rozrzut (ocena indywidualna)", active: a.spread > 30, severity: "warning", detail: `rozrzut ${fmt(a.spread)} p.p. (${pct(a.max)} − ${pct(a.min)})` },
    { id: "R9", author: "prowadzący", title: "Projekt zbalansowany", condition: "wszystkie warunki w zakresie 75–95 %", action: "projekt dobrze zbalansowany — optymalizacja niekonieczna", active: a.complete && rows.every(r => r.band === "optimal"), severity: "success" },
    { id: "R10", author: "prowadzący", title: "Potencjał optymalizacyjny", condition: "jednocześnie warunek > 90 % i warunek < 60 %", action: "nie zmieniać elementów warunku krytycznego, analizować elementy warunku z największą rezerwą", active: over90.length > 0 && under60.length > 0, severity: "info", detail: over90.length && under60.length ? `> 90 %: ${names(over90)} · < 60 %: ${names(under60)}` : undefined },
  ]

  const przesuw = get("przesuw")
  const nosnosc = get("nosnosc")
  const trzon = get("trzon")
  const stat = get("statecznosc")
  const stem = run.stem
  const bendingDecisive = stem?.mEd != null && stem.mRd && stem.vEd != null && stem.vRd ? stem.mEd / stem.mRd >= stem.vEd / stem.vRd : true
  const hasTooth = !!run.geometry.tooth
  const allBelow95 = a.complete && rows.every(r => r.u < 95)

  results.push(
    {
      id: "A1", author: "zespół", title: "Odsadzka pionowa (ząb)",
      condition: "przesuw ogranicza projekt i ma ≥ 95 %",
      action: hasTooth ? "pogłębić istniejącą odsadzkę pionową lub ją poszerzyć" : "przeliczyć wariant z odsadzką pionową pod stopą",
      active: !!przesuw && przesuw.u >= 95 && isLimiting("przesuw"), severity: "warning",
      because: "odsadzka przenosi część siły poziomej przez odpór gruntu przed zębem i wydłuża powierzchnię ścinania w podłożu",
      checks: ["przesuw", "obrót", "nośność podłoża", "pozostałe sprawdzenia"],
      source: "Przewodnik Inżyniera GEO5 nr 2 (Fine)",
      detail: hasTooth ? `w geometrii wykryto odsadzkę ${fmt(run.geometry.tooth!.width, 2)} × ${fmt(run.geometry.tooth!.depth, 2)} m` : "w geometrii nie wykryto odsadzki",
    },
    {
      id: "A2", author: "zespół", title: "Szersza stopa",
      condition: "nośność podłoża ogranicza projekt i ma ≥ 95 %",
      action: "przeliczyć wariant z szerszą stopą (najpierw wydłużyć palec)",
      active: !!nosnosc && nosnosc.u >= 95 && isLimiting("nosnosc"), severity: "warning",
      because: "większa szerokość podstawy zwiększa powierzchnię kontaktu i zmniejsza mimośród, co obniża maksymalne naprężenie",
      checks: ["nośność podłoża", "mimośród", "przesuw", "obrót"],
      source: "GEO5 — analiza nośności fundamentu bezpośredniego",
      needsConfirmation: "Czy jest miejsce na poszerzenie fundamentu?",
    },
    {
      id: "A3", author: "zespół", title: "Grubszy trzon",
      condition: "trzon ma ≥ 95 % i decyduje zginanie",
      action: "przeliczyć wariant z grubszym trzonem u podstawy",
      active: !!trzon && trzon.u >= 95 && bendingDecisive, severity: "warning",
      because: "większa wysokość użyteczna przekroju zwiększa ramię sił wewnętrznych, a więc nośność na zginanie M_Rd",
      checks: ["zginanie", "ścinanie", "dobór zbrojenia", "wszystkie pięć warunków"],
      source: "EN 1992-1-1; GEO5 — weryfikacja przekroju żelbetowego",
    },
    {
      id: "A4", author: "zespół", title: "Lżejsza zasypka",
      condition: "stateczność ogólna ogranicza projekt i ma ≥ 95 %",
      action: "przeliczyć wariant z lżejszą zasypką (np. kruszywo lekkie)",
      active: !!stat && stat.u >= 95 && isLimiting("statecznosc"), severity: "warning",
      because: "mniejszy ciężar zasypki zmniejsza siły napędzające poślizg; zmienia też dociążenie ściany (sprawdzić przesuw i obrót)",
      checks: ["stateczność ogólna", "przesuw", "obrót", "pozostałe"],
      source: "FHWA NHI-16-027, rozdział o lekkich zasypkach",
      needsConfirmation: "Czy dostępny jest materiał o potwierdzonych parametrach?",
    },
    {
      id: "A5", author: "zespół", title: "Cieńszy trzon",
      condition: "trzon < 60 % i wszystkie warunki < 95 %",
      action: "przeliczyć wariant z cieńszym trzonem (oszczędność betonu)",
      active: !!trzon && trzon.u < 60 && allBelow95, severity: "info",
      because: "duża rezerwa nośności przekroju pozwala zmniejszyć zużycie betonu; zmniejszenie ciężaru wpływa na obrót i przesuw",
      checks: ["zginanie", "ścinanie", "otulina i rozstaw zbrojenia", "obrót", "przesuw"],
      source: "GEO5 — wymiarowanie ściany kątowej",
    },
  )
  return results
}

/* ───────────────────────────── Ostrzeżenia (M17) ───────────────────────────── */

export interface Warning { level: "critical" | "warning" | "info"; title: string; text: string }

export function warnings(run: Run, a = analyze(run)): Warning[] {
  const list: Warning[] = []
  for (const r of a.failed) list.push({ level: "critical", title: `${r.name}: warunek niespełniony`, text: `Wykorzystanie ${pct(r.u)} przekracza 100 % o ${fmt(r.u - 100)} p.p. Wymagana korekta projektu (R1).` })
  for (const r of a.rows.filter(r => r.band === "near")) list.push({ level: "warning", title: `${r.name}: blisko granicy`, text: `Wykorzystanie ${pct(r.u)}, zapas tylko ${fmt(r.reserve)} p.p. Nie zmniejszać geometrii wpływającej na ten warunek (R2).` })
  if (a.spread > 30) list.push({ level: "warning", title: "Duży rozrzut wykorzystań", text: `Rozrzut ${fmt(a.spread)} p.p. > 30 p.p. — projekt niezrównoważony (R8).` })
  for (const r of a.rows.filter(r => r.band === "strong")) list.push({ level: "info", title: `${r.name}: silne przewymiarowanie`, text: `Wykorzystanie ${pct(r.u)} — ${fmt(r.deviation)} p.p. poniżej celu 75 % (R3).` })
  for (const k of a.missing) list.push({ level: "warning", title: `Brak wyniku: ${CONDITIONS[k].name}`, text: "Uzupełnij wartość ręcznie, aby ocena była kompletna (M4)." })
  for (const c of Object.values(run.conditions)) {
    if (c.utilization != null && c.geo5Verdict === false && c.utilization <= 100) list.push({ level: "warning", title: `${CONDITIONS[c.key].name}: konflikt danych`, text: "GEO5 opisuje warunek jako niespełniony, a odczytane wykorzystanie jest ≤ 100 %. Zweryfikuj odczyt." })
    if (c.utilization != null && c.geo5Verdict === true && c.utilization > 100.05) list.push({ level: "warning", title: `${CONDITIONS[c.key].name}: konflikt danych`, text: "GEO5 opisuje warunek jako spełniony, a odczytane wykorzystanie przekracza 100 %. Zweryfikuj odczyt." })
  }
  return list
}

/* ───────────────────────────── Wpływ elementów konstrukcji ───────────────────────────── */

/** Jakościowa macierz wpływu zwiększenia elementu na zapas warunku (+2 silnie pomaga … −2 silnie szkodzi). */
export const INFLUENCE: Array<{ element: string; change: string; effect: Record<ConditionKey, number>; note: string }> = [
  { element: "Szerokość pięty", change: "↑", effect: { obrot: 2, przesuw: 1, nosnosc: 1, trzon: 0, statecznosc: 1 }, note: "więcej gruntu nad piętą: większy moment utrzymujący i siła pionowa" },
  { element: "Szerokość palca", change: "↑", effect: { obrot: 2, przesuw: 0, nosnosc: 2, trzon: 0, statecznosc: 1 }, note: "dłuższe ramię sił pionowych względem krawędzi obrotu, mniejszy mimośród" },
  { element: "Grubość trzonu", change: "↑", effect: { obrot: 1, przesuw: 0, nosnosc: 0, trzon: 2, statecznosc: 0 }, note: "większa wysokość użyteczna przekroju, większy ciężar" },
  { element: "Grubość stopy", change: "↑", effect: { obrot: 1, przesuw: 1, nosnosc: -1, trzon: 0, statecznosc: 1 }, note: "większy ciężar, ale też większe naprężenie" },
  { element: "Odsadzka pionowa (ząb)", change: "+", effect: { obrot: 0, przesuw: 2, nosnosc: 0, trzon: 0, statecznosc: 1 }, note: "dodatkowy odpór w podłożu, dłuższa powierzchnia ścinania" },
  { element: "Głębokość posadowienia", change: "↑", effect: { obrot: 0, przesuw: 1, nosnosc: 1, trzon: 0, statecznosc: 2 }, note: "głębsza powierzchnia poślizgu, większy odpór" },
  { element: "Zbrojenie trzonu", change: "↑", effect: { obrot: 0, przesuw: 0, nosnosc: 0, trzon: 2, statecznosc: 0 }, note: "działa tylko na nośność przekroju" },
  { element: "Drenaż (niższe ZWG)", change: "↓ woda", effect: { obrot: 2, przesuw: 2, nosnosc: 1, trzon: 1, statecznosc: 1 }, note: "usuwa parcie hydrostatyczne działające w całości poziomo" },
]

/* ───────────────────────────── Asystent iteracji (M19) ───────────────────────────── */

/**
 * Kandydaci do zmniejszenia: element powinien „zjadać” rezerwę warunku z największym zapasem,
 * a jak najmniej obciążać warunek ograniczający i warunki powyżej 85 %.
 */
export function reductionCandidates(a: Analysis) {
  const r = a.reserve[0]
  if (!r) return []
  const weight = (row: ConditionRow) => (row.limiting ? 1.5 : row.u > 85 ? 1 : 0.3)
  const lim = a.limiting[0]
  // R10: przy warunku ograniczającym > 90 % nie ruszamy elementów, które go wspierają.
  const protect = lim && lim.u > 90 ? lim.key : null
  return INFLUENCE.filter(i => i.change === "↑" && (!protect || i.effect[protect] <= 0) && i.effect[r.key] > 0)
    .map(i => ({
      i,
      score: i.effect[r.key] - a.rows.filter(row => row.key !== r.key).reduce((s, row) => s + i.effect[row.key] * weight(row), 0),
    }))
    .map(c => ({ ...c, hurts: a.rows.filter(row => row.key !== r.key && c.i.effect[row.key] > 0 && row.u > 80) }))
    .sort((x, y) => y.score - x.score)
}

/* ───────────────────────────── Plan optymalizacji (M19) ───────────────────────────── */

/** Kierunek zmiany wykorzystania: +1 rośnie (mniej zapasu), −1 maleje (więcej zapasu). */
export type Dir = -1 | 0 | 1

export interface Effect { key: ConditionKey; name: string; u: number | null; dir: Dir; risk: boolean }

export interface PlanStep {
  kind: "fix" | "protect" | "reserve" | "relieve"
  title: string
  action: string
  why: string
  when?: string
  effects: Effect[]
  rules: string[]
  /** Zmieniany element konstrukcji i kierunek zmiany — do schematu. */
  element: string
  direction: "increase" | "decrease"
}

export interface Plan {
  status: "incomplete" | "fix" | "protect" | "optimize" | "balanced"
  headline: string
  diagnosis: Array<{ label: string; value: string; tone: "ok" | "warn" | "bad" | "info" }>
  steps: PlanStep[]
  hints: string[]
  rules: string[]
}

/** Element, którego zwiększenie najskuteczniej odciąża dany warunek. */
const FIX_ELEMENT: Record<ConditionKey, { element: string; action: (run: Run) => string }> = {
  obrot: { element: "Szerokość pięty", action: () => "Poszerz piętę (odsadzkę tylną) — np. o 0,2–0,3 m." },
  przesuw: { element: "Odsadzka pionowa (ząb)", action: run => (run.geometry.tooth ? "Pogłęb istniejącą odsadzkę pionową (ząb) pod stopą — np. o 0,1–0,2 m." : "Dodaj odsadzkę pionową (ząb) pod stopą.") },
  nosnosc: { element: "Szerokość palca", action: () => "Wydłuż palec (odsadzkę przednią) — zmniejszy mimośród i naprężenie pod stopą." },
  trzon: { element: "Grubość trzonu", action: () => "Pogrubij trzon u podstawy albo zwiększ zbrojenie." },
  statecznosc: { element: "Głębokość posadowienia", action: () => "Posadów ścianę głębiej lub zastosuj lżejszą zasypkę." },
}

const REDUCE_ACTION: Record<string, string> = {
  "Szerokość pięty": "Skróć piętę (odsadzkę tylną) — np. o 0,1–0,2 m.",
  "Szerokość palca": "Skróć palec (odsadzkę przednią) — np. o 0,1 m.",
  "Grubość trzonu": "Zmniejsz grubość trzonu — np. o 0,05–0,10 m.",
  "Grubość stopy": "Zmniejsz grubość stopy — np. o 0,05–0,10 m.",
  "Głębokość posadowienia": "Spłyć posadowienie — z kontrolą nośności.",
  "Zbrojenie trzonu": "Zmniejsz zbrojenie trzonu (średnicę lub liczbę prętów).",
}

/** Skutek zmiany elementu dla każdego warunku (z macierzy wpływu). */
function effectsOf(element: string, direction: "increase" | "decrease", a: Analysis): Effect[] {
  const inf = INFLUENCE.find(i => i.element === element)
  return CONDITION_KEYS.map(key => {
    const e = inf?.effect[key] ?? 0
    const dir = (e === 0 ? 0 : direction === "increase" ? -Math.sign(e) : Math.sign(e)) as Dir
    const u = a.rows.find(r => r.key === key)?.u ?? null
    return { key, name: CONDITIONS[key].name, u, dir, risk: dir > 0 && u != null && u > 85 }
  })
}

const rulesFor = (rules: RuleResult[], ids: string[]) => rules.filter(r => r.active && ids.includes(r.id)).map(r => r.id)

/** Plan poprawy: diagnoza + uporządkowane kroki do następnego przebiegu GEO5. */
export function optimizationPlan(run: Run, a = analyze(run), rules = evaluateRules(run, a)): Plan {
  const active = rules.filter(r => r.active).map(r => r.id)
  const hints = dataHints(run)
  const lim = a.limiting[0]
  const res = a.reserve[0]
  const diagnosis: Plan["diagnosis"] = []
  if (!a.complete) {
    return {
      status: "incomplete", headline: `Brakuje wyników: ${a.missing.map(k => CONDITIONS[k].name.toLowerCase()).join(", ")}. Uzupełnij je, aby zaplanować zmiany.`,
      diagnosis: [{ label: "Dane", value: `${5 - a.missing.length} z 5 warunków`, tone: "bad" }], steps: [], hints, rules: active,
    }
  }
  diagnosis.push({ label: "Bezpieczeństwo", value: a.satisfied ? "wszystkie warunki ≤ 100 %" : `przekroczone: ${a.failed.map(f => `${f.name} ${pct(f.u)}`).join(", ")}`, tone: a.satisfied ? "ok" : "bad" })
  if (lim) diagnosis.push({ label: "Ogranicza projekt", value: `${lim.name} ${pct(lim.u)} (zapas ${fmt(lim.reserve)} p.p.)`, tone: lim.u > 100 ? "bad" : lim.u >= 95 ? "warn" : "info" })
  if (res) diagnosis.push({ label: "Największa rezerwa", value: `${res.name} ${pct(res.u)}${res.u < 75 ? ` (${fmt(res.deviation)} p.p. poniżej celu)` : ""}`, tone: res.u < 60 ? "warn" : "info" })
  diagnosis.push({ label: "Równowaga", value: `rozrzut ${fmt(a.spread)} p.p. ${a.spread > 30 ? "> 30 — niezrównoważony" : "≤ 30 — wyrównany"}`, tone: a.spread > 30 ? "warn" : "ok" })
  diagnosis.push({ label: "W zakresie celu 75–95 %", value: `${a.inTarget} z 5 warunków`, tone: a.inTarget === 5 ? "ok" : "info" })

  const steps: PlanStep[] = []
  const fixStep = (row: ConditionRow, kind: PlanStep["kind"], why: string, extraRules: string[], when?: string): PlanStep => ({
    kind, when,
    title: kind === "fix" ? `Usuń przekroczenie: ${row.name.toLowerCase()}` : kind === "protect" ? `Zwiększ zapas: ${row.name.toLowerCase()}` : `Odciąż warunek ograniczający: ${row.name.toLowerCase()}`,
    action: FIX_ELEMENT[row.key].action(run),
    why,
    effects: effectsOf(FIX_ELEMENT[row.key].element, "increase", a),
    element: FIX_ELEMENT[row.key].element,
    direction: "increase",
    rules: rulesFor(rules, extraRules),
  })

  let status: Plan["status"]
  let headline: string
  if (a.failed.length) {
    status = "fix"
    headline = "Projekt nie spełnia wymagań — najpierw trzeba usunąć przekroczenie, dopiero potem optymalizować."
    for (const f of [...a.failed].sort((x, y) => y.u - x.u)) steps.push(fixStep(f, "fix", `Wykorzystanie ${pct(f.u)} przekracza 100 % o ${fmt(f.u - 100)} p.p. ${CONDITIONS[f.key].name} to ${CONDITIONS[f.key].formulaText}; ta zmiana bezpośrednio zwiększa nośność tego warunku.`, ["R1", "A1", "A2", "A3", "A4"]))
  } else if (a.rows.some(r => r.band === "near")) {
    status = "protect"
    const near = a.rows.filter(r => r.band === "near")
    headline = `Projekt spełnia wymagania, ale ${near.map(n => n.name.toLowerCase()).join(" i ")} ${near.length > 1 ? "są" : "jest"} blisko granicy — nie zmniejszaj geometrii, która je wspiera.`
    for (const n of near) steps.push(fixStep(n, "protect", `Zapas tylko ${fmt(n.reserve)} p.p. (R2). Niewielka zmiana parametrów gruntu lub obciążenia może przekroczyć 100 %.`, ["R2", "A1", "A2", "A3", "A4"]))
  } else if (a.rows.every(r => r.band === "optimal")) {
    status = "balanced"
    headline = "Projekt jest dobrze zbalansowany — wszystkie warunki w zakresie 75–95 %. Dalsza optymalizacja nie jest konieczna (R9)."
  } else {
    status = "optimize"
    headline = res && res.u < 75
      ? `Projekt jest bezpieczny, ale ${res.name.toLowerCase()} ma dużą rezerwę (${pct(res.u)}) — można zaoszczędzić materiał i wyrównać wykorzystania.`
      : `Projekt jest bezpieczny; rozrzut ${fmt(a.spread)} p.p. można jeszcze zmniejszyć.`
  }

  // Wykorzystanie rezerwy — gdy nie ma przekroczeń.
  if (!a.failed.length && res && res.u < 75) {
    const cand = reductionCandidates(a)[0]
    if (cand) {
      const eff = effectsOf(cand.i.element, "decrease", a)
      const risky = eff.filter(e => e.risk)
      steps.push({
        kind: "reserve",
        element: cand.i.element,
        direction: "decrease",
        title: `Wykorzystaj rezerwę: ${res.name.toLowerCase()}`,
        action: REDUCE_ACTION[cand.i.element] ?? `Zmniejsz: ${cand.i.element.toLowerCase()}.`,
        why: `${res.name} ma wykorzystanie ${pct(res.u)} — konstrukcja jest tu przewymiarowana (${res.band === "strong" ? "R3" : "R4"}). Ten element najmocniej wpływa na ${res.name.toLowerCase()} (${cand.i.note}), a ${lim && lim.u > 90 ? `nie osłabia warunku ograniczającego — ${lim.name.toLowerCase()} (R10)` : "w najmniejszym stopniu obciąża pozostałe warunki"}.${risky.length ? ` Kontroluj: ${risky.map(r => `${r.name.toLowerCase()} (${pct(r.u)})`).join(", ")}.` : ""}`,
        effects: eff,
        rules: rulesFor(rules, ["R3", "R4", "R7", "R10", "A5"]),
      })
    }
    // Krok warunkowy: gdy po redukcji warunek ograniczający zbliży się do granicy.
    if (lim && lim.u > 90 && status === "optimize") {
      steps.push(fixStep(lim, "relieve", `${lim.name} ma już ${pct(lim.u)}. Jeśli po poprzednim kroku przekroczy 95 %, odciąż go tą zmianą — dopiero wtedy rozrzut spadnie bez utraty bezpieczeństwa.`, ["R6", "R8", "A1"], `jeśli po przeliczeniu ${lim.name.toLowerCase()} > 95 %`))
    }
  }

  return { status, headline, diagnosis, steps, hints, rules: active }
}

/** Podpowiedzi oparte na liczbach z raportu (np. udział parcia wody w sile przesuwającej). */
export function dataHints(run: Run): string[] {
  const out: string[] = []
  const table = run.forces.find(t => /przesuw|całej|kombinacja 2/i.test(t.title + t.combo)) ?? run.forces[0]
  if (table) {
    const total = table.rows.reduce((s, r) => s + Math.max(0, r.fhor), 0)
    const water = table.rows.find(r => /wod/i.test(r.name) && !/wyp/i.test(r.name))
    const earth = table.rows.find(r => /parcie czynne|spoczynkowe/i.test(r.name))
    if (total > 0 && water && water.fhor > 0) out.push(`Parcie wody to ${fmt((water.fhor / total) * 100, 0)} % sił poziomych (${table.combo}) — drenaż za ścianą odciąży przesuw i obrót.`)
    if (total > 0 && earth) out.push(`Parcie gruntu to ${fmt((earth.fhor / total) * 100, 0)} % sił poziomych — zasypka o większym φ zmniejszy parcie.`)
  }
  const b = run.bearing
  if (b.e != null && b.eAlw) out.push(`Mimośród siły normalnej e = ${fmt(b.e, 3)} (${fmt((b.e / b.eAlw) * 100, 0)} % dopuszczalnego ${fmt(b.eAlw, 3)}).`)
  if (run.stem?.asProv && run.stem.asReq) out.push(`Zbrojenie trzonu: ${fmt(run.stem.asProv, 0)} mm² przy wymaganym ${fmt(run.stem.asReq, 0)} mm² (${fmt((run.stem.asReq / run.stem.asProv) * 100, 0)} % wykorzystania pola stali).`)
  return out
}

/* ───────────────────────────── Porównanie wariantów (M20) ───────────────────────────── */

export interface Comparison {
  rows: Array<{ key: ConditionKey; name: string; a: number | null; b: number | null; delta: number | null }>
  spreadA: number
  spreadB: number
  minReserveA: number
  minReserveB: number
  satisfiedA: boolean
  satisfiedB: boolean
  geometry: Array<{ label: string; a: number | null; b: number | null; unit: string }>
  verdict: string
  better: "A" | "B" | "none"
  criteria: Array<{ label: string; a: string; b: string; result: "better" | "worse" | "same" }>
  changes: string[]
}

export function compare(A: Run, B: Run): Comparison {
  const aa = analyze(A)
  const bb = analyze(B)
  const ua = utilizations(A)
  const ub = utilizations(B)
  const rows = CONDITION_KEYS.map(key => ({ key, name: CONDITIONS[key].name, a: ua[key] ?? null, b: ub[key] ?? null, delta: ua[key] != null && ub[key] != null ? round1(ub[key]! - ua[key]!) : null }))
  const g = (r: Run) => r.geometry
  const geometry = [
    { label: "Wysokość ściany", a: g(A).height, b: g(B).height, unit: "m" },
    { label: "Szerokość podstawy", a: g(A).baseWidth, b: g(B).baseWidth, unit: "m" },
    { label: "Szerokość pięty", a: g(A).heel, b: g(B).heel, unit: "m" },
    { label: "Szerokość palca", a: g(A).toe, b: g(B).toe, unit: "m" },
    { label: "Grubość trzonu (dół)", a: g(A).stemBottom, b: g(B).stemBottom, unit: "m" },
    { label: "Grubość stopy", a: g(A).footingThickness, b: g(B).footingThickness, unit: "m" },
    { label: "Głębokość odsadzki", a: g(A).tooth?.depth ?? 0, b: g(B).tooth?.depth ?? 0, unit: "m" },
    { label: "Pole przekroju", a: g(A).area, b: g(B).area, unit: "m²" },
  ]
  let verdict: string
  let better: Comparison["better"] = "none"
  if (!aa.complete || !bb.complete) verdict = "Jeden z wariantów ma niekompletne wyniki — uzupełnij dane przed oceną."
  else if (aa.satisfied && !bb.satisfied) { verdict = `Wariant „po” wprowadza przekroczenie (${bb.failed.map(f => f.name).join(", ")}) — mimo ewentualnie mniejszego rozrzutu jest nie do przyjęcia.`; better = "A" }
  else if (!aa.satisfied && bb.satisfied) { verdict = "Wariant „po” usuwa przekroczenie — wszystkie warunki są spełnione."; better = "B" }
  else if (bb.spread < aa.spread - 0.05) { verdict = `Wariant „po” jest bardziej zrównoważony: rozrzut spadł z ${fmt(aa.spread)} do ${fmt(bb.spread)} p.p.`; better = "B" }
  else if (bb.spread > aa.spread + 0.05) { verdict = `Wariant „po” jest mniej zrównoważony: rozrzut wzrósł z ${fmt(aa.spread)} do ${fmt(bb.spread)} p.p.`; better = "A" }
  else verdict = "Rozrzut praktycznie bez zmian — o wyborze decyduje koszt (pole przekroju) i najmniejszy zapas."
  if (better === "B" && bb.satisfied && 100 - bb.max < 100 - aa.max - 0.05) verdict += ` Uwaga: najmniejszy zapas zmalał z ${fmt(100 - aa.max)} do ${fmt(100 - bb.max)} p.p. — sprawdź warunek ograniczający.`
  const cmpNum = (x: number, y: number, lowerBetter: boolean): "better" | "worse" | "same" => (Math.abs(x - y) < 0.05 ? "same" : (y < x) === lowerBetter ? "better" : "worse")
  const criteria: Comparison["criteria"] = [
    { label: "Wszystkie warunki ≤ 100 %", a: aa.satisfied ? "tak" : "nie", b: bb.satisfied ? "tak" : "nie", result: aa.satisfied === bb.satisfied ? "same" : bb.satisfied ? "better" : "worse" },
    { label: "Rozrzut wykorzystań (max − min)", a: `${fmt(aa.spread)} p.p.`, b: `${fmt(bb.spread)} p.p.`, result: cmpNum(aa.spread, bb.spread, true) },
    { label: "Warunki w zakresie celu 75–95 %", a: `${aa.inTarget}/5`, b: `${bb.inTarget}/5`, result: cmpNum(aa.inTarget, bb.inTarget, false) },
    { label: "Najmniejszy zapas", a: `${fmt(100 - aa.max)} p.p.`, b: `${fmt(100 - bb.max)} p.p.`, result: cmpNum(100 - aa.max, 100 - bb.max, false) },
  ]
  if (A.geometry.area != null && B.geometry.area != null) criteria.push({ label: "Pole przekroju (zużycie betonu)", a: `${fmt(A.geometry.area, 2)} m²`, b: `${fmt(B.geometry.area, 2)} m²`, result: cmpNum(A.geometry.area, B.geometry.area, true) })
  const changes = geometry.filter(x => x.label !== "Pole przekroju" && x.a != null && x.b != null && Math.abs(x.a - x.b) > 1e-6).map(x => `${x.label}: ${fmt(x.a, 2)} → ${fmt(x.b, 2)} ${x.unit}`)
  const pa = scenarioParams(A)
  const pb = scenarioParams(B)
  const pch = (label: string, x: number | null, y: number | null, unit: string) => { if (x != null && y != null && Math.abs(x - y) > 1e-6) changes.push(`${label}: ${fmt(x, 2)} → ${fmt(y, 2)} ${unit}`) }
  pch("Kąt tarcia φ zasypki", pa.phi, pb.phi, "°")
  pch("Głębokość zwierciadła wody", pa.water, pb.water, "m")
  pch("Obciążenie naziomu q", pa.q, pb.q, "kPa")
  pch("Spójność c podłoża", pa.c, pb.c, "kPa")
  return { rows, spreadA: aa.spread, spreadB: bb.spread, minReserveA: round1(100 - aa.max), minReserveB: round1(100 - bb.max), satisfiedA: aa.satisfied, satisfiedB: bb.satisfied, geometry, verdict, better, criteria, changes }
}

/* ───────────────────────────── Analiza wrażliwości (M21–M24) ───────────────────────────── */

export interface ScenarioParams { phi: number | null; water: number | null; q: number | null; c: number | null }

/** Parametry scenariusza odczytane z raportu: φ zasypki, głębokość ZWG, obciążenie naziomu, c podłoża. */
export function scenarioParams(run: Run): ScenarioParams {
  const backfillName = run.profile[0]?.soil
  const backfill = run.soils.find(s => s.name === backfillName) ?? run.soils[0]
  const baseZ = run.geometry.totalDepth ?? run.geometry.height
  const subsoilLayer = run.profile.find(l => baseZ != null && l.from <= baseZ && (l.to == null || l.to > baseZ)) ?? run.profile[run.profile.length - 1]
  const subsoil = run.soils.find(s => s.name === subsoilLayer?.soil) ?? run.soils[run.soils.length - 1]
  return { phi: backfill?.phi ?? null, water: run.waterDepth, q: run.surcharges[0]?.value ?? null, c: subsoil?.c ?? null }
}

export const PARAMS = [
  { id: "phi", label: "Kąt tarcia φ zasypki", short: "φ zasypki", minus: "phi-", plus: "phi+", unit: "°", module: "M21", step: "± 2°" },
  { id: "water", label: "Poziom wody gruntowej", short: "poziom wody", minus: "water-", plus: "water+", unit: "m", module: "M22", step: "± 1 m" },
  { id: "q", label: "Obciążenie naziomu q", short: "naziom q", minus: "q-", plus: "q+", unit: "kPa", module: "M23", step: "± 20 %" },
  { id: "c", label: "Spójność c podłoża", short: "c podłoża", minus: "c-", plus: "c+", unit: "kPa", module: "M24", step: "dowolny" },
] as const

export type ParamId = (typeof PARAMS)[number]["id"]

/**
 * Rozpoznaje scenariusz przez porównanie parametrów z przebiegiem nominalnym.
 * Woda: „−1 m” to zwierciadło obniżone (głębokość większa), „+1 m” podniesione.
 */
export function detectScenario(run: Run, nominal: Run): Run["scenario"] {
  if (run.id === nominal.id) return "nominal"
  const p = scenarioParams(run)
  const n = scenarioParams(nominal)
  const eq = (x: number | null, y: number | null) => x != null && y != null && Math.abs(x - y) < 1e-6
  const diffs: Run["scenario"][] = []
  if (p.phi != null && n.phi != null && !eq(p.phi, n.phi)) diffs.push(p.phi < n.phi ? "phi-" : "phi+")
  if (p.water != null && n.water != null && !eq(p.water, n.water)) diffs.push(p.water > n.water ? "water-" : "water+")
  if (p.water == null && n.water != null) diffs.push("water-")
  if (p.q != null && n.q != null && !eq(p.q, n.q)) diffs.push(p.q < n.q ? "q-" : "q+")
  if (p.c != null && n.c != null && !eq(p.c, n.c)) diffs.push(p.c < n.c ? "c-" : "c+")
  if (diffs.length === 1) return diffs[0]
  if (diffs.length === 0) {
    const ga = JSON.stringify(run.geometry.points)
    const gb = JSON.stringify(nominal.geometry.points)
    return ga !== gb ? "variant" : "none"
  }
  return "none"
}

export interface SensitivityCell { param: ParamId; side: "minus" | "plus"; key: ConditionKey; delta: number | null; runId?: string }

export interface SensitivityResult {
  cells: SensitivityCell[]
  ranking: Array<{ param: ParamId; label: string; maxAbs: number; key: ConditionKey | null; side: "minus" | "plus" | null; delta: number | null; runId?: string; range: string; available: number }>
}

export function sensitivity(nominal: Run, runs: Run[]): SensitivityResult {
  const un = utilizations(nominal)
  const pn = scenarioParams(nominal)
  const cells: SensitivityCell[] = []
  const ranking: SensitivityResult["ranking"] = []
  for (const param of PARAMS) {
    let best: SensitivityResult["ranking"][number] = { param: param.id, label: param.short, maxAbs: 0, key: null, side: null, delta: null, range: "", available: 0 }
    const ranges: string[] = []
    for (const side of ["minus", "plus"] as const) {
      const scen = param[side]
      const run = runs.find(r => r.scenario === scen)
      if (run) {
        best.available++
        const pv = scenarioParams(run)[param.id]
        const nv = pn[param.id]
        if (pv != null && nv != null) ranges.push(`${fmt(nv, param.id === "phi" ? 1 : 2)} → ${fmt(pv, param.id === "phi" ? 1 : 2)} ${param.unit}`)
      }
      const ur = run ? utilizations(run) : {}
      for (const key of CONDITION_KEYS) {
        const delta = run && ur[key] != null && un[key] != null ? round1(ur[key]! - un[key]!) : null
        cells.push({ param: param.id, side, key, delta, runId: run?.id })
        if (delta != null && Math.abs(delta) > best.maxAbs) best = { ...best, maxAbs: Math.abs(delta), key, side, delta, runId: run?.id }
      }
    }
    best.range = ranges.join(" · ")
    ranking.push(best)
  }
  ranking.sort((a, b) => b.maxAbs - a.maxAbs)
  return { cells, ranking }
}

export const SCENARIO_LABEL: Record<Run["scenario"], string> = {
  nominal: "Nominalny",
  "phi-": "φ − 2°",
  "phi+": "φ + 2°",
  "water-": "ZW − 1 m",
  "water+": "ZW + 1 m",
  "q-": "q − 20 %",
  "q+": "q + 20 %",
  "c-": "c −",
  "c+": "c +",
  variant: "Inna geometria",
  none: "Bez przypisania",
}
