import { ArrowLeftRight, ArrowRight, CheckCircle2, Equal, GitCompareArrows, XCircle } from "lucide-react"
import { EmptyState, NextStep, PageHeader, Section } from "@/components/app"
import { Dumbbell, InfoTip, MiniBars, SectionOverlay } from "@/components/visuals"
import { Badge } from "@/components/ui/badge"
import { IterationChart } from "@/components/charts"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { analyze, compare, fmt, utilizations } from "@/lib/analysis"
import { navigate, setActive, setCompare, setComparePair, useRuns, useStore } from "@/lib/store"
import type { Run } from "@/lib/types"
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
      <div className="space-y-6">
        <PageHeader title="Porównanie" description="Ocena, czy zmiana w GEO5 poprawiła projekt." />
        <Card><EmptyState icon={<GitCompareArrows className="size-5" />} title="Potrzebny jest drugi wariant" description="Wprowadź zmianę z planu optymalizacji w GEO5, przelicz model i wczytaj nowy raport jako wariant „po zmianie”." action={<Button onClick={() => navigate("optimize")}>Przejdź do optymalizacji</Button>} /></Card>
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
  const chain = chainOf(B, runs)
  const sameTask = [...runs].filter(r => r.meta.task === B.meta.task).sort((x, y) => x.importedAt.localeCompare(y.importedAt))
  const path = chain.length >= 2 ? chain : sameTask

  const picker = (side: "A" | "B", value: string, label: string) => (
    <Select value={value} onValueChange={v => setCompare(side, v)}>
      <SelectTrigger className="w-[230px]"><span className="text-muted-foreground">{label}:</span><SelectValue /></SelectTrigger>
      <SelectContent>{runs.map(r => <SelectItem key={r.id} value={r.id}>{nameOf(r)}</SelectItem>)}</SelectContent>
    </Select>
  )

  return (
    <div className="space-y-6">
      <PageHeader title="Przed i po zmianie"
        actions={<>
          {picker("A", A.id, "Przed")}
          <Button variant="outline" size="icon" aria-label="Zamień" onClick={() => setComparePair(B.id, A.id)}><ArrowLeftRight /></Button>
          {picker("B", B.id, "Po")}
        </>} />

      <Alert variant={cmp.better === "A" ? "destructive" : "default"}>
        {cmp.better === "A" ? <XCircle /> : <CheckCircle2 className={cn(cmp.better === "B" && "text-emerald-600")} />}
        <AlertTitle className="text-base">{cmp.better === "B" ? "Zmiana poprawiła projekt" : cmp.better === "A" ? "Zmiana pogorszyła projekt" : "Wynik niejednoznaczny"}</AlertTitle>
        <AlertDescription>{cmp.verdict}</AlertDescription>
      </Alert>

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

      <div className="grid gap-6 xl:grid-cols-[1fr_1.6fr]">
        <Section title="Co zmieniono">
          <SectionOverlay before={A.geometry} after={B.geometry} />
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {cmp.changes.length ? cmp.changes.map(c => <Badge key={c} variant="secondary" className="text-xs font-normal">{c}</Badge>) : <span className="text-sm text-muted-foreground">brak różnic w geometrii i parametrach</span>}
          </div>
        </Section>
        <Section title={<span className="inline-flex items-center gap-2">Warunki: przed → po<InfoTip>Pusty punkt = przed, kolorowy = po zmianie (kolor zakresu). Liczba po prawej to zmiana w p.p. Przesunięcie w prawo oznacza mniej zapasu — pożądane dla warunków z dużą rezerwą, niepożądane dla warunku ograniczającego.</InfoTip></span>}>
          <Dumbbell rows={cmp.rows} />
        </Section>
      </div>

      {path.length >= 2 && (
        <Section title="Ścieżka optymalizacji">
          <div className="flex flex-wrap items-stretch gap-3">
            {path.map((r, i) => {
              const ra = analyze(r)
              return (
                <div key={r.id} className="flex items-center gap-3">
                  {i > 0 && <ArrowRight className="size-5 text-muted-foreground" />}
                  <button type="button" onClick={() => setActive(r.id)} className={cn("w-44 rounded-xl border p-3 text-left hover:bg-muted/40", r.id === B.id && "border-foreground/40")}>
                    <p className="truncate text-xs text-muted-foreground">{i + 1}. {nameOf(r)}</p>
                    <div className="my-2"><MiniBars values={utilizations(r)} height={48} /></div>
                    <p className="text-xs tabular-nums">rozrzut <span className="font-semibold">{fmt(ra.spread)}</span> · {ra.satisfied ? "✓" : "✗"}</p>
                  </button>
                </div>
              )
            })}
          </div>
          <div className="mt-6"><IterationChart runs={path} height={260} /></div>
        </Section>
      )}

      <NextStep text={after.satisfied ? <>Kontynuuj z wariantem <span className="font-medium text-foreground">{nameOf(B)}</span> — zobacz kolejne kroki poprawy.</> : "Wariant po zmianie nie spełnia wymagań — wróć do optymalizacji i usuń przekroczenie."} label="Dalej: Optymalizacja" onClick={() => { setActive(B.id); navigate("optimize") }} />
    </div>
  )
}
