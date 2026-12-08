import { CONDITION_KEYS, type CheckCase, type ConditionKey, type ConditionResult, type Run, type SourceRef } from "../types"
import { dimensioningRow } from "../report/dimensioning"
import { CONDITIONS } from "../assessment/conditions"

const normalize = (s: string) => s.normalize("NFC").trim().toLocaleLowerCase("pl")
  .replace(/\s+/g, " ").replace(/(\d+)[,.](\d+)/g, (_, a, b) => String(Number(a + "." + b)))

interface CaseEntry {
  label: string
  value?: CheckCase
  incomplete?: boolean
  source?: SourceRef
}

function caseGroups(run: Run, key: ConditionKey) {
  const c = run.conditions[key]
  const groups = new Map<string, CaseEntry[]>()
  // Etykiety parsera zawierają fazę, analizę, kombinację, przekrój i mechanizm
  // właściwe dla danego warunku. ID porządkowe i strony są lokalne dla pliku.
  function add(entry: CaseEntry, combinations: string[] = []) {
    const module = key === "statecznosc" ? "Stateczność zbocza" : run.meta.program
    const id = JSON.stringify([normalize(module), key, normalize(entry.label), combinations.map(normalize).sort()])
    const group = groups.get(id) ?? []
    group.push(entry)
    groups.set(id, group)
  }
  for (const item of c.cases) {
    const combinations = key === "trzon" ? item.combinations ?? [...new Set(run.forces
      .filter(t => (" · " + item.label + " · ").includes(" · " + t.title + " · ")).map(t => t.combo))] : []
    add({ label: item.label, value: item, source: item.source }, combinations)
  }
  for (const item of c.incompleteCases ?? []) {
    if (!item.missing.includes("powtórzony opis przypadku")) add({ label: item.label, incomplete: true, source: item.source })
  }
  for (const item of c.reportedSections ?? []) add({ label: item.label + " · werdykt przekroju", source: item.source })
  for (const check of c.extraChecks ?? []) {
    const scope = check.scopeLabel ?? (c.cases.length === 1 ? c.cases[0].label : "")
    const mechanism = check.label.startsWith("Mimośród |e|") ? "Mimośród |e|" : check.label
    add({ label: [scope, mechanism].filter(Boolean).join(" · "), source: check.source, incomplete: !scope })
  }
  return groups
}

export interface ConditionScope {
  key: ConditionKey
  aligned: boolean
  common: Array<{ a: CheckCase; b: CheckCase }>
  notes: string[]
}

/** Korzysta z tej samej tożsamości przypadku co porównanie wariantów. */
export function markRepeatedCaseResults(run: Run, key: ConditionKey) {
  const c = run.conditions[key]
  for (const group of caseGroups(run, key).values()) {
    if (group.length < 2) continue
    for (const { value } of group) {
      if (!value || value.ambiguous) continue
      value.ambiguous = true
      if (value.source) {
        const reason = "powtórzony opis przypadku"
        ;(c.incompleteCases ??= []).push({ label: value.label, missing: [reason], source: value.source })
        run.issues.push({ level: "error", field: key, source: value.source,
          message: `${CONDITIONS[key].name} · ${value.label} (str. ${value.source.page}) — ${reason}.` })
      }
      const manual = c.manual ?? (!!c.correction && c.utilization !== c.correction.original)
      c.geo5Verdict = null
      if (!manual) c.utilization = null
      if (manual || c.pdfUtilization !== undefined || c.correction) c.pdfUtilization = null
      delete c.decisiveId
      delete c.decisive
      delete c.source
    }
  }
}

export function compareScope(a: Run, b: Run): ConditionScope[] {
  return CONDITION_KEYS.map(key => {
    const left = caseGroups(a, key), right = caseGroups(b, key)
    const common: ConditionScope["common"] = [], notes: string[] = []
    for (const id of new Set([...left.keys(), ...right.keys()])) {
      const x = left.get(id) ?? [], y = right.get(id) ?? []
      const entry = x[0] ?? y[0]
      if (x.length > 1 || y.length > 1) {
        for (const [side, group] of [["przed zmianą", x], ["po zmianie", y]] as const) {
          if (group.length < 2) continue
          const readings = group.map(item => [item.value && item.value.utilization.toLocaleString("pl-PL") + "%", item.source && "str. " + item.source.page].filter(Boolean).join(" · "))
          notes.push(`${entry.label} (${side}) — powtórzony opis, do wyjaśnienia: ${readings.join("; ")}.`)
        }
      } else if (!x.length || !y.length) {
        const side = x.length ? "przed zmianą" : "po zmianie"
        const u = entry.value?.utilization
        const detail = [u == null ? "" : u.toLocaleString("pl-PL") + "%", entry.source && "str. " + entry.source.page].filter(Boolean).join(", ")
        notes.push(`${entry.label} · tylko w wariancie ${side}${detail ? " (" + detail + ")" : ""}.`)
      } else if (x.length !== 1 || y.length !== 1 || x[0].incomplete || y[0].incomplete) {
        notes.push(`${entry.label} — w raporcie brakuje części danych lub ten sam opis pojawia się kilka razy.`)
      } else if (x[0].value && y[0].value) {
        common.push({ a: x[0].value, b: y[0].value })
      }
    }
    if ((a.source === "pdf" || b.source === "pdf") && !common.length && !notes.length)
      notes.push("Brakuje nazw i wyników poszczególnych sprawdzeń.")
    return { key, aligned: !notes.length, common, notes }
  })
}

export function outcome(run: Run, key: ConditionKey) {
  const c = run.conditions[key]
  const manual = run.source === "manual" || (c.manual ?? (!!c.correction && c.correction.original !== c.utilization))
  const pdf = run.source !== "pdf" ? null : c.pdfUtilization !== undefined ? c.pdfUtilization
    : c.correction ? c.correction.original : manual ? null : c.utilization
  return { pdf, current: c.utilization, manual, source: c.source }
}

export function refreshedPdfCondition(previous: ConditionResult, fresh: ConditionResult): ConditionResult {
  if (!previous.manual && !previous.correction) return fresh
  const manual = previous.manual ?? (!!previous.correction && previous.utilization !== previous.correction.original)
  return { ...fresh, pdfUtilization: fresh.utilization, utilization: manual ? previous.utilization : fresh.utilization,
    manual, correction: previous.correction }
}

export function stemComparisonNote(a: Run, b: Run, scope: ConditionScope) {
  if (scope.key !== "trzon" || scope.aligned) return null
  function directions(run: Run) {
    const rows = [...(run.dimensioningVerdicts ?? []).map(c => c.row), ...run.conditions.trzon.cases.map(c => dimensioningRow(c.label) ?? "")]
    return { simple: rows.some(r => /trzonu\s*[-–]\s*zbrojenie (przednie|tylne)/i.test(r)),
      qualified: rows.some(r => /trzonu\s*[-–]\s*(pionowe|poziome) zbrojenie/i.test(r)) }
  }
  const left = directions(a), right = directions(b)
  const oriented = right.qualified && !left.qualified && left.simple ? "B" : left.qualified && !right.qualified && right.simple ? "A" : ""
  if (!oriented) return null
  return `W wariancie ${oriented === "B" ? "po zmianie" : "przed zmianą"} GEO5 osobno sprawdza pręty pionowe i poziome. Drugi raport podaje tylko stronę ściany (przód lub tył). Nie wiadomo więc, które wyniki dotyczą tych samych prętów.`
}

export const difference = (a: number | null, b: number | null) =>
  a != null && b != null && Number.isFinite(a) && Number.isFinite(b) ? b - a : null
