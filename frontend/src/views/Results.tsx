import { AlertTriangle, BarChart3 } from "lucide-react"
import { useState } from "react"
import { BandLabel, EmptyState, KV, NextStep, PageHeader, Section } from "@/components/app"
import { HorizontalShare, UtilizationChart } from "@/components/charts"
import { ConditionTile, InfoTip, StatusTiles } from "@/components/visuals"
import { ConditionsSchema, markerNo } from "@/components/ConditionsSchema"
import { PdfFigure } from "@/components/PdfFigure"
import { Badge } from "@/components/ui/badge"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { analyze, fmt, optimizationPlan, pct } from "@/lib/analysis"
import { BANDS, CONDITIONS } from "@/lib/conditions"
import { navigate, openSource, useActiveRun } from "@/lib/store"
import { CONDITION_KEYS, type ConditionKey, type Run } from "@/lib/types"
import { CheckCircle2, FileSearch, XCircle } from "lucide-react"

export function NoRun() {
  return (
    <Card>
      <EmptyState icon={<BarChart3 className="size-5" />} title="Nie wybrano wariantu" description="Wczytaj raport GEO5 w kroku 1." action={<Button onClick={() => navigate("reports")}>Przejdź do raportów</Button>} />
    </Card>
  )
}

function Verdict({ v }: { v: boolean | null | undefined }) {
  if (v == null) return <span className="text-muted-foreground">—</span>
  return v ? <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="size-4 text-emerald-600" />spełnia</span> : <span className="inline-flex items-center gap-1.5"><XCircle className="size-4 text-destructive" />nie spełnia</span>
}

/** Szczegóły jednego warunku: co sprawdza, wzór, wartości z raportu i źródło. */
function ConditionDialog({ run, k, onClose }: { run: Run; k: ConditionKey | null; onClose: () => void }) {
  if (!k) return null
  const info = CONDITIONS[k]
  const c = run.conditions[k]
  const row = analyze(run).rows.find(r => r.key === k)
  const b = run.bearing
  const s = run.stem
  const st = run.stability
  return (
    <Dialog open onOpenChange={o => { if (!o) onClose() }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{info.name}{row && <span className="ml-2 text-muted-foreground tabular-nums">{pct(row.u)}</span>}</DialogTitle>
          <DialogDescription>{info.group}</DialogDescription>
        </DialogHeader>
        <div className="space-y-5 text-sm">
          <p className="leading-relaxed text-muted-foreground">{info.what}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Jak liczymy wykorzystanie</p><p className="mt-1 font-mono font-medium">{info.formula}</p><p className="text-xs text-muted-foreground">{info.formulaText}</p></div>
            <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Interpretacja</p><div className="mt-1">{row ? <BandLabel band={row.band} /> : "—"}</div><p className="text-xs text-muted-foreground">{row ? `zapas ${fmt(row.reserve)} p.p. · ${row.deviationText}` : "brak wyniku"}</p></div>
          </div>
          <div>
            <p className="mb-2 font-medium">Wartości z raportu</p>
            {c.cases.length ? (
              <Table>
                <TableHeader><TableRow><TableHead>Przypadek</TableHead><TableHead className="text-right">Utrzymujące</TableHead><TableHead className="text-right">Działające</TableHead><TableHead className="text-right">Wykorzystanie</TableHead><TableHead>GEO5</TableHead><TableHead className="text-right">Źródło</TableHead></TableRow></TableHeader>
                <TableBody>
                  {c.cases.map((cs, i) => (
                    <TableRow key={i} data-state={cs.label === c.decisive ? "selected" : undefined}>
                      <TableCell className="font-medium">{cs.label}</TableCell>
                      <TableCell className="text-right tabular-nums">{cs.resisting != null ? `${cs.resistingLabel} = ${fmt(cs.resisting, 2)}` : "—"}</TableCell>
                      <TableCell className="text-right tabular-nums">{cs.acting != null ? `${cs.actingLabel} = ${fmt(cs.acting, 2)}` : "—"}</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">{pct(cs.utilization, 2)}</TableCell>
                      <TableCell><Verdict v={cs.satisfied} /></TableCell>
                      <TableCell className="text-right">{cs.source ? <Button variant="ghost" size="sm" onClick={() => openSource(run.id, cs.source!.page, cs.source!.text)}><FileSearch />str. {cs.source.page}</Button> : "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : <p className="text-muted-foreground">{c.manual ? "Wartość wpisana ręcznie." : "Brak danych w raporcie."}</p>}
            {c.cases.length > 1 && <p className="mt-2 text-xs text-muted-foreground">Decyduje wyróżniony wiersz (największe wykorzystanie).</p>}
          </div>
          {k === "nosnosc" && b.sigma != null && (
            <div className="divide-y rounded-lg border px-3">
              <KV label="Naprężenie σ / nośność R_d" value={`${fmt(b.sigma, 2)} / ${fmt(b.rd, 2)} kPa`} />
              <KV label="Mimośród e / dopuszczalny" value={`${fmt(b.e, 3)} / ${fmt(b.eAlw, 3)}`} />
            </div>
          )}
          {k === "trzon" && s && (
            <div className="divide-y rounded-lg border px-3">
              <KV label="Przekrój roboczy" value={s.section} />
              <KV label="Zbrojenie" value={s.reinforcement || "—"} />
              <KV label="Zginanie M_Ed / M_Rd" value={`${fmt(s.mEd, 2)} / ${fmt(s.mRd, 2)} kNm`} />
              <KV label="Ścinanie V_Ed / V_Rd" value={`${fmt(s.vEd, 2)} / ${fmt(s.vRd, 2)} kN`} />
              <KV label="Pole zbrojenia wym. / zast." value={`${fmt(s.asReq, 1)} / ${fmt(s.asProv, 1)} mm²`} />
            </div>
          )}
          {k === "statecznosc" && st && (
            <div className="divide-y rounded-lg border px-3">
              <KV label="Metoda" value={st.method || "—"} />
              <KV label="Powierzchnia poślizgu" value={`kołowa, R = ${fmt(st.radius, 2)} m, środek (${fmt(st.centerX, 2)}; ${fmt(st.centerZ, 2)})`} />
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div><p className="mb-1 font-medium">Co wpływa na warunek</p><ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">{info.drivers.map(d => <li key={d}>{d}</li>)}</ul></div>
            <div><p className="mb-1 font-medium">Jak zwiększyć zapas</p><ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">{info.relieve.map(d => <li key={d}>{d}</li>)}</ul></div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function ModelData({ run }: { run: Run }) {
  const ft = run.forces.find(f => /Analiza/.test(f.title) && /2/.test(f.combo)) ?? run.forces[0]
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div>
        <p className="mb-2 text-sm font-medium">Grunty</p>
        <Table>
          <TableHeader><TableRow><TableHead>Grunt</TableHead><TableHead className="text-right">φ [°]</TableHead><TableHead className="text-right">c [kPa]</TableHead><TableHead className="text-right">γ [kN/m³]</TableHead></TableRow></TableHeader>
          <TableBody>{run.soils.map(s => <TableRow key={s.name}><TableCell className="font-medium">{s.name}</TableCell><TableCell className="text-right tabular-nums">{fmt(s.phi, 1)}</TableCell><TableCell className="text-right tabular-nums">{fmt(s.c, 1)}</TableCell><TableCell className="text-right tabular-nums">{fmt(s.gamma, 1)}</TableCell></TableRow>)}</TableBody>
        </Table>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium">Siły poziome</p>
        {ft ? <HorizontalShare table={ft} /> : <p className="text-sm text-muted-foreground">—</p>}
        <div className="mt-4 divide-y">
          <KV label="Woda za ścianą" value={run.waterDepth != null ? `${fmt(run.waterDepth, 2)} m p.p.t.` : "brak"} />
          {run.surcharges.map(s => <KV key={s.name} label={s.name} value={`${fmt(s.value, 2)} kN/m²`} />)}
        </div>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium">Ustawienia i materiały</p>
        <div className="divide-y">
          {run.settings.slice(0, 4).map(s => <KV key={s.label} label={s.label} value={s.value} />)}
          {run.materials.filter(m => /Beton|Stal/.test(m.label)).map(m => <KV key={m.label} label={m.label} value={m.value} />)}
        </div>
      </div>
    </div>
  )
}

export function Results() {
  const run = useActiveRun()
  const [open, setOpen] = useState<ConditionKey | null>(null)
  if (!run) return <NoRun />
  const a = analyze(run)
  const plan = optimizationPlan(run, a)
  const g = run.geometry
  const errors = run.issues.filter(i => i.level !== "info")
  // Najpierw obraz dodany do raportu, potem rysunek modelu GEO5, na końcu powiększenie ściany.
  const wallFigure = run.figures?.find(f => f.kind === "image") ?? run.figures?.find(f => f.kind === "model") ?? run.figures?.find(f => f.kind === "wall")
  const modelFigure = run.figures?.find(f => f.kind === "wall" && f !== wallFigure)

  return (
    <div className="space-y-6">
      <PageHeader title={run.meta.variant || run.fileName} description={plan.headline} />

      {errors.length > 0 && (
        <Alert>
          <AlertTriangle className="text-amber-600" />
          <AlertTitle>Sprawdź odczyt</AlertTitle>
          <AlertDescription>{errors.map((e, i) => <p key={i}>{e.message}</p>)}</AlertDescription>
        </Alert>
      )}

      <StatusTiles analysis={a} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {CONDITION_KEYS.map(k => <ConditionTile key={k} name={CONDITIONS[k].name} row={a.rows.find(r => r.key === k)} onClick={() => setOpen(k)} />)}
      </div>

      <Section title={<span className="inline-flex items-center gap-2">Porównanie warunków<InfoTip>Zielony pas to cel 75–95 %, czerwona linia to 100 % (granica nośności). Rozrzut = różnica między najbardziej i najmniej wykorzystanym warunkiem; powyżej 30 p.p. projekt jest niezrównoważony.</InfoTip></span>}
        action={<span className={`rounded-md border px-2.5 py-1 text-sm tabular-nums ${a.spread > 30 ? "border-amber-500/50 text-amber-700 dark:text-amber-500" : ""}`}>rozrzut {fmt(a.spread)} p.p.</span>}>
        <UtilizationChart analysis={a} />
      </Section>

      <div className="grid gap-6 xl:grid-cols-2">
        <Section title={<span className="inline-flex items-center gap-2">Gdzie działają warunki<InfoTip>Numery pokazują miejsce sprawdzenia: 1 obrót wokół krawędzi palca, 2 przesuw w poziomie posadowienia, 3 nośność podłoża pod stopą, 4 przekrój roboczy trzonu, 5 kołowa powierzchnia poślizgu. Kolor = zakres wykorzystania.</InfoTip></span>}
          action={<Badge variant="outline">Rysunek poglądowy</Badge>}>
          <ConditionsSchema analysis={a} />
          <p className="mt-1 text-center text-xs text-muted-foreground">Rysunek poglądowy — nie w skali, nie przedstawia geometrii tego wariantu.</p>
          <div className="mt-4 grid gap-1.5 sm:grid-cols-2">
            {CONDITION_KEYS.map(k => {
              const r = a.rows.find(x => x.key === k)
              return (
                <button key={k} type="button" onClick={() => setOpen(k)} className="flex items-center gap-2.5 rounded-md px-1.5 py-1 text-left hover:bg-muted/50">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: r ? BANDS[r.band].color : "var(--muted-foreground)" }}>{markerNo(k)}</span>
                  <span className="flex-1 text-sm">{CONDITIONS[k].name}</span>
                  <span className="text-sm font-semibold tabular-nums">{pct(r?.u)}</span>
                </button>
              )
            })}
          </div>
        </Section>
        <Section title="Ściana z raportu GEO5" action={<Badge variant="secondary">Rysunek z PDF</Badge>}>
          {wallFigure ? <PdfFigure run={run} figure={wallFigure} /> : (
            <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
              {run.source === "manual" ? "Wariant wpisany ręcznie — brak raportu PDF z rysunkiem." : "W tym raporcie nie znaleziono rysunku konstrukcji. Dodaj w GEO5 analizę stateczności zbocza albo obrazek do raportu."}
            </p>
          )}
          {modelFigure && wallFigure && <div className="mt-4"><PdfFigure run={run} figure={modelFigure} width={300} /></div>}
          <div className="mt-4 divide-y">
            <KV label="H × B" value={`${fmt(g.height, 2)} × ${fmt(g.baseWidth, 2)} m`} />
            <KV label="Pięta / palec" value={`${fmt(g.heel, 2)} / ${fmt(g.toe, 2)} m`} />
            <KV label="Trzon góra / dół" value={`${fmt(g.stemTop, 2)} / ${fmt(g.stemBottom, 2)} m`} />
            <KV label="Stopa / ząb" value={`${fmt(g.footingThickness, 2)} m / ${g.tooth ? `${fmt(g.tooth.width, 2)} × ${fmt(g.tooth.depth, 2)} m` : "brak"}`} />
          </div>
        </Section>
      </div>

      <Card className="px-6 py-2">
        <Accordion type="single" collapsible>
          <AccordionItem value="model">
            <AccordionTrigger>Dane modelu z raportu</AccordionTrigger>
            <AccordionContent><ModelData run={run} /></AccordionContent>
          </AccordionItem>
        </Accordion>
      </Card>

      <NextStep text="Co zmienić w kolejnym przebiegu?" label="Dalej: Optymalizacja" onClick={() => navigate("optimize")} />

      <ConditionDialog run={run} k={open} onClose={() => setOpen(null)} />
    </div>
  )
}
