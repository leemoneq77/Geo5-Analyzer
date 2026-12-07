import { bandOf, CONDITIONS, TARGET_MAX, TARGET_MIN, type Band } from "./conditions"
import { geo5, toothAction } from "./geo5Controls"
import { CONDITION_KEYS, type CheckCase, type ConditionKey, type ConditionResult, type FailedDimensioningRow, type Run, type SourceRef } from "./types"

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

export type AssessmentStatus = "passed" | "failed" | "incomplete" | "conflict"

export const analysisStatusLabel: Record<AssessmentStatus, string> = {
  passed: "Pięć warunków spełnionych",
  failed: "Warunek niespełniony",
  incomplete: "Niepełne dane",
  conflict: "Sprzeczne dane",
}

export interface Analysis {
  status: AssessmentStatus
  complete: boolean
  missing: ConditionKey[]
  reviewIssues: string[]
  conflicts: string[]
  failedKeys: ConditionKey[]
  failedSections: FailedDimensioningRow[]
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
  balanceScore: number
}

export function utilizations(run: Run): Partial<Record<ConditionKey, number>> {
  const out: Partial<Record<ConditionKey, number>> = {}
  for (const key of CONDITION_KEYS) {
    const u = run.conditions[key]?.utilization
    if (u != null && Number.isFinite(u) && u >= 0) out[key] = u
  }
  return out
}

const displayThresholds = new Set([0, 60, 75, 90, 95, 100])
export function fmt(v: number | null | undefined, digits = 1): string {
  if (v == null || !Number.isFinite(v)) return "—"
  let precision = digits
  const rounded = Number(v.toFixed(digits))
  if (displayThresholds.has(rounded) && v !== rounded) {
    while (precision < 12 && Number(v.toFixed(precision)) === rounded) precision++
    if (Number(v.toFixed(precision)) === rounded) {
      return v.toLocaleString("pl-PL", { maximumSignificantDigits: 17 })
    }
  }
  return v.toLocaleString("pl-PL", { minimumFractionDigits: precision, maximumFractionDigits: precision })
}

export const pct = (v: number | null | undefined, digits = 1) =>
  v == null || !Number.isFinite(v) ? "—" : `${fmt(v, digits)} %`

/** GEO5 podaje jeden werdykt dla przekroju trzonu, obejmujący zginanie i ścinanie. */
export function caseVerdictConflicts(condition: ConditionResult, item: CheckCase): boolean {
  if (item.ambiguous) return false
  if (item.satisfied == null || !Number.isFinite(item.utilization)) return false
  const stemSection = (label: string) => label.replace(/ · (?:zginanie|ścinanie)$/u, "")
  if (condition.key === "trzon" && stemSection(item.label) !== item.label) {
    const siblings = condition.cases.filter(sibling => stemSection(sibling.label) === stemSection(item.label))
    return item.satisfied !== siblings.every(sibling => sibling.utilization <= 100)
  }
  return item.satisfied !== (item.utilization <= 100)
}

/** M5–M14. Progi i porządek wynikają z oryginalnych liczb. Zaokrąglenie należy do widoku. */
export function analyze(run: Run): Analysis {
  const u = utilizations(run)
  const missing = CONDITION_KEYS.filter(k => u[k] == null)
  const errors = new Set((run.issues ?? []).filter(i => i.level === "error").map(i => i.message))
  const conflicts: string[] = []
  const failedKeys = new Set<ConditionKey>()
  const failedSections = run.failedDimensioningRows ?? []
  const failedStemSection = failedSections.some(section => /^Sprawdzenie (trzonu|ściany)\b/i.test(section.row))
  const failureNotes: string[] = []
  if (run.source === "pdf" && (run.reviewVersion ?? 0) < 2) {
    errors.add("Starszy odczyt PDF. Wczytaj oryginalny raport, aby sprawdzić kompletność kombinacji i precyzję wartości.")
  }
  for (const key of CONDITION_KEYS) {
    const c = run.conditions[key]
    const name = CONDITIONS[key].name
    const value = u[key]
    if (value == null && !c.incompleteCases?.length) {
      if (c.reportedSections?.length) errors.add(`${name} — GEO5 podaje ocenę części przekrojów. Aplikacja nie odczytała procentu dla całego warunku.`)
      else errors.add(run.source === "pdf" ? `Nie odczytano wyniku: ${name}.` : `${name} — nie wpisano wyniku.`)
    }
    for (const cs of c?.incompleteCases ?? []) {
      if (cs.missing.includes("powtórzony opis przypadku")) errors.add(`${name}, ${cs.label} — ten opis powtarza się w raporcie.`)
      else errors.add(`${name}, ${cs.label} — brakuje: ${cs.missing.join(", ")}.`)
    }
    for (const item of c?.cases ?? []) {
      if (caseVerdictConflicts(c, item)) {
        conflicts.push(`${name}, ${item.label}: odczytane U = ${pct(item.utilization)}, werdykt GEO5: ${item.satisfied ? "spełnia" : "nie spełnia"}.`)
      }
    }
    const extraFails = (c?.extraChecks ?? []).filter(item => !item.satisfied)
    for (const check of extraFails) failureNotes.push(`${name} — ${check.label}: niespełniony warunek (str. ${check.source.page}).`)
    const correctionPdf = c?.manual ? (c.pdfUtilization !== undefined ? c.pdfUtilization : c.correction?.original) : null
    if (correctionPdf != null && value != null && (correctionPdf <= 100) !== (value <= 100)) {
      conflicts.push(`${name}: korekta przekracza granicę oceny (odczyt PDF ${pct(correctionPdf)}, wartość ręczna ${pct(value)}). Sprawdź źródło.`)
    }
    const exceeds = (value != null && value > 100) || (c?.cases ?? []).some(item => !item.ambiguous && Number.isFinite(item.utilization) && item.utilization > 100) || (correctionPdf != null && correctionPdf > 100)
    if (exceeds || extraFails.length || (key === "trzon" && failedStemSection) || (value == null && c?.geo5Verdict === false)) failedKeys.add(key)
    if (c?.geo5Verdict != null && value != null && !extraFails.length && c.geo5Verdict !== (value <= 100)) {
      conflicts.push(`${name}: wykorzystanie wynosi ${pct(value)}, a GEO5 podaje „${c.geo5Verdict ? "spełnia" : "nie spełnia"}”. Liczba i ocena są sprzeczne.`)
    }
  }
  const complete = !missing.length && !errors.size && !conflicts.length
  const status: AssessmentStatus = failedKeys.size || failedSections.length ? "failed" : conflicts.length ? "conflict" : complete ? "passed" : "incomplete"
  const values = Object.values(u) as number[]
  const max = values.length ? Math.max(...values) : NaN
  const min = values.length ? Math.min(...values) : NaN
  const rows: ConditionRow[] = CONDITION_KEYS.filter(k => u[k] != null).map(key => {
    const value = u[key]!
    const band = bandOf(value)
    const deviation = Math.max(TARGET_MIN - value, value - TARGET_MAX, 0)
    const deviationText = value < TARGET_MIN ? `${fmt(deviation)} p.p. poniżej` : value > TARGET_MAX ? `${fmt(deviation)} p.p. powyżej` : value === TARGET_MAX ? "na górnej granicy" : "w zakresie"
    const limiting = complete && value === max
    const largestReserve = complete && value === min
    let rowStatus: string = complete ? "spełniony" : "odczyt częściowy"
    if (failedKeys.has(key)) rowStatus = "niespełniony"
    else if (limiting) rowStatus = "najwyższe wykorzystanie"
    else if (largestReserve) rowStatus = "największa rezerwa"
    else if (complete) rowStatus = band === "near" ? "blisko granicy" : band === "optimal" ? "w zakresie docelowym" : "rezerwa"
    return { key, name: CONDITIONS[key].name, u: value, reserve: 100 - value, band, deviation, deviationText, status: rowStatus, limiting, largestReserve, rank: 0 }
  })
  const ranking = [...rows].sort((a, b) => b.u - a.u)
  ranking.forEach((row, i) => { row.rank = i && ranking[i - 1].u === row.u ? ranking[i - 1].rank : i + 1 })
  const spread = complete ? max - min : NaN
  const mid = (TARGET_MIN + TARGET_MAX) / 2
  const mean = complete ? values.reduce((s, v) => s + v, 0) / values.length : NaN
  const avgDist = complete ? values.reduce((s, v) => s + Math.abs(v - mid), 0) / values.length : NaN
  return {
    status, complete, missing, reviewIssues: [...new Set([...errors, ...conflicts, ...failureNotes])], conflicts,
    failedKeys: [...failedKeys], failedSections, rows, ranking, satisfied: status === "passed", failed: rows.filter(r => failedKeys.has(r.key)),
    max, min, spread, balanced: complete && spread <= 30, limiting: rows.filter(r => r.limiting),
    reserve: rows.filter(r => r.largestReserve), mean, inTarget: rows.filter(r => r.band === "optimal").length,
    balanceScore: Math.max(0, Math.round(100 - avgDist * 2)),
  }
}

/* ───────────────────────────── Reguły R1–R10 i A1–A5 (M16–M18) ───────────────────────────── */

export interface RuleResult {
  id: string
  title: string
  condition: string
  action: string
  active: boolean
  severity: "critical" | "warning" | "info" | "success"
  detail?: string
  unknown?: string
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
    { id: "R1", title: "Przekroczenie nośności", condition: "dowolny warunek > 100 %", action: "przejdź do wskazówki dla przekroczonego warunku", active: inBand("fail").length > 0, severity: "critical", detail: names(inBand("fail")) },
    { id: "R2", title: "Blisko granicy", condition: "warunek w zakresie 95–100 %", action: "przy zmianie geometrii uwzględnij mały zapas tego warunku do 100%", active: inBand("near").length > 0, severity: "warning", detail: names(inBand("near")) },
    { id: "R3", title: "Silne przewymiarowanie", condition: "warunek < 60 %", action: "w tym sprawdzeniu pozostaje zapas większy niż 40 punktów procentowych", active: inBand("strong").length > 0, severity: "info", detail: names(inBand("strong")) },
    { id: "R4", title: "Umiarkowane przewymiarowanie", condition: "warunek w zakresie 60–75 %", action: "pozostaje zapas w tym sprawdzeniu. O możliwości zmiany wymiarów decydują też pozostałe sprawdzenia", active: inBand("moderate").length > 0, severity: "info", detail: names(inBand("moderate")) },
    { id: "R5", title: "Zakres docelowy 75–95%", condition: "warunek w zakresie 75–95 %", action: "wykorzystanie mieści się w zakresie docelowym projektu", active: inBand("optimal").length > 0, severity: "info", detail: names(inBand("optimal")) },
    { id: "R6", title: "Warunek ograniczający", condition: "największe wykorzystanie", action: "ten warunek ma najwyższe wykorzystanie", active: a.limiting.length > 0, severity: "warning", detail: names(a.limiting) },
    { id: "R7", title: "Największa rezerwa", condition: "najmniejsze wykorzystanie", action: "ten warunek ma najwięcej zapasu do 100%", active: a.reserve.length > 0, severity: "info", detail: names(a.reserve) },
    { id: "R8", title: "Różnica wykorzystań", condition: "rozrzut MAX − MIN > 30 p.p.", action: "największe i najmniejsze wykorzystanie różnią się o ponad 30 punktów procentowych", active: a.spread > 30, severity: "info", detail: `rozrzut ${fmt(a.spread)} p.p. (${pct(a.max)} − ${pct(a.min)})` },
    { id: "R9", title: "Pięć wyników w zakresie docelowym", condition: "wszystkie pięć warunków w zakresie docelowym", action: "projekt jest dobrze zbalansowany", active: a.satisfied && rows.every(r => r.band === "optimal"), severity: "info" },
    { id: "R10", title: "Potencjał optymalizacyjny", condition: "jednocześnie warunek > 90 % i warunek < 60 %", action: "poszukaj oszczędności przy wyniku poniżej 60%. O przydatności zmiany decyduje również wynik powyżej 90%", active: over90.length > 0 && under60.length > 0, severity: "info", detail: over90.length && under60.length ? `> 90 %: ${names(over90)} · < 60 %: ${names(under60)}` : undefined },
  ]

  const przesuw = get("przesuw")
  const nosnosc = get("nosnosc")
  const trzon = get("trzon")
  const stat = get("statecznosc")
  const stem = run.stem
  const bendingKnown = !run.conditions.trzon?.manual && stem?.mEd != null && stem.mRd != null && stem.mRd > 0 && stem.vEd != null && stem.vRd != null && stem.vRd > 0
  const bendingDecisive = bendingKnown && stem.mEd! / stem.mRd! >= stem.vEd! / stem.vRd!
  const hasTooth = !!run.geometry.tooth
  const roomToReduceConcrete = a.satisfied && rows.every(r => r.u <= 90)

  results.push(
    {
      id: "A1", title: "Odsadzka pionowa (ząb)",
      condition: "przesuw ogranicza projekt i ma ≥ 95 %",
      action: geo5.tooth + "\n" + toothAction(run.geometry.tooth?.depth),
      active: !!przesuw && przesuw.u >= 95 && isLimiting("przesuw"), severity: "warning",
      because: "sposób uwzględnienia zęba zależy od pozycji „Odsadzka fundamentu” w „Ustawienia”.",
      checks: ["przesuw", "obrót", "nośność podłoża", "pozostałe sprawdzenia"],
      source: "Przewodnik Inżyniera GEO5 nr 2 (Fine)",
      detail: hasTooth ? `Ząb w tym wariancie ma wymiary ${fmt(run.geometry.tooth!.width, 2)} × ${fmt(run.geometry.tooth!.depth, 2)} m` : "W odczytanej geometrii nie widać zęba.",
    },
    {
      id: "A2", title: "Szersza stopa",
      condition: "nośność podłoża ogranicza projekt i ma ≥ 95 %",
      action: geo5.toe + " · jeśli przed ścianą jest miejsce, w kopii wydłuż przednią odsadzkę.",
      active: !!nosnosc && nosnosc.u >= 95 && isLimiting("nosnosc"), severity: "warning",
      because: "szersza podstawa może rozłożyć nacisk na większą powierzchnię gruntu",
      checks: ["nośność podłoża", "mimośród", "przesuw", "obrót"],
      source: "GEO5 — analiza nośności fundamentu bezpośredniego",
      needsConfirmation: "Czy jest miejsce na poszerzenie fundamentu?",
    },
    {
      id: "A3", title: "Grubszy trzon",
      condition: "trzon ma ≥ 95 % i decyduje zginanie",
      action: geo5.stem + " · zwiększ grubość trzonu u góry (k) w kopii wariantu.",
      unknown: trzon && trzon.u >= 95 && !bendingKnown ? "Brak potwierdzonego porównania zginania i ścinania." : undefined,
      active: !!trzon && trzon.u >= 95 && bendingDecisive, severity: "warning",
      because: "grubszy trzon może przenieść większy moment zginający",
      checks: ["zginanie", "ścinanie", "dobór zbrojenia", "wszystkie pięć warunków"],
      source: "EN 1992-1-1; GEO5 — weryfikacja przekroju żelbetowego",
    },
    {
      id: "A4", title: "Lżejsza zasypka",
      condition: "stateczność ogólna ogranicza projekt i ma ≥ 95 %",
      action: geo5.fill + " · wybierz lżejszy materiał przewidziany w wariancie.",
      active: !!stat && stat.u >= 95 && isLimiting("statecznosc"), severity: "warning",
      because: "lżejszy grunt za ścianą mniej obciąża zbocze",
      checks: ["stateczność ogólna", "przesuw", "obrót", "pozostałe"],
      source: "FHWA NHI-16-027, rozdział o lekkich zasypkach",
      needsConfirmation: "Czy dostępny jest materiał o potwierdzonych parametrach?",
    },
    {
      id: "A5", title: "Cieńszy trzon",
      condition: "trzon < 60 % i żaden warunek nie przekracza 90 %",
      action: geo5.stem + " · w kopii zmniejsz k, aby rozważyć cieńszy trzon.",
      active: !!trzon && trzon.u < 60 && roomToReduceConcrete, severity: "info",
      because: "cieńszy trzon wymaga mniej betonu i zmniejsza zapas nośności badanego przekroju",
      checks: ["zginanie", "ścinanie", "otulina i rozstaw zbrojenia", "obrót", "przesuw"],
      source: "GEO5 — wymiarowanie ściany kątowej",
    },
  )
  if (!a.complete) return results.map(rule => rule.id.startsWith("A") || ["R6", "R7", "R8", "R9", "R10"].includes(rule.id)
    ? { ...rule, active: false, unknown: "Do zastosowania tej reguły brakuje pełnych, zgodnych wyników." } : rule)
  return results
}

/* ───────────────────────────── Ostrzeżenia (M17) ───────────────────────────── */

export interface Warning { level: "critical" | "warning" | "info"; title: string; text: string }

export function warnings(run: Run, a = analyze(run)): Warning[] {
  const list: Warning[] = []
  for (const r of a.failed.filter(row => row.u > 100)) list.push({ level: "critical", title: `${r.name}: warunek niespełniony`, text: `Wykorzystanie ${pct(r.u)} przekracza 100 % o ${fmt(r.u - 100)} p.p. Wymagana korekta projektu (R1).` })
  for (const r of a.rows.filter(r => r.band === "near")) list.push({ level: "warning", title: `${r.name}: blisko granicy`, text: `Wykorzystanie ${pct(r.u)}, zapas tylko ${fmt(r.reserve)} p.p. Nie zmniejszać geometrii wpływającej na ten warunek (R2).` })
  if (a.spread > 30) list.push({ level: "info", title: "Różnica wykorzystań", text: `Największe i najmniejsze wykorzystanie różnią się o ${fmt(a.spread)} p.p.` })
  for (const r of a.rows.filter(r => r.band === "strong")) list.push({ level: "info", title: `${r.name}: wykorzystanie poniżej 60%`, text: `Wykorzystanie ${pct(r.u)}. Zapas dotyczy tego sprawdzenia.` })
  for (const k of a.missing) list.push({ level: "warning", title: `Brak wyniku: ${CONDITIONS[k].name}`, text: "Uzupełnij wartość ręcznie, aby ocena była kompletna (M4)." })
  for (const message of a.reviewIssues) list.push({ level: "warning", title: "Weryfikacja odczytu", text: message })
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

/* ───────────────────────────── Plan optymalizacji (M19) ───────────────────────────── */

export type Dir = -1 | 0 | 1
export interface Effect { key: ConditionKey; name: string; u: number | null; dir: Dir; risk: boolean }
export interface PlanStep {
  key: ConditionKey
  caseLabel?: string
  source?: SourceRef
  before?: number | null
  beforeSource?: Run["source"]
  unit?: string
  kind: "fix" | "protect" | "reserve" | "relieve"
  title: string
  action: string
  why: string
  when?: string
  effects: Effect[]
  rules: string[]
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

const optionalChanges: Partial<Record<ConditionKey, { rule: string; element: string; title: string; why: string }>> = {
  przesuw: { rule: "A1", element: "Odsadzka pionowa (ząb)", title: "Ząb pod podstawą", why: "Ząb to betonowy występ pod stopą ściany. Grunt przed nim może pomóc utrzymać ścianę na miejscu." },
  nosnosc: { rule: "A2", element: "Szerokość palca", title: "Długość przedniej odsadzki", why: "Szersza podstawa może rozłożyć obciążenie ściany na większą powierzchnię gruntu." },
  trzon: { rule: "A3", element: "Grubość trzonu", title: "Grubość trzonu", why: "Grubszy trzon może przenieść większy moment zginający." },
  statecznosc: { rule: "A4", element: "Parametry zasypki", title: "Materiał zasypki", why: "Jeśli możesz zastosować lżejszą zasypkę, jej mniejszy ciężar może poprawić stateczność zbocza." },
}

function repairSteps(run: Run, a: Analysis): PlanStep[] {
  const steps: PlanStep[] = []
  const g = run.geometry
  for (const key of a.failedKeys) {
    const c = run.conditions[key], name = CONDITIONS[key].name
    if (a.conflicts.some(msg => msg.startsWith(name + ":") || msg.startsWith(name + ","))) continue
    const confirmedPdf = run.source === "pdf" && (run.reviewVersion ?? 0) >= 2 && !c.manual
    const candidates = confirmedPdf ? c.cases.filter(item => item.source && item.utilization > 100 &&
      !c.incompleteCases?.some(p => p.label === item.label) && !caseVerdictConflicts(c,item)) : []
    const worst = candidates.sort((x,y) => y.utilization - x.utilization)[0]
    const additional = (confirmedPdf || a.complete) && c.extraChecks?.find(v => !v.satisfied)
    const reported = confirmedPdf && c.reportedSections?.find(v => !v.satisfied &&
      (!worst || worst.label.startsWith(v.label + " · ")))
    const verdictOnly = confirmedPdf && c.geo5Verdict === false && !c.cases.some(item => item.ambiguous)
    if (!a.complete && !worst && !additional && !reported && !verdictOnly) continue
    const u = worst?.utilization ?? c.utilization
    const caseLabel = worst?.label ?? (reported || undefined)?.label ?? c.decisive
    let why = worst ? `${worst.label} · U = ${pct(worst.utilization, 2)}.`
      : u != null ? `${name} · U = ${pct(u, 2)}.` : verdictOnly && !reported ? `W raporcie warunek „${name}” jest niespełniony.` : ""
    if (worst?.acting != null && worst.resisting != null && key !== "statecznosc")
      why += ` ${worst.actingLabel} = ${fmt(worst.acting,2)} ${worst.unit}, ${worst.resistingLabel} = ${fmt(worst.resisting,2)} ${worst.unit}.`
    if (additional) why += ` ${additional.label} — warunek niespełniony.`
    if (reported) why += ` GEO5 oznacza przekrój „${reported.label}” jako niespełniony.`
    let element: string, action: string, before: number | null = null, unit = "m"
    switch (key) {
      case "obrot": {
        element = "Szerokość pięty"; before = g.heel
        const h = g.height != null && g.footingThickness != null ? g.height - g.footingThickness : null
        const dimensions: string[] = []
        if (h != null && h > 0) dimensions.push(`trzon o wysokości ${fmt(h, 2)} m nad stopą`)
        if (g.baseWidth != null) dimensions.push(`podstawę o szerokości ${fmt(g.baseWidth, 2)} m`)
        if (g.heel != null) dimensions.push(`piętę o wysięgu ${fmt(g.heel, 2)} m`)
        const baseline = dimensions.length ? `Ten wariant ma ${new Intl.ListFormat("pl").format(dimensions)}. ` : ""
        if (worst?.acting != null && worst.resisting != null && worst.acting > worst.resisting && worst.unit)
          why += ` Moment obracający przewyższa utrzymujący o ${fmt(worst.acting - worst.resisting, 2)} ${worst.unit}.`
        action = `${baseline}Jeśli za ścianą jest miejsce, przelicz kopię z dłuższą piętą.`
        break
      }
      case "przesuw":
        element = "Szerokość pięty"; before = g.heel
        action = "Jeśli za ścianą jest miejsce, przelicz kopię z dłuższą piętą, aby ocenić wpływ tej zmiany na przesuw."
        break
      case "nosnosc":
        element = "Szerokość palca"; before = g.toe
        action = additional && u != null && u <= 100
          ? "Jeśli przed ścianą jest miejsce, możesz wydłużyć przednią odsadzkę, co zmienia położenie środka podstawy."
          : "Jeśli przed ścianą jest miejsce, przelicz kopię z dłuższą przednią odsadzką, aby ocenić nacisk pod szerszą podstawą."
        break
      case "trzon":
        element = "Zbrojenie badanego przekroju"; unit = "mm²"
        action = /· ścinanie$/i.test(caseLabel ?? "") ? "Przelicz kopię z grubszym przekrojem w miejscu przekroczenia na ścinanie."
          : /· zginanie$/i.test(caseLabel ?? "") ? "Przelicz kopię z większym polem zbrojenia w przekroju, w którym moment przekracza nośność."
          : "Odczyt nie rozstrzyga, które sprawdzenie wymiarowania decyduje o przekroczeniu. Do wskazania konkretnej zmiany potrzebny jest szczegółowy wynik tego przekroju."
        break
      case "statecznosc":
        element = "Nachylenie terenu za ścianą"; unit = "°"
        if (/^Teren za konstrukcją\s+(?:jest\s+)?(?:poziomy|płaski)[.!]?$/iu.test(run.terrain?.trim() ?? "")) {
          element = "Parametry zasypki"; unit = ""
          action = "Teren za ścianą jest poziomy. Jeśli dopuszczono inną zasypkę, przelicz kopię z jej parametrami dla tej samej fazy i metody."
        } else {
          action = "Jeśli za ścianą jest skarpa i można zmienić jej nachylenie, przelicz kopię z łagodniejszą skarpą tą samą metodą."
        }
        break
    }
    steps.push({ key, caseLabel,
      kind:"fix", title:`Próba w GEO5 — ${name.toLowerCase()}`, why:why.trim(), action, element, before, beforeSource: run.source, unit,
      source:worst?.source ?? (additional || reported || undefined)?.source, direction: key === "statecznosc" ? "decrease" : "increase",
      rules:u != null && u > 100 ? ["R1"] : [], effects:[] })
  }
  return steps
}

export function optimizationPlan(run: Run, a = analyze(run), rules = evaluateRules(run, a)): Plan {
  const active = rules.filter(r => r.active).map(r => r.id)
  const plan: Plan = { status: "incomplete", headline: analysisStatusLabel[a.status], diagnosis: [], steps: [], hints: [], rules: active }
  plan.diagnosis.push({ label: "Ocena", value: plan.headline, tone: a.satisfied ? "ok" : "warn" })
  if (a.status === "failed") {
    plan.steps = repairSteps(run,a)
    if (plan.steps.length) {
      plan.status = "fix"
      plan.headline = "Niespełnione warunki: " + a.failedKeys.map(k => CONDITIONS[k].name.toLowerCase()).join(", ") + "."
      plan.hints = [...a.reviewIssues, ...dataHints(run)]
      return plan
    }
  }
  if (!a.complete) {
    const known = a.failedKeys.map(k => CONDITIONS[k].name.toLowerCase()).join(", ")
    plan.headline = known ? `Niespełnione: ${known}. Dla części sprawdzeń brakuje wyniku lub liczby są ze sobą sprzeczne.`
      : a.conflicts.length ? "Dane liczbowe i werdykt GEO5 są sprzeczne. Sprawdź wskazane przypadki." : "Brakuje danych do oceny wszystkich warunków. Poniżej podano, których wyników brakuje."
    plan.hints = a.reviewIssues
    return plan
  }
  if (run.failedDimensioningRows?.length) {
    plan.status = "fix"
    plan.headline = "Raport wskazuje niespełnione przekroje konstrukcji."
    return plan
  }
  plan.hints = dataHints(run)
  const limitingNames = a.limiting.map(r => r.name.toLowerCase()).join(", ")
  plan.diagnosis.push({ label: "Najwyższe wykorzystanie procentowe", value: limitingNames, tone: "info" })
  if (a.satisfied && active.includes("R9")) {
    plan.status = "balanced"
    plan.headline = "Wszystkie pięć warunków jest spełnionych. Wykorzystanie w każdym sprawdzeniu mieści się między 75% a 95%."
    return plan
  }
  const near = a.rows.filter(r => r.band === "near")
  plan.status = near.length ? "protect" : "optimize"
  plan.headline = `Wszystkie pięć warunków jest spełnionych. Najbliżej granicy 100%: ${limitingNames} (${pct(a.max)}).`
  for (const row of near) {
    const option = optionalChanges[row.key]
    if (!option || !active.includes(option.rule)) continue
    plan.steps.push({
      key: row.key, kind: "protect", title: option.title, why: option.why, element: option.element,
      before: row.key === "nosnosc" ? run.geometry.toe : row.key === "przesuw" ? run.geometry.tooth?.depth : undefined,
      caseLabel: run.conditions[row.key].decisive, action: "", direction: "increase", rules: [option.rule], effects: [],
    })
  }
  if (active.includes("A5")) {
    plan.steps.push({
      key: "trzon", kind: "reserve", title: "Mniej betonu w trzonie", element: "Grubość trzonu",
      why: `Wymiarowanie trzonu daje ${pct(run.conditions.trzon.utilization)}. Jeśli chcesz zmniejszyć zużycie betonu, możesz wypróbować cieńszy trzon w kopii ściany.`,
      before: run.geometry.stemTop, direction: "decrease", action: "", rules: ["A5"], effects: [],
    })
  }
  return plan
}

/** Wskazówka o udziale sił ma sens wyłącznie dla jednoznacznie rozpoznanej tabeli przypadku. */
export function dataHints(run: Run): string[] {
  const out: string[] = []
  const sliding = run.conditions.przesuw
  const tables = run.forces.filter(t => `${t.title} · ${t.combo}` === sliding?.decisive)
  if (!sliding?.manual && tables.length === 1) {
    const t = tables[0]
    const positive = t.rows.filter(r => r.fhor > 0)
    const total = positive.reduce((sum, r) => sum + r.fhor, 0)
    const water = positive.filter(r => /wod/i.test(r.name) && !/wyp/i.test(r.name)).reduce((sum, r) => sum + r.fhor, 0)
    if (total > 0 && water > 0) out.push(`${t.title} · ${t.combo} (str. ${t.page}): parcie wody wynosi ${fmt(water, 2)} kN/m i stanowi ${pct(water / total * 100)} sumy dodatnich poziomych składowych tej tabeli.`)
  }
  const b = run.bearing
  if (b.e != null && b.eAlw != null && b.eAlw > 0) out.push(`Raport podaje mimośród ${fmt(b.e, 3)} i wartość dopuszczalną ${fmt(b.eAlw, 3)}.`)
  if (run.stem?.asProv != null && run.stem.asReq != null) out.push(`Pole zbrojenia w przekroju ${run.stem.section}: przyjęte ${fmt(run.stem.asProv, 1)} mm², wymagane ${fmt(run.stem.asReq, 1)} mm².`)
  return out
}

/* ───────────────────────────── Porównanie wariantów (M20) ───────────────────────────── */

import { modelDifferences, surchargeGaps, type ModelDifference } from "./scenarioReview"
import { compareScope, difference, outcome, type ConditionScope } from "./caseComparison"

type ChangeRating = "better" | "worse" | "same" | "unknown"
interface ComparisonCriterion { label: string; a: string; b: string; result: ChangeRating }

export interface Comparison {
  rows: Array<{ key: ConditionKey; name: string; a: number | null; b: number | null; delta: number | null;
    pdfDelta: number | null; left: ReturnType<typeof outcome>; right: ReturnType<typeof outcome>; scope: ConditionScope }>
  canCompareSpread: boolean
  spreadA: number | null
  spreadB: number | null
  minReserveA: number | null
  minReserveB: number | null
  satisfiedA: boolean
  satisfiedB: boolean
  geometry: Array<{ label: string; a: number | null; b: number | null; unit: string }>
  heading: string
  verdict: string
  better: "A" | "B" | "none"
  criteria: ComparisonCriterion[]
  changes: string[]
  inputChanges: ModelDifference[]
  inputGaps: string[]
  caseChanges: string[]
}

function criterion(label: string, a: number | null, b: number | null, lowerBetter: boolean, unit = "", digits = 1): ComparisonCriterion {
  const render = (n: number | null) => n == null ? "brak oceny" : fmt(n, digits) + unit
  const result: ChangeRating = a == null || b == null ? "unknown" : a === b ? "same" : (b < a) === lowerBetter ? "better" : "worse"
  return { label, a: render(a), b: render(b), result }
}

export function compare(A: Run, B: Run): Comparison {
  const aa = analyze(A), bb = analyze(B)
  const scope = compareScope(A, B)
  const sameScope = scope.every(s => s.aligned)
  const rows = scope.map(s => {
    const left = outcome(A,s.key), right = outcome(B,s.key)
    return { key: s.key, name: CONDITIONS[s.key].name, a: left.current, b: right.current, left, right, scope: s,
      delta: s.aligned ? difference(left.current, right.current) : null,
      pdfDelta: s.aligned ? difference(left.pdf, right.pdf) : null }
  })
  const hasCorrection = rows.some(r => (A.source === "pdf" && r.left.manual) || (B.source === "pdf" && r.right.manual))
  const spreadA = aa.complete ? aa.spread : null, spreadB = bb.complete ? bb.spread : null
  const minReserveA = aa.complete ? 100 - aa.max : null, minReserveB = bb.complete ? 100 - bb.max : null
  const criteria: ComparisonCriterion[] = [
    criterion("Niespełnione warunki", aa.complete ? aa.failedKeys.length : null, bb.complete ? bb.failedKeys.length : null, true, "/5", 0),
    criterion("Najmniejszy zapas", minReserveA, minReserveB, false, " p.p."),
    criterion("Rozrzut wykorzystań", spreadA, spreadB, true, " p.p."),
    criterion("W zakresie 75–95%", aa.complete ? aa.inTarget : null, bb.complete ? bb.inTarget : null, false, "/5", 0),
  ]
  if (aa.failedSections.length || bb.failedSections.length) criteria.push(criterion(
    "Przekroje oznaczone w PDF jako niespełnione",
    A.failedDimensioningRows ? aa.failedSections.length : null, B.failedDimensioningRows ? bb.failedSections.length : null, true, "", 0))
  const areaKnown = A.geometry.area != null && B.geometry.area != null
  if (areaKnown) criteria.push(criterion("Pole przekroju", A.geometry.area, B.geometry.area, true, " m²", 2))
  const changed = modelDifferences(A, B)
  const changes = changed.map(c => `${c.label}: ${c.before} → ${c.after}`)
  const inputGaps = [A,B].flatMap((run,i) => surchargeGaps(run).map(gap => (i ? "Po zmianie" : "Przed zmianą") + " · " + gap))
  changes.push(...inputGaps)
  const caseChanges: string[] = []
  for (const k of CONDITION_KEYS) {
    const first = A.conditions[k], second = B.conditions[k]
    if (rows.find(row => row.key === k)?.scope.aligned && aa.complete && bb.complete && !first.manual && !second.manual && first.decisive && second.decisive && first.decisive !== second.decisive) {
      caseChanges.push(`${CONDITIONS[k].name}: ${first.decisive} → ${second.decisive}.`)
    }
  }
  const geometry = [
    { label: "Wysokość ściany", a: A.geometry.height, b: B.geometry.height, unit: "m" },
    { label: "Szerokość podstawy", a: A.geometry.baseWidth, b: B.geometry.baseWidth, unit: "m" },
    { label: "Szerokość pięty", a: A.geometry.heel, b: B.geometry.heel, unit: "m" },
    { label: "Szerokość palca", a: A.geometry.toe, b: B.geometry.toe, unit: "m" },
    { label: "Grubość trzonu (góra)", a: A.geometry.stemTop, b: B.geometry.stemTop, unit: "m" },
    { label: "Grubość trzonu (dół)", a: A.geometry.stemBottom, b: B.geometry.stemBottom, unit: "m" },
    { label: "Grubość stopy", a: A.geometry.footingThickness, b: B.geometry.footingThickness, unit: "m" },
    { label: "Głębokość zęba", a: A.geometry.tooth?.depth ?? null, b: B.geometry.tooth?.depth ?? null, unit: "m" },
    { label: "Szerokość zęba", a: A.geometry.tooth?.width ?? null, b: B.geometry.tooth?.width ?? null, unit: "m" },
    { label: "Pole przekroju", a: A.geometry.area, b: B.geometry.area, unit: "m²" },
  ]
  const failures = (a: Analysis) => [
    ...a.failedKeys.map(k => CONDITIONS[k].name.toLowerCase()),
    ...(a.failedSections.length > 2 ? [`przekroje konstrukcji (${a.failedSections.length})`] : a.failedSections.map(s => s.row)),
  ].join(", ")
  const sameProject = !A.meta.task || !B.meta.task || A.meta.task.trim().toLocaleLowerCase("pl") === B.meta.task.trim().toLocaleLowerCase("pl")
  const paired = B.parentId === A.id || A.parentId === B.id || (!!A.meta.task.trim() && !!B.meta.task.trim() && sameProject)
  let better: Comparison["better"] = "none"
  let heading: string, verdict: string
  if (!sameScope) {
    const comparable = rows.filter(r => r.scope.aligned && r.delta != null)
    const different = rows.filter(r => !r.scope.aligned).map(r => r.name.toLowerCase()).join("”, „")
    heading = comparable.length ? `Porównanie częściowe · ${comparable.length} z ${rows.length} warunków` : "Brakuje wspólnych wyników"
    verdict = `Raporty różnią się zakresem lub brakuje części wyników. Dotyczy to pozycji „${different}”. ` +
      (bb.status === "failed" ? `Po zmianie niespełnione są: ${failures(bb)}.` : "Poniżej możesz zobaczyć, które wyniki udało się połączyć.")
    for (const c of criteria) c.result = "unknown"
  } else if (!aa.complete || !bb.complete) {
    heading = "Brakuje danych do pełnego porównania"
    verdict = `Przed zmianą: ${analysisStatusLabel[aa.status].toLowerCase()}. Po zmianie: ${analysisStatusLabel[bb.status].toLowerCase()}. ` +
      (aa.status === "failed" ? `Przed zmianą warunku nie spełniały: ${failures(aa)}. ` : "") +
      (bb.status === "failed" ? `Po zmianie warunku nie spełniają: ${failures(bb)}. ` : "") +
      "Wyniki dostępne w obu wariantach znajdziesz poniżej."
  } else if (inputGaps.length || hasCorrection) {
    heading = "Brakuje podstaw do wyboru wariantu"
    verdict = [...inputGaps, ...(hasCorrection ? ["Co najmniej jeden wynik wpisano ręcznie. W tabeli poniżej widać wpis i odczyt z PDF."] : [])].join(" ")
    for (const c of criteria) c.result = "unknown"
  } else if (!aa.satisfied && !bb.satisfied) {
    heading = "W obu wariantach są niespełnione sprawdzenia"
    verdict = `Przed zmianą: ${failures(aa)}. Po zmianie: ${failures(bb)}.`
  } else if (!paired || !sameProject) {
    heading = "Wyniki dwóch osobnych wariantów"
    verdict = "Brakuje informacji, że oba warianty dotyczą tej samej zmiany w GEO5. Tabela pokazuje ich wartości obok siebie."
  } else if (aa.satisfied !== bb.satisfied) {
    better = bb.satisfied ? "B" : "A"
    heading = bb.satisfied ? "Po zmianie wszystkie pięć warunków jest spełnionych" : "Po zmianie pojawiło się przekroczenie"
    verdict = bb.satisfied ? `Przed zmianą wymagania nie były spełnione dla: ${failures(aa)}.` : `Przed zmianą wszystkie warunki były spełnione. Po zmianie wymagania nie są spełnione dla: ${failures(bb)}.`
  } else {
    const changedCriteria = criteria.filter(c => c.result === "better" || c.result === "worse")
    const gains = changedCriteria.some(c => c.result === "better"), losses = changedCriteria.some(c => c.result === "worse")
    const values = changedCriteria.map(c => `${c.label}: ${c.a} → ${c.b}`).join(". ")
    if (!changedCriteria.length) {
      heading = "Oba warianty spełniają warunki"
      verdict = "Liczby w podsumowaniu są takie same przed zmianą i po niej."
    } else {
      if (!(gains && losses)) better = gains ? "B" : "A"
      heading = gains && losses ? "Oba warianty spełniają warunki. Zmiana ma zalety i wady." :
        gains ? "Oba warianty spełniają warunki. Korzystniej wypada wariant po zmianie." :
        "Oba warianty spełniają warunki. Korzystniej wypada wariant przed zmianą."
      verdict = values + "."
    }
  }
  const canCompareSpread = paired && sameProject && sameScope && aa.complete && bb.complete && !hasCorrection && inputGaps.length === 0
  return { rows, canCompareSpread, spreadA, spreadB, minReserveA, minReserveB, satisfiedA: aa.satisfied, satisfiedB: bb.satisfied,
    geometry, heading, verdict, better, criteria, changes, caseChanges, inputChanges: changed, inputGaps }
}

/* ───────────────────────────── Analiza wrażliwości (M21–M24) ───────────────────────────── */
import { PARAMS, reviewScenario, type ParamId, type Role, type ScenarioReview } from "./scenarioReview"

export { PARAMS, scenarioParams, detectScenario } from "./scenarioReview"
export type { ParamId, ScenarioParams } from "./scenarioReview"

export interface SensitivityCell { param: ParamId; side: "minus" | "plus"; key: ConditionKey; delta: number | null; runId?: string; pdfDelta: number | null; exclusion?: string }

export interface SeriesChoices {
  runs?: Partial<Record<Role, string>>
  targets?: Partial<Record<ParamId, string>>
}

export interface SensitivityResult {
  cells: SensitivityCell[]
  reviews: Array<{ run: Run; review: ScenarioReview; scope: ConditionScope[] }>
  roles: Array<{ role: Role; candidates: Run[]; selected?: string }>
  targets: Array<{ param: ParamId; values: Array<{ id: string; label: string }>; selected?: string }>
  ranking: Array<{ param: ParamId; label: string; maxAbs: number | null; key: ConditionKey | null; side: "minus" | "plus" | null; delta: number | null; runId?: string; range: string; available: number; included: number }>
}

function reviewedData(run: Run): boolean {
  if (run.source !== "pdf") return false
  // Kwalifikacja odczytu dotyczy oryginalnych wyników. Korekty sprawdzamy
  // oddzielnie dla każdej komórki, również po przekroczeniu progu 100%.
  const conditions = { ...run.conditions }
  for (const k of CONDITION_KEYS) {
    const value = outcome(run,k)
    if (value.manual) conditions[k] = { ...conditions[k], manual: false, correction: undefined, utilization: value.pdf }
  }
  const a = analyze({ ...run, conditions })
  return a.complete && (a.status === "passed" || a.status === "failed")
}

export function sensitivity(nominal: Run, runs: Run[], choices: SeriesChoices = {}): SensitivityResult {
  const baselineOK = reviewedData(nominal)
  const reviews = runs.filter(r => r.id !== nominal.id).map(run => {
    const scope = compareScope(nominal, run)
    let review = reviewScenario(nominal, run, scope)
    if (review.state === "eligible" && (!baselineOK || !reviewedData(run))) {
      review = { ...review, state: "unknown", role: undefined, reason: baselineOK ? "Weryfikacji wymagają wyniki wariantu." : "Weryfikacji wymagają wyniki nominalne." }
    }
    return { run, review, scope }
  })
  const cells: SensitivityCell[] = []
  const roles: SensitivityResult["roles"] = []
  const targets: SensitivityResult["targets"] = []
  const ranking: SensitivityResult["ranking"] = []
  for (const param of PARAMS) {
    const qualified = reviews.filter(r => r.review.state === "eligible" && r.review.param === param.id)
    const targetNames = new Map(qualified.map(r => [r.review.target!, r.review.targetLabel!]))
    const targetValues = [...targetNames].map(([id,label]) => ({ id, label })).sort((a,b) => a.label.localeCompare(b.label, "pl"))
    const chosenTarget = choices.targets?.[param.id]
    const target = targetValues.length === 1 ? targetValues[0].id : chosenTarget && targetNames.has(chosenTarget) ? chosenTarget : undefined
    targets.push({ param: param.id, values: targetValues, selected: target })
    const entry: SensitivityResult["ranking"][number] = { param: param.id, label: param.short, maxAbs: null, key: null, side: null, delta: null, available: 0, included: 0, range: "" }
    const ranges: string[] = []
    for (const side of ["minus", "plus"] as const) {
      const role = param[side]
      const group = qualified.filter(r => r.review.role === role && r.review.target === target)
      const chosen = group.length === 1 ? group[0] : group.find(r => r.run.id === choices.runs?.[role])
      roles.push({ role, candidates: group.map(r => r.run), selected: chosen?.run.id })
      const before = entry.included
      for (const key of CONDITION_KEYS) {
        const base = outcome(nominal,key), other = chosen && outcome(chosen.run,key)
        const pdfDelta = other ? difference(base.pdf, other.pdf) : null
        let exclusion: string | undefined
        if (other) {
          if (base.manual || other.manual) {
            const where = [base.manual && "raporcie nominalnym", other.manual && "wariancie"].filter(Boolean).join(" i ")
            exclusion = `Niezweryfikowana korekta w ${where}.`
          } else if (!base.source || !other.source || pdfDelta == null) exclusion = "Brak wyniku ze wskazanym źródłem PDF."
        }
        const delta = exclusion ? null : pdfDelta
        cells.push({ param: param.id, side, key, delta, pdfDelta, exclusion, runId: chosen?.run.id })
        if (delta != null) entry.included++
        if (delta != null && (entry.maxAbs == null || Math.abs(delta) > entry.maxAbs)) {
          Object.assign(entry, { maxAbs: Math.abs(delta), key, side, delta, runId: chosen!.run.id })
        }
      }
      if (chosen && entry.included > before) {
        entry.available++
        const { from, to, targetLabel } = chosen.review
        ranges.push(`${targetLabel}: ${fmt(from, 2)} → ${fmt(to, 2)} ${param.unit}`)
      }
    }
    entry.range = ranges.join(" · ")
    ranking.push(entry)
  }
  ranking.sort((a, b) => (b.maxAbs ?? -1) - (a.maxAbs ?? -1))
  return { cells, ranking, reviews, roles, targets }
}

export const SCENARIO_LABEL: Record<Run["scenario"], string> = {
  nominal: "Nominalny", "phi-": "φ − 2°", "phi+": "φ + 2°", "water-": "ZW − 1 m", "water+": "ZW + 1 m",
  "q-": "q − 20%", "q+": "q + 20%", "c-": "c −", "c+": "c +", variant: "Inny wariant", none: "Bez przypisania",
}
