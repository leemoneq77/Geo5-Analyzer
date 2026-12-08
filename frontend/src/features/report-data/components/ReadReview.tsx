import type { ReactNode } from "react"
import { ArrowLeft, FileSearch } from "lucide-react"
import { ReadIssues } from "@/features/report-data/components/ReadIssues"
import { KV } from "@/components/common/page"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { analyze, analysisStatusLabel, caseVerdictConflicts, fmt, pct } from "@/domain/assessment/analysis"
import { BANDS, CONDITIONS } from "@/domain/assessment/conditions"
import { openSource } from "@/state/store"
import { CONDITION_KEYS, type CheckCase, type ConditionKey, type Run, type SourceRef } from "@/domain/types"

export type ReviewSelection = "overview" | ConditionKey | null

export function caseLabel(cases: CheckCase[], item: CheckCase) {
  const sameName = cases.filter(other => other.label === item.label)
  if (sameName.length < 2) return item.label
  const page = item.source?.page
  const parts: string[] = []
  if (page != null) parts.push(`str. ${page}`)
  if (page == null || sameName.filter(other => other.source?.page === page).length > 1) {
    parts.push(`pozycja ${cases.indexOf(item) + 1}`)
  }
  return `${item.label} (${parts.join(", ")})`
}

/** Keep the citation with its operand when the PDF puts the two values on different pages. */
export function CaseSources({ runId, item }: { runId: string; item: CheckCase }) {
  const operands = [item.actingSource, item.resistingSource].filter((s): s is SourceRef => Boolean(s))
  const splitPair = operands.length === 2 && operands[0].page !== operands[1].page
  const literalResult = /^(?:Wykorzystanie|Utili[sz]ation|Współczynnik bezpieczeństwa|Factor of safety|Stopień stateczności|SF)/i.test(item.source?.text.trim() ?? "")
  const citations = item.source && (!splitPair || literalResult || !operands.some(ref => ref.page === item.source?.page))
    ? [...operands, item.source] : operands
  const pages = [...new Set(citations.map(s => s.page))]
  if (!pages.length) return <span className="text-muted-foreground">—</span>
  return <div className="flex flex-wrap gap-1">{pages.map(page => {
    const texts = [...new Set(citations.filter(s => s.page === page).map(s => s.text))]
    const text = texts.find(t => texts.every(other => t.includes(other))) ?? texts.join(" · ")
    return <Button type="button" key={page} size="sm" variant="outline" title={text}
      onClick={() => openSource(runId, page, text)}><FileSearch />str. {page}</Button>
  })}</div>
}

function ReferenceButton({ runId, source }: { runId: string; source?: SourceRef }) {
  if (!source) return null
  return <Button type="button" size="sm" variant="outline" onClick={() => openSource(runId, source.page, source.text)}>
    <FileSearch />str. {source.page}
  </Button>
}

function conditionText(key: ConditionKey) {
  if (key === "nosnosc") return "Sprawdzenie podłoża obejmuje porównanie naprężenia z nośnością oraz dostępne sprawdzenie mimośrodu."
  if (key === "statecznosc") return "Każda pozycja zachowuje metodę i kombinację z raportu. Pod wykorzystaniem znajdziesz sposób jego wyznaczenia."
  if (key === "trzon") return "Dla każdego rozpoznanego przekroju program zestawia dostępne sprawdzenia zginania i ścinania."
  return CONDITIONS[key].what
}

export function physicalValue(value: number) {
  if (value !== 0 && Math.abs(value) < 1e-10) return value.toLocaleString("pl-PL", { maximumSignificantDigits: 10 })
  return value.toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 10 })
}

function formatOperand(value: number | undefined, label?: string, unit?: string) {
  return value == null ? "—" : `${label ? label + " = " : ""}${physicalValue(value)}${unit ? " " + unit : ""}`
}

function utilizationMethod(item: CheckCase, key: ConditionKey) {
  if (key === "statecznosc" && item.actingLabel !== "SF_req") return "Procent z raportu"
  if (item.acting == null || item.resisting == null) return "Procent z raportu"
  return `${item.actingLabel ?? "Działanie"} / ${item.resistingLabel ?? "opór"} × 100%`
}

function conditionStatus(run: Run, key: ConditionKey) {
  const c = run.conditions[key]
  const partial = !!c.incompleteCases?.length || run.issues.some(issue => issue.field === key && issue.level === "error")
  const raw = c.utilization
  const over = (raw != null && raw > 100) || c.cases.some(item => !item.ambiguous && item.utilization > 100)
  if (c.extraChecks?.some(item => !item.satisfied)) return "Niespełnione sprawdzenie dodatkowe"
  const conflict = c.cases.some(item => caseVerdictConflicts(c, item))
    || (raw != null && c.geo5Verdict != null && c.geo5Verdict !== (raw <= 100))
  if (conflict) return over ? "Przekroczenie i rozbieżność z PDF" : "Rozbieżność z PDF"
  const adverse = c.geo5Verdict === false || c.cases.some(item => !item.ambiguous && item.satisfied === false)
  if (over) return "Przekroczenie"
  if (adverse) return "Negatywny werdykt GEO5"
  if (c.cases.some(item => item.ambiguous)) return "Do wyjaśnienia · powtórzony opis"
  if (partial || raw == null) return "Do sprawdzenia"
  if (c.manual || run.source === "manual") return "Wpis ręczny"
  if ((run.reviewVersion ?? 0) < 2) return "Starszy odczyt"
  return "Odczytano"
}

function ReviewOverview({ run, onSelect }: { run: Run; onSelect: (key: ConditionKey) => void }) {
  const a = analyze(run)
  const ordered = [...a.ranking.map(row => row.key), ...CONDITION_KEYS.filter(k => !a.rows.some(row => row.key === k))]
  return <>
    <div className="rounded-lg border bg-muted/30 px-4 py-3 text-sm">
      <span className="font-medium">{analysisStatusLabel[a.status]}</span>
      {a.reviewIssues.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-5">{a.reviewIssues.map((reason, i) => <li key={i}>{reason}</li>)}</ul>}
    </div>
    <Table>
      <TableHeader><TableRow>
        <TableHead>#</TableHead><TableHead>Warunek</TableHead><TableHead>U</TableHead><TableHead>Zapas do 100%</TableHead>
        <TableHead>Odchylenie od celu</TableHead><TableHead>Stan odczytu</TableHead>
      </TableRow></TableHeader>
      <TableBody>{ordered.map(key => {
        const row = a.rows.find(r => r.key === key)
        return <TableRow key={key}>
          <TableCell>{a.complete ? row?.rank ?? "—" : "—"}</TableCell>
          <TableCell><Button type="button" className="h-auto px-0 text-left" size="sm" variant="link" onClick={() => onSelect(key)}>{CONDITIONS[key].name}</Button></TableCell>
          <TableCell className="tabular-nums">{pct(row?.u)}</TableCell>
          <TableCell className="tabular-nums">{row ? `${fmt(row.reserve)} p.p.` : "—"}</TableCell>
          <TableCell>{row ? row.deviationText : "—"}</TableCell>
          <TableCell>{conditionStatus(run, key)}</TableCell>
        </TableRow>
      })}</TableBody>
    </Table>
    <p className="text-xs text-muted-foreground">Wybierz warunek, aby zobaczyć przypadki i strony PDF. Zapas wynosi 100% − U. 75–95% to zakres docelowy projektu. Od 95% wynik jest blisko granicy spełnienia.</p>
  </>
}

function ConditionEvidence({ run, conditionKey }: { run: Run; conditionKey: ConditionKey }) {
  const c = run.conditions[conditionKey]
  const issues = run.issues.filter(i => i.field === conditionKey && i.level !== "info")
  const pending = c.incompleteCases ?? []
  const row = analyze(run).rows.find(r => r.key === conditionKey)
  const numericalTop = c.cases.length ? Math.max(...c.cases.map(item => item.utilization)) : null
  const reviewed = (run.reviewVersion ?? 0) >= 2 && !c.reportedSections?.length && !pending.length && !issues.some(i => i.level === "error")
  const printedVerdict = c.geo5Verdict == null ? "brak odczytu" : c.geo5Verdict ? "spełnia" : "nie spełnia"
  const showCaseVerdicts = c.cases.some(item => item.satisfied != null)
  return <>
    <p className="text-sm text-muted-foreground">{conditionText(conditionKey)}</p>
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">{c.manual ? "Wartość wpisana ręcznie" : "Wykorzystanie"}</p>
        <p className="mt-1 font-semibold tabular-nums">{pct(c.utilization)}</p></div>
      <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Stan odczytu</p><p className="mt-1 font-medium">{conditionStatus(run, conditionKey)}</p>
        {row && <p className="mt-1 text-xs text-muted-foreground">{BANDS[row.band].label}</p>}</div>
      <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">{conditionKey === "trzon" ? "Werdykt GEO5 dla przekrojów trzonu" : "Werdykt zapisany w PDF"}</p><p className="mt-1 font-medium">{printedVerdict}</p></div>
    </div>
    {c.correction && <div className="rounded-md border px-3 py-2 text-sm"><p>Odczyt pierwotny: {pct(c.correction.original, 2)}. Wpis po korekcie: {pct(c.correction.value, 2)}.</p><p className="mt-1 text-xs text-muted-foreground">{c.correction.author} · {new Date(c.correction.at).toLocaleString("pl-PL")} · {c.correction.reason}</p></div>}
    {c.manual && c.cases.length > 0 && <p className="rounded-md bg-muted px-3 py-2 text-sm">W analizie użyto wartości wpisanej ręcznie. Największe odczytane U w poniższych przypadkach PDF wynosi {pct(numericalTop, 2)}.</p>}
    {c.cases.length > 0 && <div>
      <h3 className="mb-2 text-sm font-medium">Przypadki z raportu</h3>
      <Table>
        <TableHeader><TableRow>
          <TableHead>Przypadek</TableHead><TableHead>Działanie</TableHead><TableHead>Opór / nośność</TableHead>
          <TableHead>U</TableHead>{conditionKey === "przesuw" && <TableHead>Zapas siły</TableHead>}{showCaseVerdicts && <TableHead>{conditionKey === "trzon" ? "Werdykt przekroju" : "Werdykt GEO5"}</TableHead>}<TableHead>Źródło</TableHead>
        </TableRow></TableHeader>
        <TableBody>{c.cases.map((item, i) => {
          const largest = item.utilization === numericalTop
          return <TableRow key={item.id ?? i} data-state={largest && reviewed && !c.manual ? "selected" : undefined}>
            <TableCell className="max-w-52 whitespace-normal">
              <span className="font-medium">{caseLabel(c.cases, item)}</span>
              {item.ambiguous ? <span className="mt-1 block text-xs">Do wyjaśnienia</span> : largest && <span className="mt-1 block text-xs text-muted-foreground">{reviewed && !c.manual ? "Największe U" : "Maksimum z odczytanych liczb"}</span>}
            </TableCell>
            <TableCell className="tabular-nums">{formatOperand(item.acting, item.actingLabel, item.unit)}</TableCell>
            <TableCell className="tabular-nums">{formatOperand(item.resisting, item.resistingLabel, item.unit)}</TableCell>
            <TableCell className="font-medium tabular-nums">{pct(item.utilization, 2)}
              {(run.reviewVersion ?? 0) >= 2 && <span className="block text-xs font-normal text-muted-foreground">{utilizationMethod(item, conditionKey)}</span>}
            </TableCell>
            {conditionKey === "przesuw" && <TableCell className="tabular-nums">{item.resisting != null && item.acting != null && item.unit ? `${physicalValue(item.resisting - item.acting)} ${item.unit}` : "—"}</TableCell>}
            {showCaseVerdicts && <TableCell>{item.satisfied == null ? "—" : item.satisfied ? "spełnia" : "nie spełnia"}</TableCell>}
            <TableCell><CaseSources runId={run.id} item={item}/></TableCell>
          </TableRow>
        })}</TableBody>
      </Table>
      {conditionKey === "przesuw" && <p className="mt-2 text-xs text-muted-foreground">Zapas siły to Hres − Hact dla tej samej kombinacji. Wartość ujemna oznacza, że siła przesuwająca przekracza opór.</p>}
    </div>}
    {c.unrequiredReinforcement?.map(({ label, source }, i) => <div key={i} className="rounded-lg border p-3 text-sm">
      <p className="font-medium">{source.text}</p><span className="text-muted-foreground">{label}</span> <ReferenceButton runId={run.id} source={source}/>
    </div>)}
    {!!c.reportedSections?.length && <div className="space-y-3 rounded-lg border p-3 text-sm">
      <h3 className="font-medium">Werdykty przekrojów bez pełnego U</h3>
      {c.reportedSections.map((item,i) => <div key={i}><p><b>{item.label}</b> · {item.satisfied ? "spełnia" : "nie spełnia"} <ReferenceButton runId={run.id} source={item.source}/></p>
        {item.observations.map((obs,j) => <p key={j} className="text-muted-foreground">{obs.text} <ReferenceButton runId={run.id} source={obs}/></p>)}
      </div>)}
    </div>}
    {Boolean(c.extraChecks?.length) && <div className="rounded-lg border p-3 text-sm">
      <h3 className="mb-2 font-medium">Dodatkowe sprawdzenia w raporcie</h3>
      {c.extraChecks?.map((check, i) => <div key={i} className="flex flex-wrap items-center justify-between gap-2 py-1">
        <span>{check.label} · {check.satisfied ? "spełnia" : "nie spełnia"}</span><ReferenceButton runId={run.id} source={check.source}/>
      </div>)}
    </div>}
    <ReadIssues run={run} only={conditionKey}/>
    {!c.cases.length && !c.reportedSections?.length && !c.unrequiredReinforcement?.length && !pending.length && !issues.length && <p className="text-sm text-muted-foreground">{c.manual || run.source === "manual" ? "Dla wpisu ręcznego nie zapisano liczb składowych z PDF." : "Brak przypadków z raportu do pokazania."}</p>}
  </>
}

export function ReadReview({ run, selection, onSelect, explanation }: {
  run: Run; selection: ReviewSelection; onSelect: (value: ReviewSelection) => void; explanation?: ReactNode
}) {
  if (!selection) return null
  const overview = selection === "overview"
  const stem = run.stem
  const st = run.stability
  const b = run.bearing
  return <Dialog open onOpenChange={open => { if (!open) onSelect(null) }}>
    <DialogContent className="max-h-[90vh] overflow-auto sm:max-w-5xl">
      <DialogHeader>
        <DialogTitle>{overview ? "Sprawdź odczyt" : CONDITIONS[selection].name}</DialogTitle>
        <DialogDescription className="break-all">{run.meta.variant || run.fileName}{run.source === "pdf" && run.meta.variant !== run.fileName ? ` · ${run.fileName}` : ""}</DialogDescription>
      </DialogHeader>
      {overview ? <ReviewOverview run={run} onSelect={onSelect} /> : <div className="space-y-4">
        <Button type="button" size="sm" variant="ghost" onClick={() => onSelect("overview")}><ArrowLeft/>Wszystkie warunki</Button>
        <ConditionEvidence run={run} conditionKey={selection}/>
        {explanation}
        {(run.reviewVersion ?? 0) >= 2 && !run.conditions[selection].incompleteCases?.length && <>
          {selection === "nosnosc" && (b.e != null || b.eAlw != null) &&
            <div className="divide-y rounded-lg border px-3"><KV label="Mimośród e / dopuszczalny" value={`${fmt(b.e, 3)} / ${fmt(b.eAlw, 3)}`}/></div>}
          {selection === "trzon" && stem && <div className="divide-y rounded-lg border px-3">
            <KV label="Przekrój roboczy" value={stem.section || "—"}/>
            <KV label="Zbrojenie" value={stem.reinforcement || "—"}/>
            <KV label="Pole wymagane / zastosowane" value={`${fmt(stem.asReq, 1)} / ${fmt(stem.asProv, 1)} mm²`}/>
          </div>}
          {selection === "statecznosc" && st && <div className="divide-y rounded-lg border px-3">
            <KV label="Metoda w raporcie" value={st.method || "—"}/>
            {st.radius != null && <KV label="Promień powierzchni poślizgu" value={`${fmt(st.radius, 2)} m`}/>}
          </div>}
        </>}
        <details className="rounded-lg border p-3 text-sm"><summary className="cursor-pointer font-medium">Co wpływa na ten warunek?</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">{CONDITIONS[selection].drivers.map(item => <li key={item}>{item}</li>)}</ul></details>
      </div>}
    </DialogContent>
  </Dialog>
}
