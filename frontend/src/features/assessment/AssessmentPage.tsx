import { AlertTriangle, CheckCircle2, CircleHelp, FileSearch, XCircle } from "lucide-react"
import { motion } from "motion/react"
import { useState } from "react"
import { FadeIn, SPRING, Stagger } from "@/components/common/motion"
import { NoRun } from "@/components/common/NoRun"
import { PageHeader, Section } from "@/components/common/page"
import { PageTabs, TabIntro } from "@/components/common/PageTabs"
import { InfoTip } from "@/components/common/visuals"
import { BandPill, Metric, Verdict } from "@/components/common/status"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { WorkflowNav } from "@/app/layout/WorkflowNav"
import { analyze, evaluateRules, fmt, type ConditionRow, type RuleResult } from "@/domain/assessment/analysis"
import { CONDITIONS } from "@/domain/assessment/conditions"
import { walkthrough, type Walkthrough } from "@/domain/assessment/walkthrough"
import { runName } from "@/domain/iterations/progress"
import { CONDITION_KEYS, type ConditionKey, type Run } from "@/domain/types"
import { ConditionReview, type ReviewSelection } from "@/features/report-data/components/ConditionReview"
import { FailedSections } from "@/features/optimization/components/RepairAdvice"
import { useActiveRun, useSubTab } from "@/state/store"
import { cn } from "@/lib/utils"
import { ConditionWalkthrough, STATUS_ICON } from "./components/ConditionWalkthrough"
import { RULE_INFO } from "./ruleInfo"
import { UtilizationBands } from "./components/UtilizationBands"

const SEVERITY: Record<RuleResult["severity"], string> = {
  critical: "border-red-600/40 bg-red-500/5", warning: "border-amber-500/40 bg-amber-500/5", info: "bg-card", success: "border-emerald-600/30 bg-emerald-500/5",
}

function RulesList({ rules }: { rules: RuleResult[] }) {
  const active = rules.filter(r => r.active && r.id.startsWith("R"))
  return (
    <ul className="grid gap-4 md:grid-cols-2">
      {active.map(r => (
        <li key={r.id} className={cn("space-y-2 rounded-xl border p-5 text-sm leading-relaxed", SEVERITY[r.severity])}>
          <p className="flex items-center gap-2 text-base font-semibold"><Badge variant="outline" className="font-mono">{r.id}</Badge>{r.title}{RULE_INFO[r.id] && <InfoTip>{RULE_INFO[r.id]}</InfoTip>}</p>
          <p className="text-muted-foreground">Gdy: {r.condition}. {r.action[0].toLocaleUpperCase("pl") + r.action.slice(1)}.</p>
          {r.detail && <p className="font-medium tabular-nums">{r.detail}</p>}
        </li>
      ))}
    </ul>
  )
}

/** Macierz stanu (M14): pięć warunków w jednej tabeli — tabelaryczny odpowiednik wykresu pasm. */
function StateMatrix({ rows }: { rows: ConditionRow[] }) {
  return (
    <div className="overflow-x-auto">
      <Table className="[&_td]:py-3.5 [&_th]:h-11">
        <TableHeader>
          <TableRow>
            <TableHead className="w-12 text-right">Ranga</TableHead>
            <TableHead>Warunek</TableHead>
            <TableHead className="text-right">Wykorzystanie</TableHead>
            <TableHead className="text-right">Zapas do 100%</TableHead>
            <TableHead>Odchylenie od 75–95%</TableHead>
            <TableHead>Ocena</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(r => <TableRow key={r.key}>
            <TableCell className="text-right tabular-nums text-muted-foreground">{r.rank}.</TableCell>
            <TableCell className="font-medium">{r.name}{r.limiting && <Badge variant="outline" className="ml-2 font-normal">ograniczający</Badge>}{r.largestReserve && <Badge variant="outline" className="ml-2 font-normal">największa rezerwa</Badge>}</TableCell>
            <TableCell className="text-right font-semibold tabular-nums">{fmt(r.u)}%</TableCell>
            <TableCell className={cn("text-right tabular-nums", r.reserve < 0 && "font-semibold text-red-700 dark:text-red-400")}>{fmt(r.reserve)} p.p.</TableCell>
            <TableCell className="tabular-nums">{r.deviationText}</TableCell>
            <TableCell><BandPill band={r.band} /></TableCell>
          </TableRow>)}
        </TableBody>
      </Table>
    </div>
  )
}

export function AssessmentPage() {
  const run = useActiveRun()
  return run ? <Assessment key={run.id} run={run} /> : <NoRun />
}

const TABS = ["przeglad", "krok-po-kroku", "reguly"] as const

/** Lista pięciu warunków po lewej, rozpisanie wybranego po prawej. */
function ConditionSteps({ run, order, walks, selected, onSelect, onReview }: {
  run: Run; order: ConditionKey[]; walks: Record<string, Walkthrough>; selected: ConditionKey; onSelect: (k: ConditionKey) => void; onReview: (k: ConditionKey) => void
}) {
  const w = walks[selected]
  return (
    <div className="grid gap-8 xl:grid-cols-[260px_minmax(0,1fr)] xl:gap-10">
      <nav aria-label="Wybierz warunek" className="xl:sticky xl:top-24 xl:self-start">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Od najbardziej wykorzystanego</p>
        <ul className="space-y-1.5">
          {order.map(k => {
            const x = walks[k]
            return <li key={k}>
              <button type="button" onClick={() => onSelect(k)} aria-current={k === selected ? "true" : undefined}
                className={cn("relative isolate flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left transition-colors", k !== selected && "hover:bg-muted/60")}>
                {k === selected && <motion.span layoutId="condition-active" transition={SPRING} aria-hidden="true" className="absolute inset-0 -z-10 rounded-lg border bg-muted" />}
                {STATUS_ICON[x.status]}
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{x.name}</span>
                <span className="text-sm font-semibold tabular-nums">{x.u == null ? "—" : `${fmt(x.u)}%`}</span>
              </button>
            </li>
          })}
        </ul>
      </nav>
      <FadeIn key={selected} className="min-w-0 space-y-8 rounded-xl border bg-card px-6 py-7 md:px-8">
        <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b pb-6">
          {STATUS_ICON[w.status]}
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-semibold tracking-tight">{w.name}</h2>
            <p className="text-sm text-muted-foreground">{CONDITIONS[selected].group}</p>
          </div>
          {w.band && <BandPill band={w.band} short />}
          <span className="text-3xl font-semibold tabular-nums">{w.u == null ? "—" : `${fmt(w.u)}%`}</span>
        </header>
        <ConditionWalkthrough run={run} w={w} onReview={() => onReview(selected)} />
      </FadeIn>
    </div>
  )
}

function Assessment({ run }: { run: Run }) {
  const a = analyze(run)
  const rules = evaluateRules(run, a)
  const activeRules = rules.filter(r => r.active && r.id.startsWith("R"))
  const [review, setReview] = useState<ReviewSelection>(null)
  const [tab, setTab] = useSubTab(TABS, "przeglad")
  const order = [...CONDITION_KEYS].sort((x, y) => (a.rows.find(r => r.key === y)?.u ?? -1) - (a.rows.find(r => r.key === x)?.u ?? -1))
  const [selected, setSelected] = useState<ConditionKey>(a.failedKeys[0] ?? a.limiting[0]?.key ?? "obrot")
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
    <div className="space-y-10">
      <PageHeader eyebrow="Krok 3 z 5" title="Ocena warunków"
        description={<>Raport <span className="font-medium text-foreground">{runName(run)}</span>. Pięć warunków nośności ściany kątowej, każdy rozpisany od wzoru do wniosku na liczbach z raportu.</>}
        actions={<Button variant="outline" onClick={() => setReview("overview")}><FileSearch />Sprawdź odczyt</Button>} />

      {verdict}

      <PageTabs label="Części oceny" value={tab} onChange={setTab} tabs={[
        { id: "przeglad", label: "Przegląd" },
        { id: "krok-po-kroku", label: "Warunki krok po kroku", badge: 5 },
        { id: "reguly", label: "Reguły oceny", badge: activeRules.length },
      ]}>
        {tab === "przeglad" && <>
          <Stagger className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Metric label="Spełnione warunki" value={`${5 - a.failedKeys.length} / 5`} hint="wykorzystanie ≤ 100%" />
            <Metric label="W zakresie docelowym" value={`${a.inTarget} / 5`} hint="75% ≤ U < 95%" info="Ile z pięciu warunków ma wykorzystanie U między 75% a 95%. To cel optymalizacji: konstrukcja jest bezpieczna i nie ma zbędnego zapasu materiału. Warunek poniżej 75% jest przewymiarowany, a od 95% ma mały zapas do granicy." />
            <Metric label="Warunek ograniczający" info="Warunek z najwyższym wykorzystaniem U. To on pierwszy osiągnie granicę 100%, więc najmocniej ogranicza zmiany wymiarów. Zapas to 100% − U w punktach procentowych (p.p.)." value={limiting ? `${CONDITIONS[limiting.key].short} ${fmt(limiting.u)}%` : "—"} hint={limiting ? `zapas do 100%: ${fmt(limiting.reserve)} p.p.` : "wymaga pełnych danych"} />
            <Metric label="Największa rezerwa" info="Warunek z najniższym wykorzystaniem U, czyli z największym zapasem do 100%. Tu najłatwiej oszczędzić materiał. Rozrzut wyników to różnica między najwyższym a najniższym wykorzystaniem: im mniejszy, tym bardziej wyrównana konstrukcja." value={reserve ? `${CONDITIONS[reserve.key].short} ${fmt(reserve.u)}%` : "—"} hint={a.complete ? `rozrzut wyników: ${fmt(a.spread)} p.p.` : undefined} />
          </Stagger>
          <Section title="Wykorzystanie na tle pasm oceny" info={<><b>Pasma wykorzystania U:</b><br/>poniżej 60% — silne przewymiarowanie<br/>60–75% — umiarkowane przewymiarowanie<br/>75–95% — zakres docelowy<br/>95–100% — blisko granicy spełnienia<br/>powyżej 100% — warunek niespełniony<br/>Wykorzystanie to stosunek obciążenia do nośności z raportu GEO5, wyrażony w procentach.</>}
            description="Słupek kończy się na wykorzystaniu warunku. Zielone pole to cel projektu (75–95%), czerwona linia to granica spełnienia (100%). Kliknij nazwę warunku, aby zobaczyć jego rozpisanie.">
            <UtilizationBands rows={order.map(k => ({ key: k, name: CONDITIONS[k].name, u: a.rows.find(r => r.key === k)?.u ?? null }))}
              onSelect={k => { setSelected(k); setTab("krok-po-kroku") }} />
          </Section>
          {a.ranking.length > 0 && <Section title="Macierz stanu" info={<><b>Ranga</b> — kolejność od najbardziej wykorzystanego warunku.<br/><b>Zapas do 100%</b> — 100% − U w p.p. Wartość ujemna oznacza przekroczenie.<br/><b>Odchylenie od 75–95%</b> — o ile p.p. wynik leży poza zakresem docelowym.<br/><b>Ocena</b> — pasmo, w którym jest wynik.</>} description="Te same wyniki w tabeli, od najbardziej wykorzystanego warunku: zapas do granicy 100% i odchylenie od zakresu docelowego 75–95%.">
            <StateMatrix rows={a.ranking} />
          </Section>}
          <FailedSections run={run} />
        </>}

        {tab === "krok-po-kroku" && <>
          <TabIntro title={<span className="inline-flex items-center gap-2">Pięć warunków krok po kroku<InfoTip><b>Ikony przy warunkach:</b><br/>✔ spełniony — wykorzystanie do 100%<br/>✖ niespełniony — powyżej 100%<br/>? brak wyniku — program nie odczytał liczby z raportu<br/>⚠ sprzeczne dane — odczytana liczba i werdykt GEO5 się nie zgadzają, sprawdź stronę raportu</InfoTip></span>}>
            Wybierz warunek z listy. Każdy rozpisano tak samo: co sprawdza GEO5 → wzór → liczby z raportu → obliczenie → ocena względem 75–95% → wniosek.
          </TabIntro>
          <ConditionSteps run={run} order={order} walks={walks} selected={selected} onSelect={setSelected} onReview={setReview} />
        </>}

        {tab === "reguly" && <>
          <TabIntro title="Reguły oceny, które dotyczą tego raportu">
            Reguły R1–R10 z wytycznych projektu, uruchomione przez wyniki tego raportu. Pełną listę z warunkami uruchomienia znajdziesz w „Warunki i metodyka”.
          </TabIntro>
          <RulesList rules={rules} />
        </>}
      </PageTabs>

      <WorkflowNav current="assessment" nextHint={a.status === "failed" ? "Co zmienić, aby naprawić przekroczenie?" : a.inTarget < 5 ? "Co zmienić, aby zbliżyć wyniki do 75–95%?" : undefined} />
      <ConditionReview run={run} selection={review} onSelect={setReview} />
    </div>
  )
}
