import { ArrowRight, GitCompareArrows, Link2, Loader2, Star, Unlink, Upload } from "lucide-react"
import { useRef, useState } from "react"
import { NoRun } from "@/components/common/NoRun"
import { PageHeader, Section } from "@/components/common/page"
import { PageTabs, TabIntro } from "@/components/common/PageTabs"
import { InfoTip } from "@/components/common/visuals"
import { Stagger } from "@/components/common/motion"
import { Metric, TREND_STYLE, TrendBadge } from "@/components/common/status"
import { DeviationBars, IterationLines } from "@/components/charts/progressCharts"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { WorkflowNav } from "@/app/layout/WorkflowNav"
import { fmt } from "@/domain/assessment/analysis"
import { BANDS, bandOf, CONDITIONS } from "@/domain/assessment/conditions"
import { allChains, conditionDelta, iterationChain, progress, runName, TREND_LABEL, type Progress, type Transition, type Trend } from "@/domain/iterations/progress"
import { CONDITION_KEYS, type Run } from "@/domain/types"
import { importFiles } from "@/state/importer"
import { navigate, setActive, setComparePair, updateRun, useActiveRun, useRuns, useSubTab } from "@/state/store"
import { cn } from "@/lib/utils"

function AddIteration({ after, compact = false }: { after: Run; compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)
  const load = async (files: FileList) => {
    setBusy(true)
    try { await importFiles(files, { chainAfter: after.id }) } finally { setBusy(false) }
  }
  return <>
    <input ref={input} type="file" accept="application/pdf,.pdf" multiple hidden onChange={e => { if (e.target.files?.length) void load(e.target.files); e.target.value = "" }} />
    {compact ? <Button onClick={() => input.current?.click()} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Upload />}Dodaj kolejną iterację</Button>
      : <button type="button" onClick={() => input.current?.click()}
        onDragOver={e => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)}
        onDrop={e => { e.preventDefault(); e.stopPropagation(); setDrag(false); void load(e.dataTransfer.files) }}
        className={cn("flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed px-6 py-12 text-sm transition-colors hover:bg-muted/50", drag && "border-foreground/40 bg-muted/50")}>
        {busy ? <Loader2 className="size-6 animate-spin text-muted-foreground" /> : <Upload className="size-6 text-muted-foreground" />}
        <span className="text-base font-medium">Upuść raport po zmianie w GEO5 lub kliknij, aby wybrać</span>
        <span className="text-muted-foreground">Raport zostanie dodany jako iteracja po „{runName(after)}”. Kilka plików naraz dołączy się w kolejności nazw.</span>
      </button>}
  </>
}

/** Macierz poprawy: warunki × iteracje, wartość i zmiana względem poprzedniej iteracji. */
function ProgressMatrix({ p }: { p: Progress }) {
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Warunek</TableHead>
            {p.iterations.map(m => <TableHead key={m.run.id} className="text-right">
              <span className="inline-flex items-center gap-1">{p.best?.index === m.index && <Star className="size-3.5 fill-current" aria-label="najlepsza" />}{m.index}. {runName(m.run)}</span>
            </TableHead>)}
          </TableRow>
        </TableHeader>
        <TableBody>
          {CONDITION_KEYS.map(k => <TableRow key={k}>
            <TableCell className="font-medium">{CONDITIONS[k].name}</TableCell>
            {p.iterations.map((m, i) => {
              const u = m.u[k]
              const d = i ? conditionDelta(k, p.iterations[i - 1].u[k], u) : null
              return <TableCell key={m.run.id} className="text-right">
                <span className="inline-flex items-center justify-end gap-1.5 tabular-nums">
                  {u != null && <span className="size-2 rounded-full" style={{ background: BANDS[bandOf(u)].color }} title={BANDS[bandOf(u)].label} />}
                  <span className="font-medium">{u == null ? "—" : `${fmt(u)}%`}</span>
                </span>
                {d && d.trend !== "unknown" && <span className={cn("mt-0.5 block text-xs tabular-nums", d.trend === "better" ? "text-emerald-700 dark:text-emerald-400" : d.trend === "worse" ? "text-red-700 dark:text-red-400" : "text-muted-foreground")}
                  title={d.note}>{d.delta! > 0 ? "+" : ""}{fmt(d.delta)} · {TREND_LABEL[d.trend]}</span>}
              </TableCell>
            })}
          </TableRow>)}
          <TableRow className="bg-muted/30">
            <TableCell className="font-medium">W zakresie 75–95%</TableCell>
            {p.iterations.map(m => <TableCell key={m.run.id} className="text-right tabular-nums">{m.inBand}/5</TableCell>)}
          </TableRow>
          <TableRow className="bg-muted/30">
            <TableCell className="font-medium">Odległość od celu</TableCell>
            {p.iterations.map(m => <TableCell key={m.run.id} className="text-right tabular-nums">{fmt(m.deviation)} p.p.</TableCell>)}
          </TableRow>
          <TableRow className="bg-muted/30">
            <TableCell className="font-medium">Niespełnione</TableCell>
            {p.iterations.map(m => <TableCell key={m.run.id} className={cn("text-right tabular-nums", m.failed && "font-semibold text-red-700 dark:text-red-400")}>{m.failed}</TableCell>)}
          </TableRow>
          <TableRow>
            <TableCell className="font-medium">Ocena zmiany</TableCell>
            {p.iterations.map((m, i) => <TableCell key={m.run.id} className="text-right">{i ? <TrendBadge trend={p.transitions[i - 1].verdict} /> : <span className="text-xs text-muted-foreground">baza</span>}</TableCell>)}
          </TableRow>
        </TableBody>
      </Table>
    </div>
  )
}

function TransitionCard({ t, onDetach, canDetach }: { t: Transition; onDetach: () => void; canDetach: boolean }) {
  const changes = t.input.changes.slice(0, 6)
  return (
    <li className="grid grid-cols-[40px_minmax(0,1fr)] gap-x-4">
      <span className={cn("mt-1 flex size-9 items-center justify-center rounded-full text-sm font-semibold", TREND_STYLE[t.verdict])}>{t.to.index}</span>
      <div className="space-y-5 rounded-xl border bg-card px-6 py-6 md:px-8">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-base font-semibold">Iteracja {t.from.index} → {t.to.index}</p>
          <span className="text-sm text-muted-foreground">{runName(t.from.run)} <ArrowRight className="inline size-3.5" /> {runName(t.to.run)}</span>
          <TrendBadge trend={t.verdict} label={t.verdict === "better" ? "projekt bliżej celu" : t.verdict === "worse" ? "projekt dalej od celu" : undefined} className="ml-auto" />
        </div>
        <p className="text-sm">{t.summary}</p>
        <div className="text-sm">
          <p className="font-medium">Co zmieniono w modelu</p>
          {changes.length ? <ul className="mt-1 space-y-0.5 text-muted-foreground">
            {changes.map(c => <li key={c.key}>{c.label}: <span className="text-foreground tabular-nums">{c.before} → {c.after}</span></li>)}
            {t.input.changes.length > changes.length && <li>… oraz {t.input.changes.length - changes.length} innych różnic</li>}
          </ul> : <p className="text-muted-foreground">Nie wykryto różnic w odczytanych danych wejściowych.</p>}
          {t.input.tracked.length + t.input.other.length > 1 && <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">Zmieniono kilka parametrów naraz — wpływu nie da się przypisać jednemu z nich.</p>}
        </div>
        <ul className="flex flex-wrap gap-1.5">
          {t.deltas.filter(d => d.trend !== "unknown").map(d => <li key={d.key}><TrendBadge trend={d.trend} label={`${CONDITIONS[d.key].short} ${d.delta! > 0 ? "+" : ""}${fmt(d.delta)} p.p.`} /></li>)}
        </ul>
        {t.observation && <p className="rounded-lg bg-muted/40 p-2.5 text-sm">
          Zmierzony wpływ parametru „{t.observation.param.label}” ({fmt(t.observation.from, 2)} → {fmt(t.observation.to, 2)} {t.observation.param.unit}):{" "}
          {CONDITION_KEYS.filter(k => t.observation!.delta[k] != null && Math.abs(t.observation!.delta[k]!) >= 0.05).map(k => `${CONDITIONS[k].short} ${t.observation!.delta[k]! > 0 ? "+" : ""}${fmt(t.observation!.delta[k])} p.p.`).join(", ") || "bez zmian wyników"}.
          Plan optymalizacji wykorzysta ten pomiar do szacunku kolejnego kroku.
        </p>}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => { setComparePair(t.from.run.id, t.to.run.id); navigate("compare") }}><GitCompareArrows />Porównaj szczegółowo</Button>
          <Button size="sm" variant="ghost" onClick={() => { setActive(t.to.run.id); navigate("assessment") }}>Oceń iterację {t.to.index}</Button>
          {canDetach && <Button size="sm" variant="ghost" onClick={onDetach}><Unlink />Odłącz od ścieżki</Button>}
        </div>
      </div>
    </li>
  )
}

export function IterationsPage() {
  const run = useActiveRun()
  return run ? <Iterations run={run} /> : <NoRun />
}

const TABS = ["wykres", "odleglosc", "tabela", "historia"] as const

function Iterations({ run }: { run: Run }) {
  const runs = useRuns()
  const [tab, setTab] = useSubTab(TABS, "wykres")
  const chains = allChains(runs)
  const chain = iterationChain(runs, run.id)
  const p = progress(chain)
  const first = p.iterations[0], last = p.iterations.at(-1)!
  const detached = runs.filter(r => !chain.includes(r))
  const lastRun = chain.at(-1)!
  const overall: Trend = p.iterations.length < 2 || !first.comparable || !last.comparable ? "unknown"
    : last.failed < first.failed || (last.failed === first.failed && last.deviation < first.deviation - 0.05) ? "better"
      : last.failed > first.failed || last.deviation > first.deviation + 0.05 ? "worse" : "same"

  const detachedSection = detached.length > 0 && <Section title="Dołącz wcześniej wczytany raport" description="Raporty spoza tej ścieżki. Dołączony raport stanie się kolejną iteracją po ostatnim raporcie ścieżki.">
    <ul className="divide-y">
      {detached.map(r => <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
        <span className="text-sm">{runName(r)} <Badge variant="outline" className="ml-1 font-normal">{iterationChain(runs, r.id).length > 1 ? "w innej ścieżce" : "osobny raport"}</Badge></span>
        <Button size="sm" variant="outline" onClick={() => { updateRun(r.id, { parentId: lastRun.id }); setActive(r.id) }}><Link2 />Dołącz jako iterację {p.iterations.length + 1}</Button>
      </li>)}
    </ul>
  </Section>

  const detach = (r: Run) => {
    // Kolejne iteracje odłączanego raportu przechodzą pod jego poprzednika.
    for (const child of runs.filter(x => x.parentId === r.id)) updateRun(child.id, { parentId: r.parentId })
    updateRun(r.id, x => { const next = { ...x }; delete next.parentId; return next })
  }

  return (
    <div className="space-y-10">
      <PageHeader eyebrow="Krok 5 z 5" title="Iteracje i postęp"
        description="Każdy kolejny raport po zmianie w GEO5 to iteracja. Wykresy pokazują, czy zmiany przybliżają ścianę do celu: wszystkie warunki w zakresie 75–95%."
        actions={<>
          {chains.length > 1 && <Select value={chain[0].id} onValueChange={id => setActive(iterationChain(runs, id).at(-1)!.id)}>
            <SelectTrigger className="w-[260px]"><span className="text-muted-foreground">Ścieżka:</span><SelectValue /></SelectTrigger>
            <SelectContent>{chains.map(c => <SelectItem key={c[0].id} value={c[0].id}>{runName(c[0])} ({c.length} {c.length === 1 ? "raport" : c.length < 5 ? "raporty" : "raportów"})</SelectItem>)}</SelectContent>
          </Select>}
          <AddIteration after={lastRun} compact />
        </>} />

      <Stagger className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric label="Iteracje w ścieżce" value={p.iterations.length} hint={`baza: ${runName(first.run)}`} />
        <Metric label="Najlepsza iteracja" info={<>Program porównuje iteracje w trzech krokach: (1) mniej niespełnionych warunków (powyżej 100%), (2) mniejsza odległość od celu, (3) więcej warunków w zakresie 75–95%. Brane są tylko iteracje z kompletnymi i niesprzecznymi wynikami wszystkich pięciu warunków.</>} value={p.best ? <span className="inline-flex items-center gap-1.5"><Star className="size-4 fill-current" />{p.best.index}. {runName(p.best.run)}</span> : "—"}
          hint={p.best ? `${p.best.inBand}/5 w zakresie · ${fmt(p.best.deviation)} p.p. od celu` : "wymaga pełnych wyników"} />
        <Metric label="Odległość od celu" info={<>Dla każdego warunku liczymy, o ile punktów procentowych (p.p.) wykorzystanie leży poza zakresem 75–95%, a potem sumujemy pięć wartości. Warunek w zakresie daje 0. <b>Im mniej, tym bliżej celu.</b> Zapis „20,5 → 8,0” oznacza odległość w pierwszej i w ostatniej iteracji.</>} value={<span className="tabular-nums">{p.iterations.length > 1 ? `${fmt(first.deviation)} → ${fmt(last.deviation)}` : fmt(first.deviation)} <span className="text-sm font-normal text-muted-foreground">p.p.</span></span>}
          hint={p.iterations.length > 1 ? <TrendBadge trend={overall} label={overall === "better" ? "bliżej celu niż baza" : overall === "worse" ? "dalej od celu niż baza" : undefined} /> : "suma odchyleń od zakresu 75–95%"} />
        <Metric label="Warunki w zakresie 75–95%" value={p.iterations.length > 1 ? `${first.inBand}/5 → ${last.inBand}/5` : `${first.inBand}/5`} hint={last.failed ? `niespełnione w ostatniej iteracji: ${last.failed}` : "wszystkie warunki spełnione w ostatniej iteracji"} />
      </Stagger>

      {p.iterations.length < 2 ? (
        <Section title="Dodaj pierwszą iterację" description="Na razie ścieżka zawiera tylko raport bazowy. Wykonaj zmianę z planu optymalizacji w kopii modelu GEO5, przelicz, wygeneruj raport PDF i wczytaj go tutaj.">
          <AddIteration after={lastRun} />
        </Section>
      ) : (
        <PageTabs label="Widoki postępu" value={tab} onChange={setTab} tabs={[
          { id: "wykres", label: "Wykres postępu" },
          { id: "odleglosc", label: "Odległość od celu" },
          { id: "tabela", label: "Poprawy i pogorszenia" },
          { id: "historia", label: "Historia zmian", badge: p.transitions.length },
        ]}>
          {tab === "wykres" && <Section title="Wykorzystanie warunków w kolejnych iteracjach"
            description="Każda linia to jeden warunek. Zielony pas to cel 75–95%, czerwona linia — granica 100%. Najedź na punkt, aby zobaczyć zmianę względem poprzedniej iteracji. Ikona w prawym górnym rogu zapisuje wykres jako PNG.">
            <IterationLines progress={p} height={440} />
          </Section>}

          {tab === "odleglosc" && <Section title="Odległość od celu" info="Suma odchyleń pięciu warunków od zakresu 75–95% w p.p. Przykład: warunki 50%, 80%, 80%, 80%, 98% dają 25 + 0 + 0 + 0 + 3 = 28 p.p. Zero oznacza, że wszystkie warunki są w zakresie docelowym." description="Suma punktów procentowych, o które warunki wychodzą poza 75–95%. Im krótszy słupek, tym lepiej. ★ najlepsza iteracja, ⚠ przekroczenie 100%.">
            <DeviationBars progress={p} />
          </Section>}

          {tab === "tabela" && <Section title="Poprawy i pogorszenia" description="Zmiana każdego warunku względem poprzedniej iteracji. „Poprawa” oznacza ruch w stronę zakresu 75–95%, a nie samą zmianę liczby.">
            <ProgressMatrix p={p} />
          </Section>}

          {tab === "historia" && <>
            <TabIntro title={<span className="inline-flex items-center gap-2">Historia zmian<InfoTip><b>Etykiety przy przejściu między iteracjami:</b><br/>Oceniamy tak samo jak „najlepszą iterację”: najpierw liczy się mniej niespełnionych warunków (powyżej 100%), potem mniejsza odległość od zakresu 75–95%, na końcu więcej warunków w zakresie.<br/>„projekt bliżej celu” — nowa iteracja wypada lepiej w tym porównaniu<br/>„projekt dalej od celu” — wypada gorzej, np. pojawiło się nowe przekroczenie 100%<br/>Etykieta przy pojedynczym warunku mówi, czy ten warunek zbliżył się do zakresu 75–95%, a nie tylko, czy liczba wzrosła.</InfoTip></span>}>Co zmieniono w modelu między kolejnymi raportami i jak to wpłynęło na pięć warunków.</TabIntro>
            <ol className="space-y-6">
              {p.transitions.map(t => <TransitionCard key={t.to.run.id} t={t} canDetach={t.to.run.id === lastRun.id} onDetach={() => detach(t.to.run)} />)}
            </ol>
            <Section title="Dodaj kolejną iterację"><AddIteration after={lastRun} /></Section>
            {detachedSection}
          </>}
        </PageTabs>
      )}

      {p.iterations.length < 2 && detachedSection}

      <WorkflowNav current="iterations" />
    </div>
  )
}
