import { useCallback, useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { fmt } from "@/domain/assessment/analysis"
import { CONDITIONS } from "@/domain/assessment/conditions"
import { outcome } from "@/domain/comparison/caseComparison"
import { modelDifferences } from "@/domain/comparison/scenarioReview"
import { REVIEW_VERSION } from "@/domain/report/parser"
import { CONDITION_KEYS, type Run } from "@/domain/types"
import { refreshReport } from "@/state/importer"
import { reportIssueCount } from "./ReadIssues"

function refreshSummary(before: Run, after: Run) {
  const messages: string[] = []
  for (const key of CONDITION_KEYS) {
    const left = before.conditions[key], right = after.conditions[key]
    const previous = outcome(before, key).pdf, current = outcome(after, key).pdf
    if (previous !== current) messages.push(`${CONDITIONS[key].name} – wykorzystanie PDF ${fmt(previous, 2)} → ${fmt(current, 2)} %.`)
    if (left.geo5Verdict !== right.geo5Verdict) {
      const verdict = (v: boolean | null) => v == null ? "brak werdyktu" : v ? "spełniony" : "niespełniony"
      messages.push(`${CONDITIONS[key].name} – werdykt PDF ${verdict(left.geo5Verdict)} → ${verdict(right.geo5Verdict)}.`)
    } else if (previous === current && JSON.stringify([left.cases, left.extraChecks, left.reportedSections]) !== JSON.stringify([right.cases, right.extraChecks, right.reportedSections])) {
      messages.push(`Zaktualizowano szczegóły sprawdzenia: ${CONDITIONS[key].name.toLowerCase()}.`)
    }
  }
  const sectionNames = (r: Run) => (r.failedDimensioningRows ?? []).map(s => s.scope + " · " + s.row)
  const previousRows = sectionNames(before), currentRows = sectionNames(after)
  for (const row of currentRows.filter(r => !previousRows.includes(r))) messages.push("Odczytany niespełniony przekrój: " + row + ".")
  for (const row of previousRows.filter(r => !currentRows.includes(r))) messages.push("Po ponownym odczycie usunięto z listy niespełnionych: " + row + ".")
  if (JSON.stringify(previousRows) === JSON.stringify(currentRows) &&
      JSON.stringify(before.failedDimensioningRows ?? []) !== JSON.stringify(after.failedDimensioningRows ?? [])) messages.push("Zaktualizowano dane uzasadniające werdykty przekrojów.")
  for (const change of modelDifferences(before, after)) messages.push(`${change.label}: ${change.before} → ${change.after}.`)
  const oldIssues = reportIssueCount(before), newIssues = reportIssueCount(after)
  if (oldIssues !== newIssues) messages.push(`Liczba uwag przed odświeżeniem: ${oldIssues}. Po odświeżeniu: ${newIssues}.`)
  else if (JSON.stringify(before.issues) !== JSON.stringify(after.issues)) messages.push("Zmieniła się treść uwag do odczytu raportu.")
  const oldFigures = before.figures?.length ?? 0, newFigures = after.figures?.length ?? 0
  if (oldFigures !== newFigures) messages.push(`Liczba odczytanych rysunków: ${oldFigures} → ${newFigures}.`)
  return messages.length ? `Zapisano odczyt „${after.fileName}”. ${messages.join(" ")}` : "Ponownie odczytano ten sam plik. Wyniki bez zmian."
}

/** Ponowny odczyt zapisanego PDF nową wersją parsera; uruchamia się sam dla starszych odczytów. */
export function RefreshReport({ run }: { run: Run }) {
  const [refreshing, setRefreshing] = useState(false)
  const [status, setStatus] = useState("")
  const autoStarted = useRef(false)
  const refresh = useCallback(async () => {
    setRefreshing(true)
    setStatus("")
    try {
      const result = await refreshReport(run)
      setStatus(result.ok ? refreshSummary(run, result.run) : result.message)
    } finally {
      setRefreshing(false)
    }
  }, [run])
  useEffect(() => {
    if (run.source === "pdf" && (run.reviewVersion ?? 0) < REVIEW_VERSION && !autoStarted.current) {
      autoStarted.current = true
      void refresh()
    }
  }, [run, refresh])
  if (run.source !== "pdf") return null
  return <>
    <Button variant="outline" disabled={refreshing} onClick={refresh}>{refreshing ? "Odczytywanie…" : "Odczytaj PDF ponownie"}</Button>
    {status && <p role="status" className="basis-full text-sm text-muted-foreground">{status}</p>}
  </>
}
