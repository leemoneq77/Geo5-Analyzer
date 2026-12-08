import { caseVerdictConflicts, fmt, pct } from "@/domain/assessment/analysis"
import type { CheckCase, ConditionKey, Run } from "@/domain/types"
import { caseLabel, CaseSources, physicalValue } from "./ReadReview"

function changeText(before: number, after: number) {
  if (before === after) return "pozostaje bez zmiany"
  const direction = after > before ? "rośnie" : "maleje"
  return before === 0 ? `${direction} od zera` : `${direction} o ${fmt(Math.abs((after - before) / before) * 100)}%`
}

function combinationGroup(label: string) {
  const match = /^(.*?)(?:kombinacja|combination)\s*\d+\s*$/i.exec(label)
  return match ? match[1].trim() : null
}

function hasOperands(item: CheckCase): item is CheckCase & { acting: number; resisting: number; unit: string } {
  return item.acting != null && Number.isFinite(item.acting) && item.acting >= 0
    && item.resisting != null && Number.isFinite(item.resisting) && item.resisting > 0 && Boolean(item.unit)
}

function evidenceLine(item: CheckCase, key: ConditionKey, label: string) {
  if (!hasOperands(item) || (key === "statecznosc" && item.actingLabel !== "SF_req")) return `${label} — U = ${pct(item.utilization, 2)}`
  if (item.actingLabel === "SF_req") return `${label} — SF wymagany / SF = ${physicalValue(item.acting)} / ${physicalValue(item.resisting)}, U = ${pct(item.utilization, 2)}`
  return `${label} — ${physicalValue(item.acting)} / ${physicalValue(item.resisting)} × 100% ≈ ${pct(item.utilization, 2)} (obie wartości w ${item.unit})`
}

function explain(run: Run, key: ConditionKey): { statements: string[]; evidence: CheckCase[] } {
  const c = run.conditions[key]
  const name = (item: CheckCase) => caseLabel(c.cases, item)
  if (c.manual || run.source === "manual") {
    return { statements: ["Wartość pochodzi z ręcznego wpisu. Do wyjaśnienia wyboru kombinacji potrzebne są jej potwierdzone wyniki z raportu."], evidence: [] }
  }
  if ((run.reviewVersion ?? 0) < 2) {
    return { statements: ["Ten odczyt zapisano w starszej wersji. Wczytaj PDF ponownie, aby zweryfikować kompletność przypadków."], evidence: [] }
  }
  const partial = c.incompleteCases ?? []
  if (c.reportedSections?.length && !partial.length && c.utilization == null) {
    return { statements: ["GEO5 podaje dla części przekrojów werdykt bez pełnej pary sił lub momentów. Największe U całego trzonu pozostaje nieznane. Rozpoznane liczby i werdykty są pokazane osobno."], evidence: [] }
  }
  if (c.utilization == null || partial.length || run.issues.some(i => i.level === "error" && i.field === key)) {
    const items = partial.map(item => `${item.label} (${item.missing.join(", ")})`)
    return {
      statements: [items.length ? `Nie można jeszcze wskazać przypadku decydującego. Do sprawdzenia w PDF: ${items.join(" oraz ")}.` : "Ocena tego warunku czeka na uzupełnienie danych źródłowych."],
      evidence: [],
    }
  }
  const ordered = [...c.cases].filter(item => Number.isFinite(item.utilization)).sort((a, b) => b.utilization - a.utilization)
  const first = ordered[0]
  if (!first) return { statements: ["Brak przypadków źródłowych do objaśnienia tej wartości."], evidence: [] }
  const negativeCheck = c.extraChecks?.find(check => !check.satisfied)
  const verdictConflict = (c.geo5Verdict === false && first.utilization <= 100)
    || (c.geo5Verdict === true && first.utilization > 100)
    || ordered.some(item => caseVerdictConflicts(c, item))
  if (negativeCheck || verdictConflict) {
    const reason = negativeCheck ? `Negatywny wynik sprawdzenia „${negativeCheck.label}” wymaga uwzględnienia obok U.` : "Tekstowy werdykt GEO5 i obliczone wykorzystanie wymagają uzgodnienia na stronie źródłowej."
    return { statements: [reason, `Największe odczytane U wynosi ${pct(first.utilization, 2)} (${name(first)}).`], evidence: [first] }
  }
  const tied = ordered.filter(item => item.utilization === first.utilization)
  if (tied.length > 1) {
    const statements = [`Wspólne maksimum ${pct(first.utilization, 2)} mają przypadki: ${tied.map(name).join(" oraz ")}.`]
    if (key === "przesuw") {
      for (const item of tied.filter(hasOperands)) {
        statements.push(`${name(item)} — zapas siły: ${physicalValue(item.resisting)} − ${physicalValue(item.acting)} = ${physicalValue(item.resisting - item.acting)} ${item.unit}.`)
      }
    }
    return { statements, evidence: tied }
  }
  const statements: string[] = []
  const runnerUp = ordered[1]
  if (runnerUp) {
    statements.push(`${name(first)} ma największe wykorzystanie (${pct(first.utilization, 2)}). Kolejny wynik w rankingu (${name(runnerUp)}) wynosi ${pct(runnerUp.utilization, 2)}. Różnica między nimi wynosi ${fmt(first.utilization - runnerUp.utilization, 2)} p.p.`)
  } else {
    statements.push(`Odczytano jeden kompletny przypadek: ${name(first)}, U = ${pct(first.utilization, 2)}.`)
  }

  if (runnerUp && (key === "przesuw" || key === "obrot") && hasOperands(first) && hasOperands(runnerUp)) {
    const group = combinationGroup(first.label)
    const groupRows = ordered.filter(item => combinationGroup(item.label) === group)
    const sameAnalysis = first.scopeId || runnerUp.scopeId ? first.scopeId === runnerUp.scopeId
      : new Set(groupRows.map(item => item.label)).size === groupRows.length
    if (sameAnalysis && group !== null && group === combinationGroup(runnerUp.label) && first.unit === runnerUp.unit
        && first.actingLabel === runnerUp.actingLabel && first.resistingLabel === runnerUp.resistingLabel) {
      const action = key === "przesuw" ? "siła przesuwająca" : "moment obracający"
      const resistance = key === "przesuw" ? "siła utrzymująca" : "moment utrzymujący"
      const cause = first.acting < runnerUp.acting && first.resisting < runnerUp.resisting
        ? "Opór maleje proporcjonalnie bardziej niż działanie, dlatego wykorzystanie rośnie."
        : "Stosunek działania do oporu jest większy w przypadku decydującym."
      statements.push(`Przy przejściu z „${name(runnerUp)}” do „${name(first)}” ${action} ${changeText(runnerUp.acting, first.acting)}, a ${resistance} ${changeText(runnerUp.resisting, first.resisting)}. ${cause}`)
    }
  }

  if (key === "przesuw" && hasOperands(first)) {
    const margin = first.resisting - first.acting
    statements.push(`Zapas siły na przesuw w tym przypadku: ${physicalValue(first.resisting)} − ${physicalValue(first.acting)} = ${physicalValue(margin)} ${first.unit}. Zapas wykorzystania wynosi ${fmt(100 - first.utilization)} p.p.`)
  }
  return { statements, evidence: runnerUp ? [runnerUp, first] : [first] }
}

export function CaseExplanation({ run, conditionKey }: { run: Run; conditionKey: ConditionKey }) {
  const { statements, evidence } = explain(run, conditionKey)
  return <details className="rounded-lg border border-primary/25 bg-muted/30 p-4 text-sm">
    <summary className="cursor-pointer font-semibold">Dlaczego ten przypadek decyduje?</summary>
    <div className="mt-3 space-y-3">
      {statements.map(text => <p className="leading-relaxed" key={text}>{text}</p>)}
      {evidence.map((item, i) => <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2" key={item.id ?? i}>
        <span className="tabular-nums">{evidenceLine(item, conditionKey, caseLabel(run.conditions[conditionKey].cases, item))}</span>
        <CaseSources runId={run.id} item={item} />
      </div>)}
    </div>
  </details>
}
