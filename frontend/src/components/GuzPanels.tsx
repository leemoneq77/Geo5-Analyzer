import type { EChartsOption } from "echarts"
import { ArrowDown, ArrowRight, ArrowUp, Minus } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { fmt } from "@/lib/analysis"
import { BANDS, bandOf, CONDITIONS, TARGET_MAX, TARGET_MIN } from "@/lib/conditions"
import type { Patch } from "@/lib/guz"
import { methodLabel, type Prediction } from "@/lib/guzPredict"
import type { Change, GuzVariant } from "@/lib/variants"
import { CONDITION_KEYS, type ConditionKey, type Run } from "@/lib/types"
import { cn } from "@/lib/utils"
import { baseOption, Chart, useChartTokens } from "./Chart"

const num = (v: number, unit: string) => `${fmt(v, unit === "°" || unit === "m" ? 2 : unit === "szt." || unit === "mm" ? 0 : 2)}${unit ? ` ${unit}` : ""}`

export function Dot({ u }: { u: number | null | undefined }) {
  if (u == null) return <span className="inline-block size-2 shrink-0 rounded-full bg-muted-foreground/30" />
  return <span className="inline-block size-2 shrink-0 rounded-full" style={{ background: BANDS[bandOf(u)].color }} title={BANDS[bandOf(u)].label} />
}

export function UValue({ u, predicted, className }: { u: number | null | undefined; predicted?: boolean; className?: string }) {
  if (u == null) return <span className={cn("text-muted-foreground", className)}>—</span>
  return <span className={cn("inline-flex items-center gap-1.5 tabular-nums", predicted && "italic text-muted-foreground", className)}>
    <Dot u={u} />{predicted && "≈"}{fmt(u, 1)}%
  </span>
}

/** Tabela „co zmieniono”: pole, wartość przed i po, różnica oraz miejsce w GEO5. */
export function ChangesTable({ changes, compact }: { changes: Change[]; compact?: boolean }) {
  if (!changes.length) return <p className="text-sm text-muted-foreground">Brak zmian — plik jest identyczny z plikiem źródłowym.</p>
  return <Table>
    <TableHeader><TableRow>
      <TableHead>Pole</TableHead><TableHead className="text-right">Było</TableHead><TableHead className="w-6" /><TableHead>Jest</TableHead>
      <TableHead className="text-right">Zmiana</TableHead>{!compact && <TableHead>Gdzie sprawdzić w GEO5</TableHead>}
    </TableRow></TableHeader>
    <TableBody>
      {changes.map(c => {
        const d = c.after - c.before
        return <TableRow key={c.fieldId}>
          <TableCell className="whitespace-normal font-medium">{c.label}</TableCell>
          <TableCell className="text-right tabular-nums text-muted-foreground line-through decoration-muted-foreground/40">{num(c.before, c.unit)}</TableCell>
          <TableCell><ArrowRight className="size-3.5 text-muted-foreground" /></TableCell>
          <TableCell className="tabular-nums font-semibold">{num(c.after, c.unit)}</TableCell>
          <TableCell className={cn("text-right tabular-nums", d > 0 ? "text-sky-700 dark:text-sky-400" : "text-amber-700 dark:text-amber-400")}>{d > 0 ? "+" : "−"}{num(Math.abs(d), c.unit)}</TableCell>
          {!compact && <TableCell className="whitespace-normal text-xs text-muted-foreground">{c.geo5}</TableCell>}
        </TableRow>
      })}
    </TableBody>
  </Table>
}

function DirIcon({ dir }: { dir: number }) {
  if (dir > 0) return <ArrowUp className="size-3.5" />
  if (dir < 0) return <ArrowDown className="size-3.5" />
  return <Minus className="size-3.5" />
}

/** Wpływ na wykorzystanie: zielony, gdy wynik zbliża się do pasma 75–95% (lub z niego nie wychodzi). */
export function towardBand(before: number | null, after: number | null) {
  if (before == null || after == null) return 0
  const dist = (u: number) => (u < TARGET_MIN ? TARGET_MIN - u : u >= TARGET_MAX ? u - TARGET_MAX + 0.01 : 0)
  if (after > 100 && before <= 100) return -1
  const d0 = dist(before), d1 = dist(after)
  if (Math.abs(d1 - d0) < 0.05) return 0
  return d1 < d0 ? 1 : -1
}

/** Panel prognozy: przed (wynik GEO5) → po (szacunek programu). */
export function PredictionTable({ prediction, basisLabel }: { prediction: Prediction; basisLabel?: string }) {
  return <div className="space-y-3">
    <Table>
      <TableHeader><TableRow>
        <TableHead>Warunek</TableHead><TableHead className="text-right">{basisLabel ?? "Teraz (GEO5)"}</TableHead><TableHead className="w-6" />
        <TableHead>Po zmianie (prognoza)</TableHead><TableHead className="text-right">Δ</TableHead><TableHead>Jak liczone</TableHead>
      </TableRow></TableHeader>
      <TableBody>
        {CONDITION_KEYS.map(k => {
          const r = prediction.rows[k]
          const d = r.after != null && r.before != null ? r.after - r.before : null
          const tone = towardBand(r.before, r.after)
          return <TableRow key={k}>
            <TableCell className="font-medium">{CONDITIONS[k].name}</TableCell>
            <TableCell className="text-right"><UValue u={r.before} /></TableCell>
            <TableCell className="text-muted-foreground"><DirIcon dir={r.dir} /></TableCell>
            <TableCell>{r.method === "model" ? <UValue u={r.after} className="font-semibold" />
              : r.method === "kierunek" ? <span className="text-sm">{r.dir > 0 ? "wzrośnie" : r.dir < 0 ? "zmaleje" : "niepewne"}</span>
              : <span className="text-sm text-muted-foreground">bez zmian</span>}</TableCell>
            <TableCell className={cn("text-right tabular-nums text-sm", tone > 0 && "text-emerald-700 dark:text-emerald-400", tone < 0 && "text-red-700 dark:text-red-400")}>
              {d == null || Math.abs(d) < 0.05 ? "" : `${d > 0 ? "+" : "−"}${fmt(Math.abs(d), 1)} p.p.`}
            </TableCell>
            <TableCell className="max-w-[340px] whitespace-normal text-xs text-muted-foreground">
              <Badge variant={r.method === "model" ? "secondary" : "outline"} className="mr-1.5 align-middle">{methodLabel[r.method]}</Badge>{r.note}
            </TableCell>
          </TableRow>
        })}
      </TableBody>
    </Table>
    {prediction.warnings.length > 0 && <ul className="space-y-1 text-sm text-amber-800 dark:text-amber-300">{prediction.warnings.map(w => <li key={w}>⚠ {w}</li>)}</ul>}
    {prediction.assumptions.length > 0 && <details className="text-xs text-muted-foreground">
      <summary className="cursor-pointer select-none">Założenia modelu ({prediction.assumptions.length})</summary>
      <ul className="mt-1 list-disc space-y-0.5 pl-5">{prediction.assumptions.map(a => <li key={a}>{a}</li>)}</ul>
    </details>}
  </div>
}

/** Lista zapisanych bajtów (dowód, że zmieniono wyłącznie wskazane liczby). */
export function PatchList({ patches }: { patches: Patch[] }) {
  return <div className="max-h-64 overflow-auto rounded-md border">
    <table className="w-full text-xs">
      <thead className="sticky top-0 bg-muted text-left"><tr><th className="px-2 py-1 font-medium">Offset</th><th className="px-2 py-1 font-medium">Co</th><th className="px-2 py-1 text-right font-medium">Przed</th><th className="px-2 py-1 text-right font-medium">Po</th></tr></thead>
      <tbody className="font-mono">
        {patches.map(p => <tr key={p.offset} className="border-t"><td className="px-2 py-0.5">0x{p.offset.toString(16).padStart(5, "0")}</td><td className="px-2 py-0.5 font-sans">{p.what}</td><td className="px-2 py-0.5 text-right">{+p.before.toFixed(6)}</td><td className="px-2 py-0.5 text-right">{+p.after.toFixed(6)}</td></tr>)}
      </tbody>
    </table>
  </div>
}

/* ─────────────────────────── oś iteracji ─────────────────────────── */

export interface AxisPoint {
  variant: GuzVariant
  label: string
  run: Run | null
  values: Record<ConditionKey, { u: number | null; predicted: boolean }>
}

export function axisPoints(variants: GuzVariant[], runs: Run[]): AxisPoint[] {
  return variants.map(v => {
    const run = runs.find(r => r.id === v.runId) ?? null
    const values = {} as AxisPoint["values"]
    for (const k of CONDITION_KEYS) {
      const actual = run?.conditions[k].utilization ?? null
      const p = v.prediction?.rows[k]
      values[k] = actual != null ? { u: actual, predicted: false } : { u: p ? (p.after ?? (p.method === "bez zmian" ? p.before : null)) : null, predicted: true }
    }
    return { variant: v, label: `W${v.iteration}`, run, values }
  })
}

export function IterationAxisChart({ points, height = 320 }: { points: AxisPoint[]; height?: number }) {
  const t = useChartTokens()
  const colors = [t.seriesA, t.seriesB, t.seriesC, t.dark ? "#c98500" : "#eda100", t.dark ? "#d55181" : "#e87ba4"]
  const labels = points.map(p => `${p.label}\n${p.variant.name.replace(/^W\d+\s*·\s*/, "").slice(0, 18)}`)
  const series = CONDITION_KEYS.flatMap((k, i) => {
    const actual = points.map(p => (p.values[k].predicted ? null : p.values[k].u))
    // Linia prognozy łączy ostatni wynik GEO5 z prognozą następnego kroku.
    const predicted = points.map((p, j) => {
      if (p.values[k].predicted) return p.values[k].u
      const next = points[j + 1]
      return next?.values[k].predicted && next.values[k].u != null ? p.values[k].u : null
    })
    return [
      { name: CONDITIONS[k].short, type: "line" as const, connectNulls: true, symbolSize: 9, lineStyle: { width: 2.4, color: colors[i] }, itemStyle: { color: colors[i], borderColor: t.surface, borderWidth: 2 }, data: actual,
        ...(i === 0 ? { markArea: { silent: true, itemStyle: { color: `${BANDS.optimal.color}1f` }, data: [[{ yAxis: TARGET_MIN }, { yAxis: TARGET_MAX }]] as never },
          markLine: { silent: true, symbol: "none", data: [{ yAxis: 100, lineStyle: { color: BANDS.fail.color, width: 1.4 }, label: { formatter: "100 %", color: t.dim, fontSize: 10 } }] as never } } : {}) },
      { name: CONDITIONS[k].short, type: "line" as const, connectNulls: false, symbol: "emptyCircle", symbolSize: 8, lineStyle: { width: 1.6, type: "dashed" as const, color: colors[i] }, itemStyle: { color: colors[i] }, data: predicted, tooltip: { show: true } },
    ]
  })
  const option: EChartsOption = {
    ...baseOption(t),
    legend: { top: 0, data: CONDITION_KEYS.map(k => CONDITIONS[k].short), textStyle: { color: t.muted }, icon: "roundRect", itemWidth: 10, itemHeight: 10 },
    grid: { left: 8, right: 24, top: 40, bottom: 8, containLabel: true },
    tooltip: { ...baseOption(t).tooltip, trigger: "axis", formatter: (raw: unknown) => {
      const items = raw as Array<{ dataIndex: number; seriesIndex: number; value: number | null; color: string }>
      const p = points[items[0]?.dataIndex ?? 0]
      if (!p) return ""
      const lines = CONDITION_KEYS.map((k, i) => {
        const v = p.values[k]
        return `<span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${colors[i]};margin-right:6px"></span>${CONDITIONS[k].short}: <b>${v.u == null ? "—" : (v.predicted ? "≈" : "") + fmt(v.u, 1) + " %"}</b>${v.predicted && v.u != null ? " <i style='opacity:.7'>prognoza</i>" : ""}`
      })
      return `<b>${p.label} · ${p.variant.name.replace(/^W\d+\s*·\s*/, "")}</b><br/>${p.run ? "wynik z GEO5" : "czeka na obliczenie w GEO5"}<br/>${lines.join("<br/>")}`
    } },
    xAxis: { type: "category", data: labels, boundaryGap: true, axisLine: { lineStyle: { color: t.axis } }, axisTick: { show: false }, axisLabel: { color: t.muted, fontSize: 11, interval: 0, lineHeight: 15 } },
    yAxis: { type: "value", min: v => Math.max(0, Math.floor((v.min - 10) / 10) * 10), max: v => Math.max(105, Math.ceil((v.max + 5) / 10) * 10), axisLabel: { color: t.dim, formatter: "{value} %" }, splitLine: { lineStyle: { color: t.grid } } },
    series,
  }
  return <Chart option={option} height={height} />
}
