import { ArrowLeftRight, ArrowRight, CheckCircle2, Equal, GitCompareArrows, XCircle } from "lucide-react"
import { EmptyState, NextStep, PageHeader, Section } from "@/components/common/page"
import { MiniBars, SectionOverlay } from "@/components/common/visuals"
import { ConditionComparison } from "@/features/iterations/components/ConditionComparison"
import { IterationLines } from "@/components/charts/progressCharts"
import { progress } from "@/domain/iterations/progress"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { analyze, analysisStatusLabel, fmt, optimizationPlan, pct, utilizations } from "@/domain/assessment/analysis"
import { compare } from "@/domain/comparison/compare"
import { modelInputPath } from "@/domain/geo5/geo5Controls"
import { stemComparisonNote } from "@/domain/comparison/caseComparison"
import { multipleInputChanges } from "@/domain/comparison/scenarioReview"
import { navigate, setActive, setCompare, setComparePair, useRuns, useStore } from "@/state/store"
import { ReserveReview } from "@/features/optimization/components/ReserveReview"
import { FailureIndex } from "@/features/optimization/components/FailureIndex"
import { CommonCases, PdfPage } from "@/features/iterations/components/CommonCases"
import type { Run } from "@/domain/types"
import { cn } from "@/lib/utils"

const nameOf = (r: Run) => r.meta.variant || r.fileName

/** Łańcuch iteracji: od wariantu wyjściowego do `last` po powiązaniach „po zmianie”. */
function chainOf(last: Run, runs: Run[]): Run[] {
  const chain: Run[] = [last]
  let cur = last
  while (cur.parentId) {
    const p = runs.find(r => r.id === cur.parentId)
    if (!p || chain.includes(p)) break
    chain.unshift(p)
    cur = p
  }
  return chain
}

export function Compare() {
  const runs = useRuns()
  const idA = useStore(s => s.compareA)
  const idB = useStore(s => s.compareB)
  const activeId = useStore(s => s.activeId)

  if (runs.length < 2) {
    return (
      <div className="space-y-10">
        <PageHeader title="Porównanie" description="Ocena, czy zmiana w GEO5 poprawiła projekt." />
        <Card><EmptyState icon={<GitCompareArrows className="size-5" />} title="Potrzebny jest drugi wariant" description="Aby zobaczyć różnicę, wczytaj PDF z drugiego wariantu GEO5. W kroku „Iteracje i postęp” służy do tego „Dodaj kolejną iterację”." action={<Button onClick={() => navigate("optimization")}>Przejdź do optymalizacji</Button>} /></Card>
      </div>
    )
  }

  const active = runs.find(r => r.id === activeId) ?? runs[0]
  const defaultAfter = runs.find(r => r.id === idB) ?? active
  const defaultBefore = runs.find(r => r.id === idA && r.id !== defaultAfter.id) ?? runs.find(r => r.id === defaultAfter.parentId) ?? runs.find(r => r.id !== defaultAfter.id)!
  const A = defaultBefore
  const B = defaultAfter.id === A.id ? runs.find(r => r.id !== A.id)! : defaultAfter
  const cmp = compare(A, B)
  const after = analyze(B)
  const path = chainOf(B, runs)
  const stemScope = cmp.rows.find(row => row.key === "trzon")!.scope
  const stemNote = stemComparisonNote(A,B,stemScope)
  const inputs = cmp.inputChanges.filter(c => c.key !== "polygon").map(c => ({ ...c, path: modelInputPath(c.key) }))
  const hasInputPaths = inputs.some(c => c.path)

  const picker = (side: "A" | "B", value: string, label: string) => (
    <Select value={value} onValueChange={v => setCompare(side, v)}>
      <SelectTrigger className="w-[230px]"><span className="text-muted-foreground">{label}:</span><SelectValue /></SelectTrigger>
      <SelectContent>{runs.filter(r => r.id !== (side === "A" ? B.id : A.id)).map(r => <SelectItem key={r.id} value={r.id}>{nameOf(r)}</SelectItem>)}</SelectContent>
    </Select>
  )

  return (
    <div className="space-y-10">
      <PageHeader title="Przed i po zmianie"
        actions={<>
          {picker("A", A.id, "Przed")}
          <Button variant="outline" size="icon" aria-label="Zamień" onClick={() => setComparePair(B.id, A.id)}><ArrowLeftRight /></Button>
          {picker("B", B.id, "Po")}
        </>} />

      <Alert variant={cmp.better === "A" ? "destructive" : "default"}>
        {cmp.better === "A" ? <XCircle /> : cmp.better === "B" ? <CheckCircle2 className="text-emerald-600" /> : <Equal />}
        <AlertTitle className="text-base">{cmp.heading}</AlertTitle>
        <AlertDescription>{cmp.verdict}</AlertDescription>
      </Alert>

      {after.status === "failed" && <FailureIndex run={B} analysis={after} plan={optimizationPlan(B, after)} comparison/>}

      <ReserveReview run={B} analysis={after} previousSpread={cmp.canCompareSpread ? cmp.spreadA : null}/>

      {cmp.rows.some(r => !r.scope.aligned || r.scope.common.length > 0) && <Section title="Wspólny zakres porównania">
        {stemNote && <p className="mb-3 text-sm">{stemNote}</p>}
        <CommonCases scope={cmp.rows.map(r => r.scope)} a={A.id} b={B.id}/>
      </Section>}
      {cmp.caseChanges.length > 0 && <Section title="Dla którego przypadku wynik jest najwyższy">
        <ul className="list-disc space-y-1 pl-5">{cmp.caseChanges.map(text => <li key={text}>{text}</li>)}</ul>
      </Section>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {cmp.criteria.map(c => {
          const Icon = c.result === "better" ? CheckCircle2 : c.result === "worse" ? XCircle : Equal
          return (
            <div key={c.label} className={cn("rounded-xl border bg-card p-4", c.result === "better" && "border-emerald-600/40", c.result === "worse" && "border-destructive/40")}>
              <div className="flex items-center justify-between">
                <p className="text-xs text-muted-foreground">{c.label.replace(" wykorzystań (max − min)", "").replace(" (zużycie betonu)", "")}</p>
                <Icon className={cn("size-5", c.result === "better" ? "text-emerald-600" : c.result === "worse" ? "text-destructive" : "text-muted-foreground")} />
              </div>
              <p className="mt-2 flex items-center gap-2 text-lg font-semibold tabular-nums"><span className="text-muted-foreground">{c.a}</span><ArrowRight className="size-4 text-muted-foreground" />{c.b}</p>
            </div>
          )
        })}
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <Section className="min-w-0 xl:col-start-2 xl:row-start-1" title="Wykorzystanie przed i po zmianie"
          description="Zakres docelowy wynosi 75–95%. Kreska na pasku oznacza granicę spełnienia warunku (100%). Czerwony odcinek pokazuje przekroczenie.">
          <ConditionComparison rows={cmp.rows} after={after}/>
        </Section>
        <Section className="min-w-0 xl:col-start-1 xl:row-start-1" title="Co zmieniono">
          <SectionOverlay before={A.geometry} after={B.geometry} />
          {inputs.length > 0 && <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm">
            <thead><tr><th className="p-1">Dane wejściowe</th><th className="p-1">A · przed</th><th className="p-1">B · po</th>{hasInputPaths && <th className="p-1">Gdzie w GEO5</th>}</tr></thead>
            <tbody>{inputs.map(input => <tr key={input.key} className="border-t align-top">
              <th className="p-1 font-medium" scope="row">{input.label}</th>
              <td className="p-1">{input.before} <PdfPage id={A.id} source={input.beforeSource}/></td>
              <td className="p-1">{input.after} <PdfPage id={B.id} source={input.afterSource}/></td>
              {hasInputPaths && <td className="p-1 text-muted-foreground">{input.path ?? "—"}</td>}
            </tr>)}</tbody>
          </table></div>}
          {cmp.inputChanges.some(c => c.key === "polygon") && <p className="mt-2 text-xs text-muted-foreground">Różnice obrysu przekroju pokazano na rysunku.</p>}
          {multipleInputChanges(cmp.inputChanges) && <p className="mt-2 text-sm">Raporty różnią się w kilku miejscach. Z tych danych nie da się ustalić, ile dała zmiana jednego parametru.</p>}
          {cmp.inputGaps.map(gap => <p key={gap} className="mt-1 text-sm text-muted-foreground">{gap}</p>)}
          {!cmp.changes.length && <p className="mt-2 text-sm text-muted-foreground">Wśród porównanych danych nie wykryto różnic.</p>}
        </Section>
      </div>

      <Section title="Wartości i strony źródłowe">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead><tr>{["Warunek", "A · przed", "B · po", "Zmiana [p.p.]"].map(h => <th key={h} className="border-b p-2">{h}</th>)}</tr></thead>
            <tbody>{cmp.rows.map(row => <tr key={row.key}>
              <th scope="row" className="border-b p-2 font-medium">{row.name}</th>
              {[row.left, row.right].map((v, i) => {
                const r = i ? B : A
                return <td key={r.id} className="border-b p-2 tabular-nums">
                  {r.source === "pdf" && <div>PDF {pct(v.pdf, 3)} <PdfPage id={r.id} source={v.source}/></div>}
                  {v.manual && <div>Wpis użytkownika {pct(v.current, 3)}</div>}
                </td>
              })}
              <td className="border-b p-2 tabular-nums">{row.scope.aligned ? <>
                {A.source === "pdf" && B.source === "pdf" && <div>PDF {fmt(row.pdfDelta, 3)}</div>}
                {(row.left.manual || row.right.manual) && <div>Z wpisem użytkownika {fmt(row.delta, 3)}</div>}
              </> : "Różny lub niepełny zakres"}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </Section>

      {path.length >= 2 && (
        <Section title="Ścieżka optymalizacji">
          <div className="flex flex-wrap items-stretch gap-3">
            {path.map((r, i) => {
              const ra = analyze(r)
              return (
                <div key={r.id} className="flex items-center gap-3">
                  {i > 0 && <ArrowRight className="size-5 text-muted-foreground" />}
                  <button type="button" onClick={() => { setActive(r.id); navigate("assessment") }} className={cn("w-44 rounded-xl border p-3 text-left hover:bg-muted/40", r.id === B.id && "border-foreground/40")}>
                    <p className="truncate text-xs text-muted-foreground">{i + 1}. {nameOf(r)}</p>
                    <div className="my-2"><MiniBars values={utilizations(r)} height={48} /></div>
                    <p className="text-xs tabular-nums">rozrzut <span className="font-semibold">{fmt(ra.spread)}</span> · {analysisStatusLabel[ra.status]}</p>
                  </button>
                </div>
              )
            })}
          </div>
          <div className="mt-6"><IterationLines progress={progress(path)} height={440} /></div>
        </Section>
      )}

      {!after.complete && <NextStep text={`W wariancie „${nameOf(B)}” część wyników jest niepełna lub sprzeczna.`} label="Pokaż brakujące lub sprzeczne wyniki" onClick={() => { setActive(B.id); navigate("assessment") }} />}
    </div>
  )
}
