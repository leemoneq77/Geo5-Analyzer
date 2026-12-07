import { BarChart3, FileSearch } from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"
import { EmptyState, KV, NextStep, PageHeader, Section } from "@/components/app"
import { UtilizationChart } from "@/components/charts"
import { ConditionTile, InfoTip, StatusTiles } from "@/components/visuals"
import { ConditionsSchema } from "@/components/ConditionsSchema"
import { ReportGeometry } from "@/components/ReportGeometry"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { ReadIssues, reportIssueCount } from "@/components/ReadIssues"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { analyze, analysisStatusLabel, fmt, optimizationPlan } from "@/lib/analysis"
import { CONDITIONS } from "@/lib/conditions"
import { navigate, useActiveRun } from "@/lib/store"
import { REVIEW_VERSION } from "@/lib/parser"
import { refreshReport } from "@/lib/importer"
import { CONDITION_KEYS, type Run } from "@/lib/types"
import { ReadReview, type ReviewSelection } from "@/components/ReadReview"
import { CaseExplanation } from "@/components/CaseExplanation"
import { Geo5Guide } from "@/components/Geo5Guide"
import { geo5Verification } from "@/lib/geo5Guide"
import { FailedSections, TrialAdvice } from "@/components/RepairAdvice"
import { FailureIndex } from "@/components/FailureIndex"
import { outcome } from "@/lib/caseComparison"
import { hasFailedSectionForCase } from "@/lib/dimensioning"
import { modelDifferences } from "@/lib/scenarioReview"
import { surchargeValue } from "@/lib/scenarioReview"

export function NoRun() {
  return (
    <Card>
      <EmptyState icon={<BarChart3 className="size-5" />} title="Nie wybrano wariantu" description="Wczytaj raport GEO5 w kroku 1." action={<Button onClick={() => navigate("reports")}>Przejdź do raportów</Button>} />
    </Card>
  )
}

function ModelData({ run }: { run: Run }) {
  const [forceTable, setForceTable] = useState(0)
  const ft = run.forces[forceTable] ?? run.forces[0]
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div>
        <p className="mb-2 text-sm font-medium">Grunty</p>
        <Table>
          <TableHeader><TableRow><TableHead>Grunt</TableHead><TableHead className="text-right">φ [°]</TableHead><TableHead className="text-right">c [kPa]</TableHead><TableHead className="text-right">γ [kN/m³]</TableHead></TableRow></TableHeader>
          <TableBody>{run.soils.map(s => <TableRow key={s.name}><TableCell className="font-medium">{s.name}</TableCell><TableCell className="text-right tabular-nums">{fmt(s.phi, 1)}</TableCell><TableCell className="text-right tabular-nums">{fmt(s.c, 1)}</TableCell><TableCell className="text-right tabular-nums">{fmt(s.gamma, 1)}</TableCell></TableRow>)}</TableBody>
        </Table>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium">Siły poziome</p>
        {ft ? <>
          <select className="mb-2 w-full rounded-md border bg-background px-2 py-1 text-sm" aria-label="Przypadek tabeli sił" value={String(run.forces.indexOf(ft))} onChange={e => setForceTable(Number(e.target.value))}>
            {run.forces.map((f, i) => <option key={i} value={i}>{f.title} · {f.combo} · str. {f.page}</option>)}
          </select>
          <Table><TableHeader><TableRow><TableHead>Składnik</TableHead><TableHead className="text-right">Fhor [kN/m]</TableHead></TableRow></TableHeader>
            <TableBody>{ft.rows.map((f, i) => <TableRow key={i}><TableCell className="whitespace-normal">{f.name}</TableCell><TableCell className="text-right tabular-nums">{f.fhor > 0 ? "+" : ""}{fmt(f.fhor, 2)}</TableCell></TableRow>)}</TableBody></Table>
        </> : <p className="text-sm text-muted-foreground">Brak tabeli sił.</p>}
        <div className="mt-4 divide-y">
          <KV label="Woda za ścianą" value={run.waterDepth != null ? `${fmt(run.waterDepth, 2)} m p.p.t.` : run.waterText || "brak odczytu"} />
          {run.surcharges.map((s,i) => <KV key={i} label={s.name} value={`${surchargeValue(s) == null ? "q do sprawdzenia" : fmt(s.value, 2) + " kPa"} · x = ${fmt(s.x, 2)} m · długość ${fmt(s.length, 2)} m`} />)}
        </div>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium">Ustawienia i materiały</p>
        <div className="divide-y">
          {run.settings.map(s => <KV key={s.label} label={s.label} value={s.value} />)}
          {run.materials.filter(m => /Beton|Stal/.test(m.label)).map(m => <KV key={m.label} label={m.label} value={m.value} />)}
        </div>
      </div>
    </div>
  )
}

export function Results() {
  const run = useActiveRun()
  return run ? <RunResults key={run.id} run={run} /> : <NoRun />
}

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

function RunResults({ run }: { run: Run }) {
  const [open, setOpen] = useState<ReviewSelection>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [refreshStatus, setRefreshStatus] = useState("")
  const autoStarted = useRef(false)
  const refresh = useCallback(async () => {
    setRefreshing(true)
    setRefreshStatus("")
    try {
      const result = await refreshReport(run)
      if (result.ok) {
        setRefreshStatus(refreshSummary(run, result.run))
      } else {
        setRefreshStatus(result.message)
      }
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
  const a = analyze(run)
  const plan = optimizationPlan(run, a)
  const trials = plan.steps.filter(step => step.kind === "fix" &&
    (step.key !== "trzon" || !hasFailedSectionForCase(step.caseLabel ?? "", a.failedSections)))
  const g = run.geometry

  return (
    <div className="space-y-6">
      <PageHeader title={run.meta.variant || run.fileName} description={analysisStatusLabel[a.status]} actions={
        <>{run.source === "pdf" && <Button variant="outline" disabled={refreshing}
          onClick={refresh}>{refreshing ? "Odczytywanie…" : "Odśwież odczyt PDF"}</Button>}
        <Button type="button" onClick={() => setOpen("overview")}><FileSearch/>Sprawdź odczyt</Button></>
      } />
      {refreshStatus && <p role="status" className="text-sm text-muted-foreground">{refreshStatus}</p>}

      <FailureIndex run={run} analysis={a} plan={plan}/>
      {trials.length > 0 && <Section title="Parametry do sprawdzenia w GEO5" description="To propozycje prób. Ich wpływ pokaże porównanie raportów dla tego samego przypadku."
        action={<Button onClick={() => navigate("optimize")}>Otwórz plan naprawy</Button>}>
        {trials.map(step => <div key={step.key} className="mb-4 last:mb-0"><h3 className="font-semibold">{CONDITIONS[step.key].name}</h3>
          <TrialAdvice run={run} step={step} preview/></div>)}
      </Section>}
      <FailedSections run={run} action={trials.length ? undefined : <Button onClick={() => navigate("optimize")}>Otwórz plan naprawy</Button>}/>
      <ReadIssues key={run.id} run={run} />

      <StatusTiles analysis={a} run={run} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {CONDITION_KEYS.map(k => <ConditionTile key={k} name={CONDITIONS[k].name} row={a.rows.find(r => r.key === k)} failed={a.failedKeys.includes(k)} onClick={() => setOpen(k)} />)}
      </div>

      <Section title={<span className="inline-flex items-center gap-2">Porównanie warunków<InfoTip>Granica spełnienia warunku wynosi 100%. Zielony pas 75–95% oznacza zakres docelowy projektu. Rozrzut to różnica między skrajnymi wykorzystaniami.</InfoTip></span>}
        action={<span className={`rounded-md border px-2.5 py-1 text-sm tabular-nums ${a.spread > 30 ? "border-amber-500/50 text-amber-700 dark:text-amber-500" : ""}`}>{a.complete && a.status !== "conflict" ? `rozrzut ${fmt(a.spread)} p.p.` : "rozrzut do weryfikacji"}</span>}>
        <UtilizationChart analysis={a} />
      </Section>

      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="Gdzie działają warunki">
          <ConditionsSchema key={run.id} run={run} analysis={a} onDetails={setOpen} />
        </Section>
        <Section title="Geometria wariantu">
          <ReportGeometry key={run.id} run={run}/>
          <div className="mt-4 divide-y">
            <KV label="H × B" value={`${fmt(g.height, 2)} × ${fmt(g.baseWidth, 2)} m`} />
            <KV label="Pięta / palec" value={`${fmt(g.heel, 2)} / ${fmt(g.toe, 2)} m`} />
            <KV label="Trzon góra / dół" value={`${fmt(g.stemTop, 2)} / ${fmt(g.stemBottom, 2)} m`} />
            <KV label="Stopa / ząb" value={`${fmt(g.footingThickness, 2)} m / ${g.tooth ? `${fmt(g.tooth.width, 2)} × ${fmt(g.tooth.depth, 2)} m` : g.points.length >= 3 ? "brak" : "—"}`} />
          </div>
        </Section>
      </div>

      <Card className="px-6 py-2">
        <Accordion type="single" collapsible>
          <AccordionItem value="model">
            <AccordionTrigger>Dane modelu z raportu</AccordionTrigger>
            <AccordionContent><ModelData key={run.id} run={run} /></AccordionContent>
          </AccordionItem>
        </Accordion>
      </Card>

      <NextStep text="Co zmienić w kolejnym przebiegu?" label="Dalej: Optymalizacja" onClick={() => navigate("optimize")} />

      <ReadReview run={run} selection={open} onSelect={setOpen}
        explanation={open && open !== "overview" ? <>
          <Geo5Guide key={open} title="Co wymaga wyjaśnienia" steps={geo5Verification(run, open, a)} />
          <CaseExplanation run={run} conditionKey={open} />
        </> : undefined}
      />
    </div>
  )
}
