import { AlertTriangle, CheckCircle2, CircleHelp, FileSearch, XCircle } from "lucide-react"
import { useState } from "react"
import { NoRun } from "@/components/common/NoRun"
import { PageHeader, Section } from "@/components/common/page"
import { BandPill, Metric, Verdict } from "@/components/common/status"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { WorkflowNav } from "@/app/layout/WorkflowNav"
import { analyze, evaluateRules, fmt, type RuleResult } from "@/domain/assessment/analysis"
import { CONDITIONS } from "@/domain/assessment/conditions"
import { walkthrough } from "@/domain/assessment/walkthrough"
import { runName } from "@/domain/iterations/progress"
import { CONDITION_KEYS, type ConditionKey, type Run } from "@/domain/types"
import { ConditionReview, type ReviewSelection } from "@/features/report-data/components/ConditionReview"
import { FailedSections } from "@/features/optimization/components/RepairAdvice"
import { useActiveRun } from "@/state/store"
import { cn } from "@/lib/utils"
import { ConditionWalkthrough, STATUS_ICON } from "./components/ConditionWalkthrough"
import { UtilizationBands } from "./components/UtilizationBands"

const SEVERITY: Record<RuleResult["severity"], string> = {
  critical: "border-red-600/40 bg-red-500/5", warning: "border-amber-500/40 bg-amber-500/5", info: "bg-card", success: "border-emerald-600/30 bg-emerald-500/5",
}

function RulesList({ rules }: { rules: RuleResult[] }) {
  const active = rules.filter(r => r.active && r.id.startsWith("R"))
  return (
    <ul className="grid gap-2 md:grid-cols-2">
      {active.map(r => (
        <li key={r.id} className={cn("rounded-lg border p-3 text-sm", SEVERITY[r.severity])}>
          <p className="flex items-center gap-2 font-semibold"><Badge variant="outline" className="font-mono">{r.id}</Badge>{r.title}</p>
          <p className="mt-1 text-muted-foreground">Gdy: {r.condition}. {r.action[0].toLocaleUpperCase("pl") + r.action.slice(1)}.</p>
          {r.detail && <p className="mt-1 font-medium tabular-nums">{r.detail}</p>}
        </li>
      ))}
    </ul>
  )
}

export function AssessmentPage() {
  const run = useActiveRun()
  return run ? <Assessment key={run.id} run={run} /> : <NoRun />
}

function Assessment({ run }: { run: Run }) {
  const a = analyze(run)
  const rules = evaluateRules(run, a)
  const [review, setReview] = useState<ReviewSelection>(null)
  const order = [...CONDITION_KEYS].sort((x, y) => (a.rows.find(r => r.key === y)?.u ?? -1) - (a.rows.find(r => r.key === x)?.u ?? -1))
  const firstOpen: ConditionKey = a.failedKeys[0] ?? a.limiting[0]?.key ?? "obrot"
  const [open, setOpen] = useState<string[]>([firstOpen])
  const walks = Object.fromEntries(CONDITION_KEYS.map(k => [k, walkthrough(run, k, a)]))
  const limiting = a.limiting[0], reserve = a.reserve[0]

  const verdict = a.status === "failed"
    ? <Verdict tone="bad" icon={<XCircle className="size-7 text-red-600" />} title={`Warunek niespełniony: ${a.failedKeys.map(k => CONDITIONS[k].name.toLowerCase()).join(", ") || "przekroje konstrukcji"}`}>
        Ten wariant wymaga zmiany w GEO5. Plan naprawy znajdziesz w kroku 4.</Verdict>
    : a.status === "conflict" ? <Verdict tone="warn" icon={<AlertTriangle className="size-7 text-amber-600" />} title="Liczby w raporcie są sprzeczne z werdyktem GEO5">
        Sprawdź wskazane przypadki w „Szczegółach odczytu”, zanim zaplanujesz zmiany.</Verdict>
    : a.status === "incomplete" ? <Verdict tone="warn" icon={<CircleHelp className="size-7 text-amber-600" />} title="Brakuje części wyników">
        {a.reviewIssues.slice(0, 2).join(" ")}</Verdict>
    : <Verdict tone="good" icon={<CheckCircle2 className="size-7 text-emerald-600" />} title={a.inTarget === 5 ? "Wszystkie pięć warunków spełnionych i w zakresie docelowym" : "Wszystkie pięć warunków spełnionych"}>
        {a.inTarget === 5 ? "Projekt jest bezpieczny i zbalansowany." : `W zakresie docelowym 75–95% jest ${a.inTarget} z 5 warunków. Pozostałe można zoptymalizować w kroku 4.`}</Verdict>

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Krok 3 z 5" title="Ocena warunków"
        description={<>Raport <span className="font-medium text-foreground">{runName(run)}</span>. Pięć warunków nośności ściany kątowej, każdy rozpisany od wzoru do wniosku na liczbach z raportu.</>}
        actions={<Button variant="outline" onClick={() => setReview("overview")}><FileSearch />Sprawdź odczyt</Button>} />

      {verdict}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Spełnione warunki" value={`${5 - a.failedKeys.length} / 5`} hint="wykorzystanie ≤ 100%" />
        <Metric label="W zakresie docelowym" value={`${a.inTarget} / 5`} hint="75% ≤ U < 95%" />
        <Metric label="Warunek ograniczający" value={limiting ? `${CONDITIONS[limiting.key].short} ${fmt(limiting.u)}%` : "—"} hint={limiting ? `zapas do 100%: ${fmt(limiting.reserve)} p.p.` : "wymaga pełnych danych"} />
        <Metric label="Największa rezerwa" value={reserve ? `${CONDITIONS[reserve.key].short} ${fmt(reserve.u)}%` : "—"} hint={a.complete ? `rozrzut wyników: ${fmt(a.spread)} p.p.` : undefined} />
      </div>

      <FailedSections run={run} />

      <Section title="Wykorzystanie na tle pasm oceny"
        description="Słupek kończy się na wykorzystaniu warunku. Zielone pole to cel projektu (75–95%), czerwona linia to granica spełnienia (100%). Kliknij nazwę, aby otworzyć rozpisanie poniżej.">
        <UtilizationBands rows={order.map(k => ({ key: k, name: CONDITIONS[k].name, u: a.rows.find(r => r.key === k)?.u ?? null }))}
          onSelect={k => { setOpen(o => o.includes(k) ? o : [...o, k]); document.getElementById(`warunek-${k}`)?.scrollIntoView({ behavior: "smooth", block: "start" }) }} />
      </Section>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Pięć warunków krok po kroku</h2>
          <p className="text-sm text-muted-foreground">Od najbardziej wykorzystanego. Każdy warunek: co sprawdza GEO5 → wzór → liczby z raportu → obliczenie → ocena → wniosek.</p>
        </div>
        <Accordion type="multiple" value={open} onValueChange={setOpen} className="rounded-xl border bg-card">
          {order.map(k => {
            const w = walks[k]
            return (
              <AccordionItem key={k} value={k} id={`warunek-${k}`} className="scroll-mt-20 px-5">
                <AccordionTrigger className="hover:no-underline">
                  <span className="flex flex-1 flex-wrap items-center gap-x-3 gap-y-1">
                    {STATUS_ICON[w.status]}
                    <span className="text-base font-semibold">{w.name}</span>
                    <span className="text-xs font-normal text-muted-foreground">{CONDITIONS[k].group}</span>
                    <span className="ml-auto flex items-center gap-3">
                      {w.band && <BandPill band={w.band} short />}
                      <span className="w-16 text-right text-base font-semibold tabular-nums">{w.u == null ? "—" : `${fmt(w.u)}%`}</span>
                    </span>
                  </span>
                </AccordionTrigger>
                <AccordionContent><ConditionWalkthrough run={run} w={w} onReview={() => setReview(k)} /></AccordionContent>
              </AccordionItem>
            )
          })}
        </Accordion>
      </section>

      <Section title="Reguły oceny, które dotyczą tego raportu" description="Reguły R1–R10 z wytycznych projektu. Pełną listę z warunkami uruchomienia znajdziesz w „Warunki i metodyka”.">
        <RulesList rules={rules} />
      </Section>

      <WorkflowNav current="assessment" nextHint={a.status === "failed" ? "Co zmienić, aby naprawić przekroczenie?" : a.inTarget < 5 ? "Co zmienić, aby zbliżyć wyniki do 75–95%?" : undefined} />
      <ConditionReview run={run} selection={review} onSelect={setReview} />
    </div>
  )
}
