import { Loader2, Upload } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { PageHeader, Section } from "@/components/app"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { analyze, evaluateRules, optimizationPlan, type PlanStep, type RuleResult } from "@/lib/analysis"
import { importFiles, refreshReport } from "@/lib/importer"
import { REVIEW_VERSION } from "@/lib/parser"
import { navigate, setActive, setComparePair, useActiveRun } from "@/lib/store"
import { CONDITION_KEYS, type ConditionKey, type Run } from "@/lib/types"
import { cn } from "@/lib/utils"
import { NoRun } from "./Results"
import { StatusTiles } from "@/components/visuals"
import { Geo5Guide } from "@/components/Geo5Guide"
import { geo5Verification, type Geo5Instruction } from "@/lib/geo5Guide"
import { FailedSections, TrialAdvice } from "@/components/RepairAdvice"
import { ReserveReview } from "@/components/ReserveReview"
import { FailureIndex } from "@/components/FailureIndex"
import { CONDITIONS } from "@/lib/conditions"

function RefreshDimensioning({ run }: { run: Run }) {
  const [message, setMessage] = useState("Wczytywanie przekrojów z zapisanego PDF…")
  const initialRun = useRef(run)
  useEffect(() => {
    let visible = true
    void refreshReport(initialRun.current).then(result => {
      if (visible && !result.ok) setMessage(result.message)
    })
    return () => { visible = false }
  }, [])
  return <p role="status" className="text-sm text-muted-foreground">{message}</p>
}

function StepCard({ step, index, run }: { step: PlanStep; index: number; run: Run }) {
  return <Card id={`step-${step.key}`} tabIndex={-1} className="scroll-mt-16 gap-2 px-6 py-4">
    <h3 className="font-semibold">{index}. {step.title}</h3>
    <TrialAdvice run={run} step={step} expanded={index === 1}/>
  </Card>
}

function VerifyCondition({ choices }: { choices: { key: ConditionKey; steps: Geo5Instruction[] }[] }) {
  const [selection, setSelection] = useState(choices[0].key)
  const current = choices.find(choice => choice.key === selection) ?? choices[0]
  return <div className="space-y-2">
    <label className="flex flex-wrap items-center gap-2 text-sm">Warunek do sprawdzenia
      <select value={current.key} onChange={e => setSelection(e.target.value as ConditionKey)} className="max-w-full rounded-md border border-input bg-background px-2 py-1.5">
        {choices.map(({ key }) => <option key={key} value={key}>{CONDITIONS[key].name}</option>)}
      </select>
    </label>
    <Geo5Guide key={current.key} steps={current.steps} title="Co wymaga wyjaśnienia" expanded />
    <Button variant="outline" onClick={() => navigate("results")}>Wróć do wyników raportu</Button>
  </div>
}

function RulesTable({ rules }: { rules: RuleResult[] }) {
  return (
    <Table>
      <TableHeader><TableRow><TableHead className="w-16">Reguła</TableHead><TableHead>Kiedy dotyczy</TableHead><TableHead>Co to oznacza</TableHead><TableHead>W tym wariancie</TableHead></TableRow></TableHeader>
      <TableBody>
        {rules.map(r => (
          <TableRow key={r.id} className={cn(!r.active && "text-muted-foreground")}>
            <TableCell className="align-top"><Badge variant={r.active ? "default" : "outline"} className="font-mono">{r.id}</Badge></TableCell>
            <TableCell className="align-top whitespace-normal">{r.condition}</TableCell>
            <TableCell className="align-top whitespace-normal">
              <p className="whitespace-pre-line">{r.action}</p>
              {r.because && <p className="mt-1 text-xs text-muted-foreground">{r.because[0].toLocaleUpperCase("pl") + r.because.slice(1)}</p>}
              {r.source && <p className="text-xs text-muted-foreground">Źródło: {r.source}</p>}
            </TableCell>
            <TableCell className="align-top whitespace-normal">{r.active ? (r.detail || "spełniona") : (r.unknown || "nie dotyczy tego wariantu")}</TableCell>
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
  if (!run) return <NoRun />
  const a = analyze(run)
  const rules = evaluateRules(run, a)
  const plan = optimizationPlan(run, a, rules)
  const steps = plan.steps.filter(step => step.kind !== "reserve")
  const pending = CONDITION_KEYS.map(key => ({ key, steps: geo5Verification(run, key, a) }))
    .filter(choice => choice.steps.length > 0)

  const loadAfter = async (files: FileList) => {
    setBusy(true)
    try {
      const [after] = await importFiles(files, { parentId: run.id })
      if (after) {
        setComparePair(run.id, after.id)
        setActive(after.id)
        navigate("compare")
      }
    } finally { setBusy(false) }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Optymalizacja" description={a.status === "failed" && a.complete ? undefined : plan.headline} />
      {run.source === "pdf" && (run.reviewVersion ?? 0) < REVIEW_VERSION && <RefreshDimensioning key={run.id} run={run} />}

      <StatusTiles analysis={a} run={run} />
      <FailureIndex run={run} analysis={a} plan={plan}/>
      <ReserveReview run={run} analysis={a} summary={false}/>
      {(steps.length > 0 || plan.status === "incomplete") && <Section title={plan.status === "fix" ? "Parametry do sprawdzenia w GEO5" : plan.status === "incomplete" ? "Co wymaga wyjaśnienia" : "Opcjonalne zmiany w GEO5"}
        description={steps.length ? "Każdą zmianę przelicz w GEO5 w kopii wariantu." : undefined}>
        {steps.length ? <div className="space-y-3">{steps.map((step, index) =>
          <StepCard key={run.id + step.title} step={step} index={index + 1} run={run} />)}</div>
          : pending.length ? <VerifyCondition key={run.id} choices={pending} />
            : <><p className="text-sm">{plan.hints.join(" ")}</p><Button variant="outline" onClick={() => navigate("results")}>Otwórz wyniki raportu</Button></>
          }
      </Section>}
      <FailedSections run={run}/>
      {steps.length > 0 && pending.length > 0 && <Section title="Braki i rozbieżności w wynikach">
        <VerifyCondition key={run.id} choices={pending} />
      </Section>}

      <Card className="flex-row flex-wrap items-center justify-between gap-3 px-6 py-4">
        <div>
          <p className="font-semibold">Przeliczyłeś zmianę w GEO5?</p>
          <p className="text-sm text-muted-foreground">Wczytaj nowy PDF, a program porówna go z tym raportem.</p>
        </div>
        <input ref={input} type="file" accept="application/pdf,.pdf" hidden onChange={e => { if (e.target.files?.length) void loadAfter(e.target.files); e.target.value = "" }} />
        <Button onClick={() => input.current?.click()} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Upload />}Wczytaj raport po zmianie</Button>
      </Card>

      <Section title="Dlaczego tak?">
        <Accordion type="multiple">
          <AccordionItem value="active">
            <AccordionTrigger>Co wynika z liczb w tym wariancie ({rules.filter(r => r.active).length})</AccordionTrigger>
            <AccordionContent><RulesTable rules={rules.filter(r => r.active)} /></AccordionContent>
          </AccordionItem>
          {plan.hints.length > 0 && (
            <AccordionItem value="hints">
              <AccordionTrigger>Wskazówki z liczb w raporcie</AccordionTrigger>
              <AccordionContent><ul className="list-disc space-y-1 pl-5 text-muted-foreground">{plan.hints.map(h => <li key={h}>{h}</li>)}</ul></AccordionContent>
            </AccordionItem>
          )}
          <AccordionItem value="all">
            <AccordionTrigger>Reguły oceny wyników (R1–R10) i doboru prób (A1–A5)</AccordionTrigger>
            <AccordionContent><RulesTable rules={rules} /></AccordionContent>
          </AccordionItem>
        </Accordion>
      </Section>

    </div>
  )
}
