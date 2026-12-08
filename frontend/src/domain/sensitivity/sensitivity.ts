/* M21–M24 · Analiza wrażliwości: wpływ jednego parametru na pięć warunków. */
import { analyze, fmt } from "../assessment/analysis"
import { compareScope, difference, outcome, type ConditionScope } from "../comparison/caseComparison"
import { CONDITION_KEYS, type ConditionKey, type Run } from "../types"
import { PARAMS, reviewScenario, type ParamId, type Role, type ScenarioReview } from "../comparison/scenarioReview"

export { PARAMS, scenarioParams, detectScenario } from "../comparison/scenarioReview"
export type { ParamId, ScenarioParams } from "../comparison/scenarioReview"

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
