/*
 * Ocena warunku krok po kroku na liczbach z raportu: co sprawdza GEO5, wzór,
 * wartości z decydującego przypadku, obliczenie, pasmo i wniosek.
 */
import { caseVerdictConflicts, fmt, pct, type Analysis } from "./analysis"
import { BANDS, CONDITIONS, TARGET_MAX, TARGET_MIN, type Band } from "./conditions"
import type { CheckCase, ConditionKey, Run, SourceRef } from "../types"

export type WalkStatus = "ok" | "failed" | "missing" | "conflict"

export interface Walkthrough {
  key: ConditionKey
  name: string
  group: string
  what: string
  formula: string
  formulaText: string
  u: number | null
  band: Band | null
  status: WalkStatus
  manual: boolean
  decisive: CheckCase | null
  cases: CheckCase[]
  /** Obliczenie na liczbach z raportu, np. „71,47 / 76,44 = 93,5 %”. */
  computation: string | null
  source?: SourceRef
  geo5Verdict: boolean | null
  verdictAgrees: boolean | null
  reserve: number | null
  targetText: string
  conclusion: string
  rule: string | null
}

const SYMBOLS: Record<string, string> = { Movr: "M_ovr", Mres: "M_res", Hact: "H_act", Hres: "H_res", Rd: "R_d" }
/** Symbol w zapisie z podkreśleniem (indeks dolny), np. „H_act”. */
export const symbol = (label?: string) => SYMBOLS[label ?? ""] ?? label ?? ""

export function walkthrough(run: Run, key: ConditionKey, a: Analysis): Walkthrough {
  const info = CONDITIONS[key]
  const c = run.conditions[key]
  const row = a.rows.find(r => r.key === key)
  const cases = [...(c?.cases ?? [])].sort((x, y) => y.utilization - x.utilization)
  const decisive = cases.find(cs => cs.label === c?.decisive) ?? cases[0] ?? null
  const u = row?.u ?? null
  const failed = a.failedKeys.includes(key)
  const conflict = a.conflicts.some(msg => msg.startsWith(info.name + ":") || msg.startsWith(info.name + ",")) ||
    (c?.cases ?? []).some(cs => caseVerdictConflicts(c, cs))
  const status: WalkStatus = u == null ? "missing" : conflict ? "conflict" : failed ? "failed" : "ok"
  let computation: string | null = null
  if (decisive?.acting != null && decisive.resisting != null && decisive.resisting !== 0) {
    computation = `${symbol(decisive.actingLabel)} / ${symbol(decisive.resistingLabel)} = ${fmt(decisive.acting, 2)} / ${fmt(decisive.resisting, 2)} ${decisive.unit ?? ""} = ${pct(decisive.acting / decisive.resisting * 100)}`.replace(/\s+=/g, " =")
  } else if (u != null) computation = `wykorzystanie odczytane z raportu: ${pct(u)}`
  const band = u != null ? row!.band : null
  const reserve = u != null ? 100 - u : null
  const targetText = u == null ? "brak wyniku"
    : u < TARGET_MIN ? `${fmt(TARGET_MIN - u)} p.p. poniżej zakresu 75–95%`
      : u >= TARGET_MAX ? `${fmt(u - TARGET_MAX)} p.p. powyżej zakresu 75–95%` : "w zakresie 75–95%"
  const verdictAgrees = c?.geo5Verdict == null || u == null ? null : c.geo5Verdict === (u <= 100)
  let conclusion: string
  if (status === "missing") conclusion = run.source === "pdf" ? "Program nie odczytał wyniku tego warunku. Sprawdź stronę raportu lub wpisz wartość ręcznie." : "Nie wpisano wyniku tego warunku."
  else if (status === "conflict") conclusion = "Odczytana liczba i werdykt GEO5 są sprzeczne. Sprawdź źródło w raporcie, zanim wyciągniesz wnioski."
  else if (status === "failed") conclusion = u != null && u > 100 ? `Warunek niespełniony: wykorzystanie przekracza 100% o ${fmt(u - 100)} p.p. Wymagana zmiana projektu.` : "GEO5 oznacza to sprawdzenie jako niespełnione."
  else conclusion = BANDS[band!].hint
  return {
    key, name: info.name, group: info.group, what: info.what, formula: info.formula, formulaText: info.formulaText,
    u, band, status, manual: !!c?.manual, decisive, cases, computation, source: decisive?.source ?? c?.source,
    geo5Verdict: c?.geo5Verdict ?? null, verdictAgrees, reserve, targetText, conclusion, rule: band ? BANDS[band].rule : null,
  }
}
