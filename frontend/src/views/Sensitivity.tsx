import { FlaskConical, Upload, Wand2 } from "lucide-react"
import { useRef } from "react"
import { EmptyState, PageHeader, Section } from "@/components/app"
import { SensitivityHeatmap } from "@/components/charts"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { detectScenario, fmt, PARAMS, SCENARIO_LABEL, scenarioParams, sensitivity, utilizations } from "@/lib/analysis"
import { CONDITIONS } from "@/lib/conditions"
import { importFiles } from "@/lib/importer"
import { navigate, setActive, setNominal, toast, updateRun, useRuns, useStore } from "@/lib/store"
import { CONDITION_KEYS, type ScenarioKind } from "@/lib/types"
import { cn } from "@/lib/utils"

const SCEN: ScenarioKind[] = ["nominal", "phi-", "phi+", "water-", "water+", "q-", "q+", "c-", "c+", "variant", "none"]

export function Sensitivity() {
  const runs = useRuns()
  const nominalId = useStore(s => s.nominalId)
  const input = useRef<HTMLInputElement>(null)
  const nominal = runs.find(r => r.id === nominalId) ?? runs.find(r => r.scenario === "nominal") ?? null

  const autodetect = (nomId: string) => {
    const nom = runs.find(r => r.id === nomId)
    if (!nom) return
    setNominal(nomId)
    let n = 0
    for (const r of runs) {
      const s = r.id === nomId ? "nominal" : detectScenario(r, nom)
      if (!["none", "variant", "nominal"].includes(s)) n++
      updateRun(r.id, { scenario: s })
    }
    toast("Rozpoznano scenariusze", { text: `${n} przebiegów przypisano do zmian φ, wody, q lub c.`, tone: "success" })
  }

  const header = (
    <PageHeader title="Wrażliwość" description="Ten sam wariant przeliczony ze zmienionym jednym parametrem: φ ± 2°, woda ± 1 m, naziom ± 20 %."
      actions={<>
        <input ref={input} type="file" accept="application/pdf,.pdf" multiple hidden onChange={e => { if (e.target.files) void importFiles(e.target.files); e.target.value = "" }} />
        <Button onClick={() => input.current?.click()}><Upload />Wczytaj serię raportów</Button>
      </>} />
  )

  if (runs.length === 0) return <div className="space-y-6">{header}<Card><EmptyState icon={<FlaskConical className="size-5" />} title="Brak przebiegów" description="Wczytaj raport nominalny i raporty ze zmienionymi parametrami (co najmniej 3 pliki naraz)." /></Card></div>

  const result = nominal ? sensitivity(nominal, runs.filter(r => r.id !== nominal.id)) : null
  const pn = nominal ? scenarioParams(nominal) : null
  const un = nominal ? utilizations(nominal) : {}
  const top = result?.ranking[0]

  return (
    <div className="space-y-6">
      {header}

      <Section title="Seria przebiegów"
        action={<div className="flex items-center gap-2">
          <Select value={nominal?.id} onValueChange={autodetect}>
            <SelectTrigger size="sm" className="w-[240px]"><span className="text-muted-foreground">Nominalny:</span><SelectValue placeholder="wybierz" /></SelectTrigger>
            <SelectContent>{runs.map(r => <SelectItem key={r.id} value={r.id}>{r.meta.variant || r.fileName}</SelectItem>)}</SelectContent>
          </Select>
          {nominal && <Button variant="outline" size="sm" onClick={() => autodetect(nominal.id)}><Wand2 />Rozpoznaj</Button>}
        </div>}
        contentClassName="px-0">
        <Table>
          <TableHeader><TableRow><TableHead className="pl-6">Przebieg</TableHead><TableHead className="text-right">φ zasypki [°]</TableHead><TableHead className="text-right">ZWG [m]</TableHead><TableHead className="text-right">q [kPa]</TableHead><TableHead className="text-right">c podłoża [kPa]</TableHead>{CONDITION_KEYS.map(k => <TableHead key={k} className="text-right">{CONDITIONS[k].short}</TableHead>)}<TableHead className="pr-6">Scenariusz</TableHead></TableRow></TableHeader>
          <TableBody>
            {runs.map(r => {
              const p = scenarioParams(r)
              const u = utilizations(r)
              const diff = (x: number | null, y: number | null | undefined) => (x != null && y != null && Math.abs(x - y) > 1e-6 ? "font-semibold" : "")
              return (
                <TableRow key={r.id} data-state={r.id === nominal?.id ? "selected" : undefined}>
                  <TableCell className="pl-6"><button type="button" className="font-medium hover:underline" onClick={() => { setActive(r.id); navigate("results") }}>{r.meta.variant || r.fileName}</button></TableCell>
                  <TableCell className={cn("text-right tabular-nums", diff(p.phi, pn?.phi))}>{fmt(p.phi, 1)}</TableCell>
                  <TableCell className={cn("text-right tabular-nums", diff(p.water, pn?.water))}>{fmt(p.water, 2)}</TableCell>
                  <TableCell className={cn("text-right tabular-nums", diff(p.q, pn?.q))}>{fmt(p.q, 2)}</TableCell>
                  <TableCell className={cn("text-right tabular-nums", diff(p.c, pn?.c))}>{fmt(p.c, 2)}</TableCell>
                  {CONDITION_KEYS.map(k => {
                    const d = r.id !== nominal?.id && u[k] != null && un[k] != null ? u[k]! - un[k]! : null
                    return <TableCell key={k} className="text-right tabular-nums">{fmt(u[k])}{d != null && Math.abs(d) >= 0.05 && <span className={cn("ml-1 text-xs", d > 0 ? "text-destructive" : "text-muted-foreground")}>{d > 0 ? "+" : ""}{fmt(d)}</span>}</TableCell>
                  })}
                  <TableCell className="pr-6">
                    <Select value={r.scenario} onValueChange={v => (v === "nominal" ? autodetect(r.id) : updateRun(r.id, { scenario: v as ScenarioKind }))}>
                      <SelectTrigger size="sm" className="w-[150px]"><SelectValue /></SelectTrigger>
                      <SelectContent>{SCEN.map(s => <SelectItem key={s} value={s}>{SCENARIO_LABEL[s]}</SelectItem>)}</SelectContent>
                    </Select>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </Section>

      {!nominal || !result ? (
        <Card><EmptyState title="Wybierz przebieg nominalny" description="Względem niego liczone są zmiany wykorzystania w pozostałych scenariuszach." /></Card>
      ) : (
        <>
          <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
            <Section title="Zmiana wykorzystania względem nominalnego [p.p.]">
              <SensitivityHeatmap result={result} onCell={id => { setActive(id); navigate("results") }} />
            </Section>
            <Section title="Ranking wpływu">
              <ol className="space-y-3">
                {result.ranking.map((r, i) => (
                  <li key={r.param} className="flex gap-3">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium">{i + 1}</span>
                    <div className="text-sm">
                      <p className="font-medium">{r.label}</p>
                      {r.available ? <p className="text-muted-foreground">max |Δ| = <span className="font-medium text-foreground">{fmt(r.maxAbs)} p.p.</span>{r.key && <> · {CONDITIONS[r.key].name} ({r.delta! > 0 ? "+" : ""}{fmt(r.delta)})</>}{r.range && <><br />{r.range}</>}</p> : <p className="text-muted-foreground">brak przebiegów</p>}
                    </div>
                  </li>
                ))}
              </ol>
              {top?.key && <p className="mt-4 rounded-lg bg-muted/50 p-3 text-sm text-muted-foreground">Najsilniej działa <span className="font-medium text-foreground">{top.label}</span>: scenariusz {SCENARIO_LABEL[(PARAMS.find(p => p.id === top.param)!)[top.side!]]} zmienia warunek „{CONDITIONS[top.key].name.toLowerCase()}” o <span className="font-medium text-foreground">{top.delta! > 0 ? "+" : ""}{fmt(top.delta)} p.p.</span>{Math.abs(top.delta!) >= 5 ? " — parametr bardzo krytyczny." : "."}</p>}
            </Section>
          </div>

        </>
      )}
    </div>
  )
}
