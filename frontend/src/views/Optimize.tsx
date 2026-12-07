import { ArrowRight, Calculator, CheckCircle2, FilePlus2, Loader2, PencilRuler, Upload } from "lucide-react"
import { useRef, useState } from "react"
import { PageHeader, Section } from "@/components/app"
import { EffectChart, InfluenceMatrix } from "@/components/charts"
import { RunEditor } from "@/components/RunEditor"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { analyze, evaluateRules, optimizationPlan, type PlanStep, type RuleResult } from "@/lib/analysis"
import { importFiles } from "@/lib/importer"
import { navigate, setActive, setComparePair, useActiveRun } from "@/lib/store"
import type { Run } from "@/lib/types"
import { cn } from "@/lib/utils"
import { NoRun } from "./Results"
import { BANDS } from "@/lib/conditions"
import { ElementDiagram, InfoTip, StatusTiles } from "@/components/visuals"

function StepCard({ step, index, reserveKey }: { step: PlanStep; index: number; reserveKey?: PlanStep["effects"][number]["key"] }) {
  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className="grid md:grid-cols-[220px_1fr]">
        <div className="flex flex-col items-center justify-center gap-2 border-b bg-muted/30 p-4 md:border-r md:border-b-0">
          <ElementDiagram element={step.element} direction={step.direction} />
          <p className="text-center text-xs font-medium">{step.direction === "increase" ? "↑" : "↓"} {step.element}</p>
        </div>
        <div className="space-y-4 p-6">
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex size-7 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">{index}</span>
            <p className="font-semibold">{step.title}</p>
            {step.when && <Badge variant="outline">{step.when}</Badge>}
            <InfoTip>{step.why}</InfoTip>
          </div>
          <p className="text-base font-medium">{step.action}</p>
          <div>
            <EffectChart effects={step.effects} intendedKey={step.kind === "reserve" ? reserveKey : undefined} />
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-sm" style={{ background: BANDS.optimal.color }} />cel zmiany lub więcej zapasu</span>
              <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-sm bg-[#2a78d6]" />wzrośnie</span>
              <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-sm" style={{ background: BANDS.near.color }} />wzrośnie — kontroluj</span>
              <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-sm bg-muted-foreground/40" />bez zmian</span>
            </div>
          </div>
          {step.rules.length > 0 && <div className="flex flex-wrap gap-1.5">{step.rules.map(r => <Badge key={r} variant="secondary" className="font-mono">{r}</Badge>)}</div>}
        </div>
      </div>
    </Card>
  )
}

function RulesTable({ rules }: { rules: RuleResult[] }) {
  return (
    <Table>
      <TableHeader><TableRow><TableHead className="w-16">Reguła</TableHead><TableHead>Jeżeli</TableHead><TableHead>To</TableHead><TableHead>W tym wariancie</TableHead></TableRow></TableHeader>
      <TableBody>
        {rules.map(r => (
          <TableRow key={r.id} className={cn(!r.active && "text-muted-foreground")}>
            <TableCell className="align-top"><Badge variant={r.active ? "default" : "outline"} className="font-mono">{r.id}</Badge></TableCell>
            <TableCell className="align-top whitespace-normal">{r.condition}</TableCell>
            <TableCell className="align-top whitespace-normal">
              {r.action}
              {r.because && <p className="mt-1 text-xs text-muted-foreground">Bo: {r.because}</p>}
              {r.source && <p className="text-xs text-muted-foreground">Źródło: {r.source}</p>}
            </TableCell>
            <TableCell className="align-top whitespace-normal">{r.active ? (r.detail || "spełniona") : "nie dotyczy"}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

export function Optimize() {
  const run = useActiveRun()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [manual, setManual] = useState(false)
  if (!run) return <NoRun />
  const a = analyze(run)
  const rules = evaluateRules(run, a)
  const plan = optimizationPlan(run, a, rules)

  const afterAdded = (after: Run) => {
    setComparePair(run.id, after.id)
    setActive(after.id)
    navigate("compare")
  }
  const loadAfter = async (files: FileList) => {
    setBusy(true)
    const ok = await importFiles(files, { parentId: run.id })
    setBusy(false)
    if (ok[0]) afterAdded(ok[0])
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Optymalizacja" description={plan.headline} />

      <StatusTiles analysis={a} />

      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-semibold">Kroki poprawy</h2>
          <InfoTip>Jedna zmiana na przebieg — wtedy wiadomo, co dało efekt. Strzałka nad słupkiem: ↑ wykorzystanie rośnie (mniej zapasu), ↓ maleje (więcej zapasu). Zielona ramka = efekt zamierzony, pomarańczowa = kontroluj ten warunek. Ocena jakościowa — wynik potwierdza przeliczenie w GEO5.</InfoTip>
        </div>
        {plan.steps.length === 0 && (
          <Card className="px-6">
            <p className="flex items-center gap-2 text-sm"><CheckCircle2 className="size-4 text-emerald-600" />{plan.status === "incomplete" ? "Uzupełnij brakujące wyniki w kroku 1, aby otrzymać plan." : "Nie ma potrzeby zmian — wszystkie warunki są w zakresie celu."}</p>
          </Card>
        )}
        {plan.steps.map((s, i) => <StepCard key={s.title} step={s} index={i + 1} reserveKey={a.reserve[0]?.key} />)}

        <Card className="gap-5 border-dashed px-6">
          <div className="flex items-center gap-3">
            <span className="flex size-7 items-center justify-center rounded-full border text-sm font-semibold">{plan.steps.length + 1}</span>
            <p className="font-semibold">Sprawdź zmianę w GEO5</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {[{ icon: PencilRuler, t: "Zmień model" }, { icon: Calculator, t: "Przelicz i zapisz PDF" }, { icon: Upload, t: "Wczytaj tutaj" }].map((x, i) => (
              <div key={x.t} className="flex items-center gap-3">
                {i > 0 && <ArrowRight className="size-4 text-muted-foreground" />}
                <div className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"><x.icon className="size-4 text-muted-foreground" />{x.t}</div>
              </div>
            ))}
          </div>
          <input ref={input} type="file" accept="application/pdf,.pdf" hidden onChange={e => { if (e.target.files) void loadAfter(e.target.files); e.target.value = "" }} />
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => input.current?.click()} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Upload />}Wczytaj raport po zmianie</Button>
            <Button variant="outline" onClick={() => setManual(true)}><FilePlus2 />Wpisz wyniki ręcznie</Button>
          </div>
        </Card>
      </div>

      <Section title="Dlaczego tak?">
        <Accordion type="multiple">
          <AccordionItem value="active">
            <AccordionTrigger>Reguły, które zadziałały w tym wariancie ({rules.filter(r => r.active).length})</AccordionTrigger>
            <AccordionContent><RulesTable rules={rules.filter(r => r.active)} /></AccordionContent>
          </AccordionItem>
          {plan.hints.length > 0 && (
            <AccordionItem value="hints">
              <AccordionTrigger>Wskazówki z liczb w raporcie</AccordionTrigger>
              <AccordionContent><ul className="list-disc space-y-1 pl-5 text-muted-foreground">{plan.hints.map(h => <li key={h}>{h}</li>)}</ul></AccordionContent>
            </AccordionItem>
          )}
          <AccordionItem value="influence">
            <AccordionTrigger>Jak elementy konstrukcji wpływają na warunki</AccordionTrigger>
            <AccordionContent>
              <p className="mb-3 text-muted-foreground">Skutek <b>zwiększenia</b> elementu: ++ / + zwiększa zapas warunku, − zmniejsza. Zmniejszenie elementu działa odwrotnie. ▲ warunek ograniczający, ▼ największa rezerwa.</p>
              <InfluenceMatrix highlight={{ limiting: a.limiting[0]?.key, reserve: a.reserve[0]?.key }} height={340} />
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="all">
            <AccordionTrigger>Wszystkie reguły: R1–R10 (prowadzący) i A1–A5 (zespół)</AccordionTrigger>
            <AccordionContent><RulesTable rules={rules} /></AccordionContent>
          </AccordionItem>
        </Accordion>
      </Section>

      {manual && <RunEditor open onOpenChange={setManual} base={run} onSaved={afterAdded} />}
    </div>
  )
}
