/* M20 · Porównanie dwóch wariantów (przed / po zmianie w GEO5). */
import { analysisStatusLabel, analyze, fmt, type Analysis } from "../assessment/analysis"
import { CONDITIONS } from "../assessment/conditions"
import { CONDITION_KEYS, type ConditionKey, type Run } from "../types"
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
