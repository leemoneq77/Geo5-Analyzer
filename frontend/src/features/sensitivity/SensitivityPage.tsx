import { FlaskConical, Upload } from "lucide-react"
import { useMemo, useRef, useState } from "react"
import { EmptyState, PageHeader, Section } from "@/components/common/page"
import { InfoTip } from "@/components/common/visuals"
import { SensitivityHeatmap } from "@/components/charts/charts"
import { CommonCases, PdfPage } from "@/features/iterations/components/CommonCases"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { fmt, pct } from "@/domain/assessment/analysis"
import { PARAMS, SCENARIO_LABEL, sensitivity, type SeriesChoices } from "@/domain/sensitivity/sensitivity"
import { outcome } from "@/domain/comparison/caseComparison"
import { CONDITIONS } from "@/domain/assessment/conditions"
import { geo5 } from "@/domain/geo5/geo5Controls"
import { importFiles } from "@/state/importer"
import { navigate, setActive, setNominal, useRuns, useStore } from "@/state/store"
import type { Run } from "@/domain/types"

const nameOf = (r: Run) => r.meta.variant || r.fileName
function reportOptionLabel(run: Run) {
  const variant = run.meta.variant.trim()
  const file = run.fileName.trim()
  if (!file || !variant) return file || variant
  const stem = (name: string) => name.replace(/\.pdf$/i, "").normalize().toLocaleLowerCase("pl")
  return stem(variant) === stem(file) ? file : `${variant} · ${file}`
}
const choiceStyle = "rounded-md border border-input bg-background p-2 text-sm"
const dFmt = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 3 })
const status = {
  eligible: "Zgodny scenariusz", mixed: "Zmiana wieloparametrowa", step: "Inny krok",
  unknown: "Do sprawdzenia", same: "Te same dane wejściowe", other: "Inny model lub parametr",
}

function CaseLink({ run }: { run: Run }) {
  return <button className="text-left font-medium underline underline-offset-2" onClick={() => { setActive(run.id); navigate("assessment") }}>{nameOf(run)}</button>
}

function Series({ nominal, runs }: { nominal: Run; runs: Run[] }) {
  const [choices, setChoices] = useState<SeriesChoices>({})
  const result = sensitivity(nominal, runs, choices)
  const ranked = result.ranking.filter(row => row.maxAbs != null)
  const duplicates = result.roles.filter(r => r.candidates.length > 1)
  const targetConflicts = result.targets.filter(t => t.values.length > 1)
  return <>
    <Section title="Porównanie danych wejściowych" contentClassName="px-0 md:px-0">
      <Table>
        <TableHeader><TableRow><TableHead>Przebieg</TableHead><TableHead>Ocena pary z bazą</TableHead><TableHead>Różnice wejść</TableHead></TableRow></TableHeader>
        <TableBody>
          <TableRow><TableCell><CaseLink run={nominal} /></TableCell><TableCell>Nominalny</TableCell><TableCell>Wartości odniesienia</TableCell></TableRow>
          {result.reviews.map(({run, review, scope}) => <TableRow key={run.id}>
            <TableCell><CaseLink run={run}/></TableCell>
            <TableCell className="whitespace-normal"><b>{review.role ? SCENARIO_LABEL[review.role] : status[review.state]}</b><p className="text-sm text-muted-foreground">{review.reason}</p>
              {scope.some(s => !s.aligned) && <details><summary>Wspólny zakres z bazą A</summary><CommonCases scope={scope} a={nominal.id} b={run.id}/></details>}
            </TableCell>
            <TableCell className="whitespace-normal">{review.changes.slice(0,3).map(c => <div key={c.label}>{c.label}{c.label === "Obrys przekroju" ? " · zmiana współrzędnych" : `: ${c.before} → ${c.after}`}</div>)}
              {review.changes.length > 3 && <details><summary>Pozostałe zmiany ({review.changes.length - 3})</summary>{review.changes.slice(3).map(c => <div key={c.label}>{c.label}: {c.before} → {c.after}</div>)}</details>}
              {!review.changes.length && "—"}
            </TableCell></TableRow>)}
        </TableBody>
      </Table>
    </Section>
    {(duplicates.length > 0 || targetConflicts.length > 0) && <Section title="Wybór przebiegów do rankingu">
      <div className="space-y-3">
        {targetConflicts.map(t => <label key={t.param} className="flex flex-wrap items-center gap-2"><b>Badany parametr · {PARAMS.find(p => p.id === t.param)?.short}</b>
          <select className={choiceStyle} value={t.selected ?? ""} onChange={e => setChoices(c => ({ ...c, targets: { ...c.targets, [t.param]: e.target.value } }))}>
            <option value="">Wybierz pozycję modelu</option>{t.values.map(v => <option key={v.id} value={v.id}>{v.label}</option>)}
          </select></label>)}
        {duplicates.map(r => <label key={r.role} className="flex flex-wrap items-center gap-2"><b>{SCENARIO_LABEL[r.role]}</b>
          <select className={choiceStyle} value={r.selected ?? ""} onChange={e => setChoices(c => ({ ...c, runs: { ...c.runs, [r.role]: e.target.value } }))}>
            <option value="">Wybierz jeden raport</option>{r.candidates.map(v => <option key={v.id} value={v.id}>{reportOptionLabel(v)} · {v.id.slice(-6)}</option>)}
          </select></label>)}
      </div>
    </Section>}
    <Section title="Zmiana wykorzystania względem nominalnego · PDF [p.p.]">
      {ranked.length ? <SensitivityHeatmap result={result} onCell={id => { setActive(id); navigate("assessment") }} /> : <p>Brak porównywalnych par. Wczytaj raport ze zmianą jednego parametru i sprawdź uwagi powyżej.</p>}
      {result.cells.filter(c => c.exclusion).map(c => {
        const run = runs.find(r => r.id === c.runId)!
        const base = outcome(nominal,c.key), variant = outcome(run,c.key)
        const param = PARAMS.find(p => p.id === c.param)!
        return <div key={c.param+c.side+c.key} className="mt-3 rounded-md border p-3 text-sm">
          <b>{SCENARIO_LABEL[param[c.side]]} · {CONDITIONS[c.key].name} · poza rankingiem</b>
          <p>{c.exclusion} {base.manual && "Wpis dla bazy " + pct(base.current, 3) + "."} {variant.manual && "Wpis dla wariantu " + pct(variant.current, 3) + "."}</p>
          <p>PDF {nominal.fileName} {pct(base.pdf, 3)} <PdfPage id={nominal.id} source={base.source}/> → {run.fileName} {pct(variant.pdf, 3)} <PdfPage id={run.id} source={variant.source}/> · ΔU z PDF {fmt(c.pdfDelta, 3)} p.p.</p>
        </div>
      })}
    </Section>
    <Section title="Ranking wpływu">
      {ranked.length ? <ol className="space-y-3">{ranked.map((r,i) => <li key={r.param}>
        <strong>{i+1}. {r.label}</strong> · {r.available}/2 stron serii<br/>
        Największa zaobserwowana zmiana |ΔU| = {dFmt.format(r.maxAbs!)} p.p. · {r.key && CONDITIONS[r.key].name} ({r.delta! > 0 ? "+" : ""}{dFmt.format(r.delta!)} p.p.)
        <div className="text-sm text-muted-foreground">{r.range} · uwzględnione pary wyników PDF: {r.included}/{r.available * 5}</div>
        {r.runId && r.key && <div className="text-sm">PDF {nominal.fileName} <PdfPage id={nominal.id} source={nominal.conditions[r.key].source}/> → {runs.find(run => run.id === r.runId)?.fileName} <PdfPage id={r.runId} source={runs.find(run => run.id === r.runId)?.conditions[r.key].source}/></div>}
      </li>)}</ol> : <p>Do rankingu potrzebny jest przynajmniej jeden zgodny przebieg względem bazy.</p>}
    </Section>
  </>
}

/** Przykład do dymku ⓘ: największa zmiana z aktualnie wczytanych raportów albo przykład poglądowy. */
function exampleText(nominal: Run | undefined, runs: Run[]) {
  const top = nominal ? sensitivity(nominal, runs).ranking[0] : undefined
  const run = top?.runId ? runs.find(r => r.id === top.runId) : undefined
  if (nominal && run && top?.key && top.delta != null) {
    const sign = top.delta > 0 ? "+" : ""
    return `Z wczytanych raportów: ${CONDITIONS[top.key].name.toLowerCase()} ${pct(outcome(nominal, top.key).pdf)} → ${pct(outcome(run, top.key).pdf)} to ${sign}${fmt(top.delta, 1)} p.p.`
  }
  return "Przykład poglądowy: przesuw 80% → 96% to +16 p.p. Po wczytaniu raportów w tym miejscu pojawi się prawdziwa zmiana z Twoich danych."
}

export function Sensitivity() {
  const runs = useRuns()
  const nominalId = useStore(s => s.nominalId)
  const input = useRef<HTMLInputElement>(null)
  const nominal = runs.find(r => r.id === nominalId)
  const example = useMemo(() => exampleText(nominal, runs), [nominal, runs])
  return <div className="space-y-10">
    <PageHeader title={<span className="inline-flex items-center gap-2">Wrażliwość<InfoTip>
        <b>Za co odpowiada ta sekcja:</b> pokazuje, które dane wejściowe najmocniej zmieniają wyniki pięciu sprawdzeń ściany (obrót, przesuw, nośność podłoża, trzon, stateczność ogólna).
        <br/><b>Jak to działa:</b> wczytujesz raport nominalny i raporty, w których w GEO5 zmieniono jeden parametr (φ zasypki ±2°, poziom wody ±1 m, q ±20%). Aplikacja porównuje wykorzystanie każdego warunku z raportami i liczy różnicę w punktach procentowych (p.p.) jako „po zmianie minus bazowy”.
        <br/><b>Ranking:</b> parametry są ułożone według największej bezwzględnej różnicy. {example}
        <br/>Różnica nieznana (brak pary) nie jest liczona jako zero.
      </InfoTip></span>} description="Porównaj wyniki przy zmianie φ o 2°, poziomu wody o 1 m lub q o 20%. Zgodność dotyczy danych wejściowych odczytanych z raportów."
      actions={<>
        <input ref={input} type="file" accept="application/pdf,.pdf" multiple hidden onChange={e => { if (e.target.files) void importFiles(e.target.files); e.target.value = "" }}/>
        <Button onClick={() => input.current?.click()}><Upload/>Wczytaj serię raportów</Button>
      </>}/>
    {!runs.length ? <Card><EmptyState icon={<FlaskConical className="size-5"/>} title="Brak przebiegów" description="Wczytaj wariant nominalny i przeliczone raporty."/></Card> :
      <Section title="Wariant nominalny"><label className="flex flex-wrap items-center gap-2">Raport odniesienia
        <select className={choiceStyle} value={nominal?.id ?? ""} onChange={e => setNominal(e.target.value || null)}>
          <option value="">Wybierz raport nominalny</option>{runs.map(r => <option key={r.id} value={r.id}>{reportOptionLabel(r)}</option>)}
        </select></label>
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer font-medium">Gdzie zmienić badany parametr w GEO5?</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li><b>φ zasypki.</b> W „Grunty” edytuj kąt tarcia wewnętrznego materiału zasypki. Przypisanie materiału znajdziesz w {geo5.fill} dla zdefiniowanego zasypu lub w „Przyporządkowanie” dla gruntu z profilu.</li>
            <li><b>Poziom wody.</b> {geo5.water}. W schemacie ze zwierciadłem zwiększenie głębokości h₁ oznacza obniżenie poziomu wody.</li>
            <li><b>Obciążenie q.</b> Tryby → Obciążenie. Edytuj pozycję o nazwie z raportu i zmień q [kN/m²]. Po zapisaniu wartość widać w kolumnie „Wartość”.</li>
            <li><b>Spójność c gruntu pod stopą.</b> W „Przyporządkowanie” odszukaj grunt warstwy pod fundamentem. W „Grunty” edytuj spójność tego materiału. Parametr a w „Fundament” dotyczy styku podstawy z gruntem.</li>
          </ul>
        </details></Section>}
    {nominal && <Series key={nominal.id} nominal={nominal} runs={runs}/>}
  </div>
}
