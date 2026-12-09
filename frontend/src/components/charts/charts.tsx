import type { EChartsOption } from "echarts"
import { fmt, INFLUENCE, type Analysis, type Effect } from "@/domain/assessment/analysis"
import { PARAMS, SCENARIO_LABEL, type SensitivityResult } from "@/domain/sensitivity/sensitivity"
import { BANDS, CONDITIONS, TARGET_MIN, TARGET_MAX } from "@/domain/assessment/conditions"
import { CONDITION_KEYS, type ConditionKey, type ForceTable, type Run } from "@/domain/types"
import { baseOption, Chart, useChartTokens } from "./Chart"

const pctLabel = (v: number) => `${fmt(v)} %`

const thresholds = [60, TARGET_MIN, TARGET_MAX, 100]

export function UtilizationChart({ analysis }: { analysis: Analysis }) {
  // Dla dużego przekroczenia zachowujemy skalę, na której nadal widać wszystkie progi.
  const scale = Math.min(150, Math.max(110, ...analysis.rows.map(row => Math.ceil((row.u + 5) / 10) * 10)))
  const hasOverflow = analysis.rows.some(row => row.u > scale)
  const position = (u: number) => `${u / scale * 100}%`

  return <figure aria-label="Wykorzystanie pięciu warunków" className="space-y-2 text-sm">
    <div className="relative mx-2 h-11 text-xs font-medium tabular-nums" aria-label="Progi wykorzystania">
      {thresholds.map((value, i) => <div key={value} className="absolute inset-y-0" style={{ left: position(value) }}>
        <span className={`absolute -translate-x-1/2 whitespace-nowrap ${i % 2 ? "top-4" : "top-0"}`}>{value}%</span>
        <span aria-hidden="true" className={`absolute bottom-0 border-l ${i % 2 ? "top-8" : "top-4"} ${value === 100 ? "border-red-600" : "border-muted-foreground/60"}`}/>
      </div>)}
    </div>
    <ul className="space-y-2.5">
      {CONDITION_KEYS.map(key => {
        const row = analysis.rows.find(item => item.key === key)
        const overflow = row != null && row.u > scale
        return <li key={key} className="mx-2">
          <div className="mb-1 flex items-baseline justify-between gap-2">
            <span>{CONDITIONS[key].name}</span>
            <strong className="text-right tabular-nums">{row ? pctLabel(row.u) : "Brak wyniku"}</strong>
          </div>
          <div aria-hidden="true" title={row ? `Zapas do 100%: ${fmt(row.reserve)} p.p.` : undefined} className="relative h-3 rounded-sm bg-muted">
            <span className="absolute inset-y-0 bg-emerald-500/20" style={{ left: position(TARGET_MIN), width: position(TARGET_MAX - TARGET_MIN) }}/>
            {row && <span className="absolute inset-y-0.5 left-0 rounded-sm" style={{ width: position(Math.min(row.u, scale)), backgroundColor: BANDS[row.band].color }}/>}
            {thresholds.map(value => <span key={value} className={`absolute -inset-y-0.5 border-l ${value === 100 ? "border-l-2 border-red-600 dark:border-red-400" : "border-dashed border-foreground/60"}`} style={{ left: position(value) }}/>)}
            {overflow && <span className="absolute top-0 right-0 h-3 w-2 translate-x-1/2 bg-red-600 [clip-path:polygon(0_0,100%_50%,0_100%)] dark:bg-red-400"/>}
          </div>
        </li>
      })}
    </ul>
    <figcaption className="mx-2 pt-1 text-xs text-muted-foreground">
      Skala od 0 do {scale}%. Zielony pas oznacza zakres docelowy 75–95%, a czerwona kreska granicę spełnienia warunku (100%).
      {hasOverflow && " Strzałka oznacza wynik powyżej skali. Pełną wartość podano nad słupkiem."}
    </figcaption>
  </figure>
}

/** Kierunek zmiany: obecne wykorzystanie + strzałka i kolor wg spodziewanego efektu. */
export function EffectChart({ effects, intendedKey, height = 210 }: { effects: Effect[]; intendedKey?: ConditionKey; height?: number }) {
  const t = useChartTokens()
  const rows = [...effects].reverse()
  const color = (e: Effect) => (e.dir === 0 ? (t.dark ? "#525252" : "#d4d4d4") : e.dir < 0 || e.key === intendedKey ? BANDS.optimal.color : e.risk ? BANDS.near.color : t.seriesA)
  const arrow = (e: Effect) => (e.dir > 0 ? "↑" : e.dir < 0 ? "↓" : "")
  const option: EChartsOption = {
    ...baseOption(t),
    grid: { left: 8, right: 70, top: 4, bottom: 4, containLabel: true },
    xAxis: { type: "value", min: 0, max: 110, show: false },
    yAxis: { type: "category", data: rows.map(e => CONDITIONS[e.key].short), axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: t.text, fontSize: 12 } },
    tooltip: { ...baseOption(t).tooltip, trigger: "item", formatter: (p: unknown) => { const e = rows[(p as { dataIndex: number }).dataIndex]; return `<b>${e.name}</b> ${pctLabel(e.u ?? 0)}<br/>${e.dir === 0 ? "bez zmian" : e.dir > 0 ? (e.key === intendedKey ? "wzrośnie — wykorzystanie rezerwy" : e.risk ? "wzrośnie — kontroluj" : "wzrośnie") : "zmaleje (więcej zapasu)"}` } },
    series: [{
      type: "bar",
      barWidth: 14,
      showBackground: true,
      backgroundStyle: { color: t.grid, borderRadius: 4 },
      data: rows.map(e => ({ value: e.u ?? 0, itemStyle: { color: color(e), borderRadius: 4 } })),
      label: { show: true, position: "right", color: t.text, fontSize: 12, fontWeight: 600, formatter: (p: { dataIndex: number }) => { const e = rows[p.dataIndex]; return `${fmt(e.u)} % ${arrow(e)}` } },
      markLine: { silent: true, symbol: "none", label: { show: false }, data: [{ xAxis: 100, lineStyle: { color: BANDS.fail.color, type: "solid", width: 1 } }] as never },
    }],
  }
  return <Chart option={option} height={height} />
}

/** Ścieżka optymalizacji: wykorzystanie każdego warunku w kolejnych iteracjach. */
export function IterationChart({ runs, height = 300 }: { runs: Run[]; height?: number }) {
  const t = useChartTokens()
  const colors = [t.seriesA, t.seriesB, t.seriesC, t.dark ? "#c98500" : "#eda100", t.dark ? "#d55181" : "#e87ba4"]
  const option: EChartsOption = {
    ...baseOption(t),
    legend: { top: 0, textStyle: { color: t.muted }, icon: "roundRect", itemWidth: 10, itemHeight: 10 },
    grid: { left: 8, right: 24, top: 40, bottom: 8, containLabel: true },
    tooltip: { ...baseOption(t).tooltip, trigger: "axis", axisPointer: { type: "line", lineStyle: { color: t.axis } }, valueFormatter: v => (v == null ? "—" : pctLabel(v as number)) },
    xAxis: { type: "category", data: runs.map((r, i) => `${i + 1}. ${r.meta.variant || r.fileName.replace(/\.pdf$/i, "")}`), axisLine: { lineStyle: { color: t.axis } }, axisTick: { show: false }, axisLabel: { color: t.muted, fontSize: 11, interval: 0, width: 110, overflow: "truncate" } },
    yAxis: { type: "value", min: 0, max: v => Math.max(110, Math.ceil((v.max + 5) / 10) * 10), axisLabel: { color: t.dim, formatter: "{value} %" }, splitLine: { lineStyle: { color: t.grid } } },
    series: CONDITION_KEYS.map((k, i) => ({
      name: CONDITIONS[k].short,
      type: "line",
      symbolSize: 8,
      lineStyle: { width: 2, color: colors[i] },
      itemStyle: { color: colors[i], borderColor: t.surface, borderWidth: 2 },
      data: runs.map(r => r.conditions[k].utilization),
      ...(i === 0 ? { markArea: { silent: true, data: [[{ yAxis: 75, itemStyle: { color: t.targetFill, borderColor: t.targetEdge, borderWidth: 1, borderType: "dashed" } }, { yAxis: 95 }]] as never }, markLine: { silent: true, symbol: "none", data: [{ yAxis: 100, lineStyle: { color: BANDS.fail.color, width: 1.4 }, label: { formatter: "100 %", color: t.dim, fontSize: 10 } }] as never } } : {}),
    })),
  }
  return <Chart option={option} height={height} />
}

/** Mapa zmian wykorzystania względem przebiegu nominalnego (analiza wrażliwości). */
export function SensitivityHeatmap({ result, height = 340, onCell }: { result: SensitivityResult; height?: number; onCell?: (runId: string) => void }) {
  const t = useChartTokens()
  const cols = PARAMS.flatMap(p => [{ id: p.id, side: "minus" as const, label: SCENARIO_LABEL[p.minus] }, { id: p.id, side: "plus" as const, label: SCENARIO_LABEL[p.plus] }])
  const data = result.cells.map(c => ({ value: [cols.findIndex(col => col.id === c.param && col.side === c.side), CONDITION_KEYS.indexOf(c.key), c.delta ?? "-"], runId: c.runId, exclusion: c.exclusion }))
  const maxAbs = Math.max(5, ...result.cells.map(c => Math.abs(c.delta ?? 0)))
  const option: EChartsOption = {
    ...baseOption(t),
    grid: { left: 8, right: 12, top: 8, bottom: 64, containLabel: true },
    tooltip: { ...baseOption(t).tooltip, trigger: "item", formatter: (p: unknown) => {
      const {value: [col, row, delta], data: cell} = p as {value: [number, number, number | string]; data: {exclusion?: string}}
      const detail = typeof delta === "number" ? "ΔU z PDF " + fmt(delta, 3) + " p.p." : cell.exclusion ?? "Brak przebiegu"
      return `<b>${CONDITIONS[CONDITION_KEYS[row]].name}</b><br/>${cols[col].label}<br/>${detail}`
    } },
    xAxis: { type: "category", data: cols.map(c => c.label), axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: t.text, fontWeight: 600, fontSize: 11 } },
    yAxis: { type: "category", data: CONDITION_KEYS.map(k => CONDITIONS[k].name), axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: t.text, fontWeight: 600 } },
    visualMap: { min: -maxAbs, max: maxAbs, calculable: false, orient: "horizontal", left: "center", bottom: 4, itemWidth: 12, itemHeight: 180, text: ["wzrost wykorzystania", "spadek"], textStyle: { color: t.muted, fontSize: 11 }, inRange: { color: [t.divNeg, t.divMid, t.divPos] } },
    series: [{
      type: "heatmap",
      data: data as never,
      itemStyle: { borderColor: t.surface, borderWidth: 2, borderRadius: 4 },
      label: { show: true, color: t.text, fontSize: 12, fontWeight: 600, formatter: (p: { value: unknown }) => { const v = (p.value as [number, number, number | string])[2]; return typeof v === "number" ? `${v > 0 ? "+" : ""}${fmt(v)}` : "—" } },
    }],
  }
  return <Chart option={option} height={height} onClick={onCell ? p => { const d = p.data as { runId?: string }; if (d?.runId) onCell(d.runId) } : undefined} />
}

/** Jakościowa macierz wpływu zmian geometrii na zapas warunków. */
export function InfluenceMatrix({ highlight, height = 340 }: { highlight?: { limiting?: ConditionKey; reserve?: ConditionKey }; height?: number }) {
  const t = useChartTokens()
  const data = INFLUENCE.flatMap((row, y) => CONDITION_KEYS.map((k, x) => ({ value: [x, y, row.effect[k]] })))
  const symbols: Record<number, string> = { 2: "++", 1: "+", 0: "·", [-1]: "−", [-2]: "−−" }
  const option: EChartsOption = {
    ...baseOption(t),
    grid: { left: 8, right: 8, top: 30, bottom: 8, containLabel: true },
    tooltip: { ...baseOption(t).tooltip, trigger: "item", formatter: (p: unknown) => { const v = (p as { value: [number, number, number] }).value; const row = INFLUENCE[v[1]]; return `<b>${row.element} ${row.change}</b><br/>${CONDITIONS[CONDITION_KEYS[v[0]]].name}: <b>${v[2] > 0 ? "zwiększa zapas" : v[2] < 0 ? "zmniejsza zapas" : "pomijalny wpływ"}</b><br/><span style="color:${t.dim}">${row.note}</span>` } },
    xAxis: { type: "category", position: "top", data: CONDITION_KEYS.map(k => { const name = CONDITIONS[k].short; return k === highlight?.limiting ? `${name} ▲` : k === highlight?.reserve ? `${name} ▼` : name }), axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: t.text, fontWeight: 600, fontSize: 11 } },
    yAxis: { type: "category", inverse: true, data: INFLUENCE.map(r => `${r.element} ${r.change}`), axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: t.text, fontSize: 12 } },
    visualMap: { show: false, min: -2, max: 2, inRange: { color: [t.divPos, t.divMid, t.dark ? "#1f7a46" : "#8fd3a5"] } },
    series: [{ type: "heatmap", data: data as never, itemStyle: { borderColor: t.surface, borderWidth: 2, borderRadius: 4 }, label: { show: true, color: t.text, fontWeight: 700, formatter: (p: { value: unknown }) => symbols[(p.value as number[])[2]] } }],
  }
  return <Chart option={option} height={height} />
}

/** Udział sił w sumie sił poziomych (pasek segmentowy). */
export function HorizontalShare({ table }: { table: ForceTable }) {
  const t = useChartTokens()
  const rows = table.rows.filter(r => r.fhor > 0)
  const total = rows.reduce((s, r) => s + r.fhor, 0)
  const colors = [t.seriesB, t.seriesA, t.seriesC, "#eda100", "#e87ba4"]
  if (!total) return null
  return (
    <div>
      <div className="flex h-3 gap-[2px] overflow-hidden rounded-full">
        {rows.map((r, i) => <div key={r.name} title={`${r.name}: ${fmt(r.fhor, 2)} kN/m`} style={{ width: `${(r.fhor / total) * 100}%`, background: colors[i % colors.length] }} />)}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5">
        {rows.map((r, i) => (
          <span key={r.name} className="inline-flex items-center gap-2 text-xs text-muted-foreground">
            <span className="size-2 rounded-[3px]" style={{ background: colors[i % colors.length] }} />
            {r.name} <b className="text-foreground tabular-nums">{fmt((r.fhor / total) * 100, 0)} %</b>
          </span>
        ))}
      </div>
    </div>
  )
}
