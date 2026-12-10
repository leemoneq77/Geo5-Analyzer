import { CheckCircle2, CircleHelp, Loader2, Target, TriangleAlert, Upload, Wrench } from "lucide-react"
import { motion } from "motion/react"
import { useRef, useState, type ReactNode } from "react"
import { FadeIn, SPRING } from "@/components/common/motion"
import { NoRun } from "@/components/common/NoRun"
import { PageHeader, Section } from "@/components/common/page"
import { PageTabs, TabIntro } from "@/components/common/PageTabs"
import { BandPill, Verdict } from "@/components/common/status"
import { InfluenceMatrix } from "@/components/charts/charts"
import { Button } from "@/components/ui/button"
import { WorkflowNav } from "@/app/layout/WorkflowNav"
import { analyze, evaluateRules, fmt, optimizationPlan } from "@/domain/assessment/analysis"
import { BANDS, bandOf, CONDITIONS } from "@/domain/assessment/conditions"
import { iterationChain, progress, runName } from "@/domain/iterations/progress"
import { GOAL_LABEL, strategy } from "@/domain/optimization/strategy"
import { CONDITION_KEYS, type Run } from "@/domain/types"
import { hasFailedSectionForCase } from "@/domain/report/dimensioning"
import { UtilizationBands } from "@/features/assessment/components/UtilizationBands"
import { importFiles } from "@/state/importer"
import { navigate, useActiveRun, useRuns, useSubTab } from "@/state/store"
import { cn } from "@/lib/utils"
import { MoveCard, SERVES } from "./components/MoveCard"
import { FailedSections, TrialAdvice } from "./components/RepairAdvice"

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
    <div className="flex flex-wrap items-center justify-between gap-6 rounded-xl border-2 border-dashed px-6 py-7 md:px-8">
      <div className="space-y-1">
        <p className="text-base font-semibold">Przeliczyłeś zmianę w GEO5?</p>
        <p className="text-sm leading-relaxed text-muted-foreground">Wczytaj nowy raport jako kolejną iterację po „{runName(run)}”. Program pokaże, co się poprawiło, a co pogorszyło.</p>
      </div>
      <input ref={input} type="file" accept="application/pdf,.pdf" multiple hidden onChange={e => { if (e.target.files?.length) void load(e.target.files); e.target.value = "" }} />
      <Button onClick={() => input.current?.click()} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Upload />}Wczytaj raport po zmianie</Button>
    </div>
  )
}

const TABS = ["cel", "kroki", "zalozenia", "metoda"] as const

interface StepItem { id: string; title: string; tag: string; tone: "fix" | "move"; content: ReactNode }

/** Lista kroków po lewej, szczegóły wybranego kroku po prawej. */
function StepBrowser({ steps }: { steps: StepItem[] }) {
  const [selected, setSelected] = useState(steps[0]?.id)
  const index = Math.max(0, steps.findIndex(x => x.id === selected))
  const current = steps[index]
  if (!current) return null
  return (
    <div className="grid gap-8 xl:grid-cols-[280px_minmax(0,1fr)] xl:gap-10">
      <nav aria-label="Kroki" className="xl:sticky xl:top-24 xl:self-start">
        <ol className="space-y-1.5">
          {steps.map((x, i) => <li key={x.id}>
            <button type="button" onClick={() => setSelected(x.id)} aria-current={i === index ? "step" : undefined}
              className={cn("relative isolate flex w-full items-start gap-3 rounded-lg px-3 py-3 text-left transition-colors", i !== index && "hover:bg-muted/60")}>
              {i === index && <motion.span layoutId="step-active" transition={SPRING} aria-hidden="true" className="absolute inset-0 -z-10 rounded-lg border bg-muted" />}
              <span className={cn("mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                x.tone === "fix" ? "bg-red-600 text-white" : i === index ? "bg-foreground text-background" : "border text-muted-foreground")}>{i + 1}</span>
              <span className="min-w-0">
                <span className="block text-sm font-medium leading-snug">{x.title}</span>
                <span className="block text-xs text-muted-foreground">{x.tag}</span>
              </span>
            </button>
          </li>)}
        </ol>
      </nav>
      <div className="min-w-0 space-y-6">
        <FadeIn key={current.id}>{current.content}</FadeIn>
        <div className="flex items-center justify-between gap-3">
          <Button variant="ghost" disabled={index === 0} onClick={() => setSelected(steps[index - 1].id)}>← Poprzedni krok</Button>
          <span className="text-sm text-muted-foreground tabular-nums">{index + 1} z {steps.length}</span>
          <Button variant="ghost" disabled={index === steps.length - 1} onClick={() => setSelected(steps[index + 1].id)}>Następny krok →</Button>
        </div>
      </div>
    </div>
  )
}

function Optimization({ run }: { run: Run }) {
  const runs = useRuns()
  const [tab, setTab] = useSubTab(TABS, "cel")
  const a = analyze(run)
  const plan = optimizationPlan(run, a, evaluateRules(run, a))
  const chain = iterationChain(runs, run.id)
  const upTo = chain.slice(0, chain.findIndex(r => r.id === run.id) + 1)
  const s = strategy(run, a, progress(upTo).observations)
  const repairs = plan.steps.filter(step => step.kind === "fix" && (step.key !== "trzon" || !hasFailedSectionForCase(step.caseLabel ?? "", a.failedSections)))

  const steps: StepItem[] = [
    ...repairs.map((step, i): StepItem => ({
      id: `fix-${step.key}`, title: `Napraw: ${CONDITIONS[step.key].name.toLowerCase()}`, tag: "krok obowiązkowy", tone: "fix",
      content: <Section title={<span className="flex items-center gap-3"><span className="flex size-8 items-center justify-center rounded-full bg-red-600 text-sm text-white">{i + 1}</span>Naprawa: {CONDITIONS[step.key].name}</span>}
        description="Wskazanie pola w GEO5 dla niespełnionego warunku. Zmianę przelicz w kopii wariantu.">
        <TrialAdvice run={run} step={step} expanded />
      </Section>,
    })),
    ...s.moves.map((m, i): StepItem => ({
      id: m.id, title: m.title, tag: SERVES[m.serves], tone: "move",
      content: <MoveCard move={m} index={repairs.length + i + 1} goals={s.goals} />,
    })),
  ]

  const verdict = s.status === "incomplete" ? <Verdict tone="warn" icon={<CircleHelp className="size-7 text-amber-600" />} title="Najpierw uzupełnij dane">{s.headline}</Verdict>
    : s.status === "balanced" ? <Verdict tone="good" icon={<CheckCircle2 className="size-7 text-emerald-600" />} title="Cel osiągnięty">{s.headline}</Verdict>
    : s.status === "fix" ? <Verdict tone="bad" icon={<Wrench className="size-7 text-red-600" />} title="Wymagana naprawa">{s.headline}</Verdict>
    : s.status === "protect" ? <Verdict tone="warn" icon={<TriangleAlert className="size-7 text-amber-600" />} title="Mały zapas bezpieczeństwa">{s.headline}</Verdict>
    : <Verdict tone="info" icon={<Target className="size-7 text-sky-600" />} title="Projekt bezpieczny — można go zoptymalizować">{s.headline}</Verdict>

  return (
    <div className="space-y-10">
      <PageHeader eyebrow="Krok 4 z 5" title="Plan optymalizacji"
        description={<>Cel: każdy z pięciu warunków w zakresie <span className="font-medium text-foreground">75–95%</span> — konstrukcja bezpieczna i bez zbędnego materiału. Raport: <span className="font-medium text-foreground">{runName(run)}</span>.</>} />

      {verdict}

      <PageTabs label="Części planu" value={tab} onChange={setTab} tabs={[
        { id: "cel", label: "Cel dla warunków" },
        { id: "kroki", label: "Kolejne kroki w GEO5", badge: steps.length },
        { id: "zalozenia", label: "Założenia projektu", badge: s.assumptions.length + s.rejected.length || undefined },
        { id: "metoda", label: "Jak powstał plan" },
      ]}>
        {tab === "cel" && <>
          {s.goals.length > 0 ? <>
            <Section title="Gdzie jesteśmy względem celu" description="Kropkowana strzałka pokazuje, o ile wykorzystanie powinno się zmienić, aby trafić do zakresu 75–95%.">
              <UtilizationBands rows={CONDITION_KEYS.map(k => ({ key: k, name: CONDITIONS[k].name, u: a.rows.find(r => r.key === k)?.u ?? null }))} goals={s.goals} />
            </Section>
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {/* Kolor karty = kolor pasma z wykresu powyżej. */}
              {s.goals.map(g => {
                const band = bandOf(g.u), color = BANDS[band].color
                const mix = (percent: number) => `color-mix(in srgb, ${color} ${percent}%, transparent)`
                return <li key={g.key} className="space-y-2 rounded-xl border border-l-4 px-5 py-5"
                  style={{ borderColor: mix(45), borderLeftColor: color, background: mix(9) }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-base font-semibold">{g.name}</p>
                    <span className="flex items-center gap-2"><span className="text-base font-semibold tabular-nums">{fmt(g.u)}%</span><BandPill band={band} short /></span>
                  </div>
                  <p className="text-sm font-medium">{GOAL_LABEL[g.goal]}</p>
                  <p className="text-sm leading-relaxed text-muted-foreground">{g.text}</p>
                </li>
              })}
            </ul>
          </> : <p className="text-sm text-muted-foreground">Cele wymagają pełnych wyników pięciu warunków.</p>}
          {steps.length > 0 && <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card px-6 py-6 md:px-8">
            <p className="text-[15px]">Pierwszy krok: <span className="font-semibold">{steps[0].title}</span> <span className="text-muted-foreground">({steps[0].tag})</span></p>
            <Button onClick={() => setTab("kroki")}>Zobacz kroki ({steps.length})</Button>
          </div>}
        </>}

        {tab === "kroki" && <>
          <TabIntro title={repairs.length ? "Najpierw naprawa, potem kolejne próby" : "Kolejność prób w GEO5"}>
            Od zmiany, która najwięcej daje przy najmniejszym ryzyku. Zmieniaj jeden parametr na raz — wtedy kolejny raport pokaże jego rzeczywisty wpływ.
          </TabIntro>
          <FailedSections run={run} />
          {steps.length ? <StepBrowser steps={steps} />
            : s.status === "balanced" ? <p className="text-[15px] text-muted-foreground">Wszystkie warunki są w zakresie 75–95% — nie ma czego zmieniać.</p>
            : s.status === "incomplete" ? <p className="text-[15px] text-muted-foreground">Uzupełnij wyniki pięciu warunków, aby dostać kolejność zmian.</p>
            : <p className="rounded-xl border px-6 py-6 text-[15px] text-muted-foreground">Żadna z rozważanych zmian geometrii nie poprawia wyników bez pogorszenia innego warunku. Zobacz zakładkę „Założenia projektu”.</p>}
          <NextIteration run={run} />
        </>}

        {tab === "zalozenia" && <>
          <TabIntro title="Jeśli możesz zmienić założenia projektu">Zmiany poza geometrią ściany — wymagają decyzji projektowej.</TabIntro>
          {s.assumptions.length ? <ul className="grid gap-4 md:grid-cols-2">{s.assumptions.map(m => <li key={m.id} className="space-y-2 rounded-xl border bg-card px-6 py-6">
            <p className="text-base font-semibold">{m.title}</p>
            <p className="text-sm leading-relaxed text-muted-foreground">{m.action}</p>
            <p className="text-sm">Pomaga: {m.helps.map(k => CONDITIONS[k].name.toLowerCase()).join(", ")}{m.risks.length ? ` · uwaga: ${m.risks.map(r => CONDITIONS[r.key].name.toLowerCase()).join(", ")}` : ""}.</p>
          </li>)}</ul> : <p className="text-[15px] text-muted-foreground">Brak propozycji zmian założeń dla tego raportu.</p>}
          {s.rejected.length > 0 && <Section title={`Zmiany odrzucone (${s.rejected.length})`} description="Zmiany geometrii, które pogorszyłyby inny warunek (zwłaszcza bliski 95%) bardziej, niż pomogą: ich ocena (korzyści − szkody − ryzyko) nie jest dodatnia.">
            <ul className="divide-y text-sm">{s.rejected.map(m => <li key={m.id} className="space-y-1 py-3 first:pt-0 last:pb-0">
              <p className="font-medium">{m.title}</p>
              <p className="text-muted-foreground">Pomaga: {m.helps.map(k => CONDITIONS[k].short.toLowerCase()).join(", ") || "—"}{m.hurts.length ? ` · szkodzi: ${m.hurts.map(k => CONDITIONS[k].short.toLowerCase()).join(", ")}` : ""}{m.risks.length ? ` · ryzyko: ${m.risks.map(r => CONDITIONS[r.key].short.toLowerCase()).join(", ")}` : ""}</p>
            </li>)}</ul>
          </Section>}
        </>}

        {tab === "metoda" && <>
          <Section title="Metoda oceny zmian" info={<>Program nie liczy konstrukcji od nowa. Opiera się na wyniku z raportu i na tabeli kierunków wpływu elementów ściany. To podpowiedź, co sprawdzić w GEO5, a nie wynik obliczeń. <b>O wyniku zawsze decyduje przeliczenie w GEO5.</b> Wagi 3 / 2 / 1 oznaczają, że naprawa przekroczenia liczy się mocniej niż obniżenie warunku bliskiego granicy, a to mocniej niż podniesienie warunku przewymiarowanego.</>}>
            <ol className="list-decimal space-y-3 pl-5 text-[15px] leading-relaxed text-muted-foreground">
              <li>Każdy warunek dostaje cel: <b>napraw</b> (&gt; 100%), <b>obniż</b> (95–100%), <b>utrzymaj</b> (75–95%) albo <b>podnieś</b> (&lt; 75%).</li>
              <li>Dla każdej zmiany geometrii program bierze z macierzy wpływu kierunek zmiany wykorzystania każdego warunku (↑ lub ↓, pojedyncza lub podwójna strzałka).</li>
              <li>Ocena zmiany = korzyści − szkody − ryzyko. Korzyść to ruch warunku w stronę celu, z wagą 3 dla naprawy, 2 dla obniżenia i 1 dla podniesienia. Ryzyko to wzrost warunku, który ma mniej niż 5 p.p. (pełne) lub 10 p.p. (połowa) do 95%.</li>
              <li>Gdy zmianę blokuje warunek blisko 95%, program wskazuje wcześniejszy krok, który go odciąży.</li>
              <li>Jeśli wczytane iteracje zawierają zmianę dokładnie jednego parametru, program podaje zmierzony wpływ i liniowy szacunek wielkości kolejnej zmiany.</li>
            </ol>
            <p className="mt-5 text-sm text-muted-foreground">Macierz opisuje kierunki, nie wartości. O wyniku zawsze decyduje przeliczenie w GEO5.</p>
          </Section>
          <Section title="Macierz wpływu elementów na zapas warunków" info={<><b>Jak czytać:</b> wiersz to element ściany, który zwiększasz (np. szerokość podstawy), kolumna to warunek. Symbol mówi, co stanie się z zapasem tego warunku, czyli z odległością od 100%.<br/>++ zapas rośnie mocno, + rośnie, · prawie bez wpływu, − maleje.<br/>Macierz podaje kierunki, nie wartości. Podświetlone są warunek ograniczający i warunek z największą rezerwą z bieżącego raportu.</>} description="Zwiększenie elementu: ++ silnie zwiększa zapas (wykorzystanie maleje), + zwiększa, · pomijalny wpływ, − zmniejsza zapas.">
            <InfluenceMatrix highlight={{ limiting: a.limiting[0]?.key, reserve: a.reserve[0]?.key }} />
          </Section>
        </>}
      </PageTabs>

      <WorkflowNav current="optimization" />
    </div>
  )
}
