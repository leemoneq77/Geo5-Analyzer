import { CheckCircle2, CircleHelp, Loader2, Target, TriangleAlert, Upload, Wrench } from "lucide-react"
import { useRef, useState } from "react"
import { NoRun } from "@/components/common/NoRun"
import { PageHeader, Section } from "@/components/common/page"
import { Verdict } from "@/components/common/status"
import { InfluenceMatrix } from "@/components/charts/charts"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Button } from "@/components/ui/button"
import { WorkflowNav } from "@/app/layout/WorkflowNav"
import { analyze, evaluateRules, optimizationPlan } from "@/domain/assessment/analysis"
import { CONDITIONS } from "@/domain/assessment/conditions"
import { iterationChain, progress, runName } from "@/domain/iterations/progress"
import { GOAL_LABEL, strategy, type GoalKind } from "@/domain/optimization/strategy"
import { CONDITION_KEYS, type Run } from "@/domain/types"
import { hasFailedSectionForCase } from "@/domain/report/dimensioning"
import { UtilizationBands } from "@/features/assessment/components/UtilizationBands"
import { importFiles } from "@/state/importer"
import { navigate, useActiveRun, useRuns } from "@/state/store"
import { cn } from "@/lib/utils"
import { MoveCard } from "./components/MoveCard"
import { FailedSections, TrialAdvice } from "./components/RepairAdvice"

const GOAL_TONE: Record<GoalKind, string> = {
  fix: "border-red-600/40 bg-red-500/5", lower: "border-amber-500/40 bg-amber-500/5", keep: "border-emerald-600/30 bg-emerald-500/5", raise: "border-sky-600/30 bg-sky-500/5",
}

export function OptimizationPage() {
  const run = useActiveRun()
  return run ? <Optimization key={run.id} run={run} /> : <NoRun />
}

function NextIteration({ run }: { run: Run }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const load = async (files: FileList) => {
    setBusy(true)
    try {
      const ok = await importFiles(files, { chainAfter: run.id })
      if (ok.length) navigate("iterations")
    } finally { setBusy(false) }
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border-2 border-dashed p-5">
      <div>
        <p className="font-semibold">Przeliczyłeś zmianę w GEO5?</p>
        <p className="text-sm text-muted-foreground">Wczytaj nowy raport jako kolejną iterację po „{runName(run)}”. Program pokaże, co się poprawiło, a co pogorszyło.</p>
      </div>
      <input ref={input} type="file" accept="application/pdf,.pdf" multiple hidden onChange={e => { if (e.target.files?.length) void load(e.target.files); e.target.value = "" }} />
      <Button onClick={() => input.current?.click()} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Upload />}Wczytaj raport po zmianie</Button>
    </div>
  )
}

function Optimization({ run }: { run: Run }) {
  const runs = useRuns()
  const [showAll, setShowAll] = useState(false)
  const a = analyze(run)
  const plan = optimizationPlan(run, a, evaluateRules(run, a))
  const chain = iterationChain(runs, run.id)
  const upTo = chain.slice(0, chain.findIndex(r => r.id === run.id) + 1)
  const s = strategy(run, a, progress(upTo).observations)
  const repairs = plan.steps.filter(step => step.kind === "fix" && (step.key !== "trzon" || !hasFailedSectionForCase(step.caseLabel ?? "", a.failedSections)))
  const moves = showAll ? s.moves : s.moves.slice(0, 4)
  const offset = repairs.length

  const verdict = s.status === "incomplete" ? <Verdict tone="warn" icon={<CircleHelp className="size-7 text-amber-600" />} title="Najpierw uzupełnij dane">{s.headline}</Verdict>
    : s.status === "balanced" ? <Verdict tone="good" icon={<CheckCircle2 className="size-7 text-emerald-600" />} title="Cel osiągnięty">{s.headline}</Verdict>
    : s.status === "fix" ? <Verdict tone="bad" icon={<Wrench className="size-7 text-red-600" />} title="Wymagana naprawa">{s.headline}</Verdict>
    : s.status === "protect" ? <Verdict tone="warn" icon={<TriangleAlert className="size-7 text-amber-600" />} title="Mały zapas bezpieczeństwa">{s.headline}</Verdict>
    : <Verdict tone="info" icon={<Target className="size-7 text-sky-600" />} title="Projekt bezpieczny — można go zoptymalizować">{s.headline}</Verdict>

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Krok 4 z 5" title="Plan optymalizacji"
        description={<>Cel: każdy z pięciu warunków w zakresie <span className="font-medium text-foreground">75–95%</span> — konstrukcja bezpieczna i bez zbędnego materiału. Raport: <span className="font-medium text-foreground">{runName(run)}</span>.</>} />

      {verdict}

      {s.goals.length > 0 && <Section title="Gdzie jesteśmy względem celu" description="Kropkowana strzałka pokazuje, o ile wykorzystanie powinno się zmienić, aby trafić do zakresu 75–95%.">
        <UtilizationBands rows={CONDITION_KEYS.map(k => ({ key: k, name: CONDITIONS[k].name, u: a.rows.find(r => r.key === k)?.u ?? null }))} goals={s.goals} />
        <ul className="mt-5 grid gap-2 md:grid-cols-2 xl:grid-cols-5">
          {s.goals.map(g => <li key={g.key} className={cn("rounded-lg border p-3 text-sm", GOAL_TONE[g.goal])}>
            <p className="font-semibold">{g.name}</p>
            <p className="text-xs font-medium">{GOAL_LABEL[g.goal]}</p>
            <p className="mt-1 text-xs text-muted-foreground">{g.text}</p>
          </li>)}
        </ul>
      </Section>}

      {repairs.length > 0 && <Section title="Krok obowiązkowy: naprawa przekroczeń" description="Szczegółowe wskazanie pola w GEO5 dla każdego niespełnionego warunku. Każdą zmianę przelicz w kopii wariantu.">
        <div className="space-y-6">{repairs.map((step, i) => <div key={step.key}>
          <h3 className="mb-2 flex items-center gap-2 font-semibold"><span className="flex size-7 items-center justify-center rounded-full bg-red-600 text-sm text-white">{i + 1}</span>{CONDITIONS[step.key].name}</h3>
          <TrialAdvice run={run} step={step} expanded={i === 0} />
        </div>)}</div>
      </Section>}
      <FailedSections run={run} />

      {s.moves.length > 0 && <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">{repairs.length ? "Kolejne próby w GEO5" : "Kolejność prób w GEO5"}</h2>
          <p className="text-sm text-muted-foreground">Od zmiany, która najwięcej daje przy najmniejszym ryzyku. Zmieniaj jeden parametr na raz — wtedy kolejny raport pokaże jego rzeczywisty wpływ.</p>
        </div>
        {moves.map((m, i) => <MoveCard key={m.id} move={m} index={offset + i + 1} goals={s.goals} />)}
        {s.moves.length > 4 && <Button variant="ghost" onClick={() => setShowAll(v => !v)}>{showAll ? "Pokaż mniej" : `Pokaż wszystkie propozycje (${s.moves.length})`}</Button>}
      </section>}

      {s.status !== "incomplete" && s.status !== "balanced" && !s.moves.length && !repairs.length &&
        <p className="rounded-xl border p-5 text-sm text-muted-foreground">Żadna z rozważanych zmian geometrii nie poprawia wyników bez pogorszenia innego warunku. Rozważ zmianę założeń poniżej.</p>}

      {s.assumptions.length > 0 && <Section title="Jeśli możesz zmienić założenia projektu" description="Zmiany poza geometrią ściany — wymagają decyzji projektowej.">
        <ul className="space-y-2 text-sm">{s.assumptions.map(m => <li key={m.id} className="rounded-lg border p-3">
          <p className="font-semibold">{m.title}</p>
          <p className="text-muted-foreground">{m.action}</p>
          <p className="mt-1 text-xs">Pomaga: {m.helps.map(k => CONDITIONS[k].name.toLowerCase()).join(", ")}{m.risks.length ? ` · uwaga: ${m.risks.map(r => CONDITIONS[r.key].name.toLowerCase()).join(", ")}` : ""}.</p>
        </li>)}</ul>
      </Section>}

      <NextIteration run={run} />

      <Section title="Jak powstała ta kolejność">
        <Accordion type="multiple">
          <AccordionItem value="method">
            <AccordionTrigger>Metoda oceny zmian</AccordionTrigger>
            <AccordionContent className="space-y-2 text-sm text-muted-foreground">
              <p>1. Każdy warunek dostaje cel: <b>napraw</b> (&gt; 100%), <b>obniż</b> (95–100%), <b>utrzymaj</b> (75–95%) albo <b>podnieś</b> (&lt; 75%).</p>
              <p>2. Dla każdej zmiany geometrii program bierze z macierzy wpływu kierunek zmiany wykorzystania każdego warunku (↑ lub ↓, pojedyncza lub podwójna strzałka).</p>
              <p>3. Ocena zmiany = korzyści − szkody − ryzyko. Korzyść to ruch warunku w stronę celu, z wagą 3 dla naprawy, 2 dla obniżenia i 1 dla podniesienia. Ryzyko to wzrost warunku, który ma mniej niż 5 p.p. (pełne) lub 10 p.p. (połowa) do 95%.</p>
              <p>4. Gdy zmianę blokuje warunek blisko 95%, program wskazuje wcześniejszy krok, który go odciąży.</p>
              <p>5. Jeśli wczytane iteracje zawierają zmianę dokładnie jednego parametru, program podaje zmierzony wpływ i liniowy szacunek wielkości kolejnej zmiany.</p>
              <p>Macierz opisuje kierunki, nie wartości. O wyniku zawsze decyduje przeliczenie w GEO5.</p>
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="matrix">
            <AccordionTrigger>Macierz wpływu elementów na zapas warunków</AccordionTrigger>
            <AccordionContent>
              <p className="mb-2 text-sm text-muted-foreground">Zwiększenie elementu: ++ silnie zwiększa zapas (wykorzystanie maleje), + zwiększa, · pomijalny wpływ, − zmniejsza zapas.</p>
              <InfluenceMatrix highlight={{ limiting: a.limiting[0]?.key, reserve: a.reserve[0]?.key }} />
            </AccordionContent>
          </AccordionItem>
          {s.rejected.length > 0 && <AccordionItem value="rejected">
            <AccordionTrigger>Zmiany odrzucone ({s.rejected.length})</AccordionTrigger>
            <AccordionContent>
              <ul className="space-y-1 text-sm">{s.rejected.map(m => <li key={m.id}><span className="font-medium">{m.title}</span>
                <span className="text-muted-foreground"> — pomaga: {m.helps.map(k => CONDITIONS[k].short.toLowerCase()).join(", ")}; {m.hurts.length ? `szkodzi: ${m.hurts.map(k => CONDITIONS[k].short.toLowerCase()).join(", ")}; ` : ""}{m.risks.length ? `ryzyko: ${m.risks.map(r => CONDITIONS[r.key].short.toLowerCase()).join(", ")}` : ""}</span></li>)}</ul>
            </AccordionContent>
          </AccordionItem>}
        </Accordion>
      </Section>

      <WorkflowNav current="optimization" />
    </div>
  )
}
