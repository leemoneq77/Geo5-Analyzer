import type { EChartsOption } from "echarts"
import { fmt } from "@/domain/assessment/analysis"
import { BANDS, CONDITIONS, TARGET_MAX, TARGET_MIN } from "@/domain/assessment/conditions"
import { runName, type Progress } from "@/domain/iterations/progress"
import { CONDITION_KEYS } from "@/domain/types"
import { useIsMobile } from "@/hooks/use-mobile"
import { baseOption, Chart, useChartTokens, type ChartTokens } from "./Chart"

/** Paleta kategorialna (kolejność stała, sprawdzona pod kątem daltonizmu) — tożsamość warunku, nie ocena. */
export function seriesColors(t: ChartTokens) {
  return t.dark ? ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b"] : ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac"]
}

const label = (p: Progress, i: number) => `${i + 1}. ${runName(p.chain[i])}`

const saveImage = (t: ChartTokens, name: string) => ({
  show: true, right: 0, top: 0, itemSize: 14,
  feature: { saveAsImage: { title: "Zapisz PNG", name, pixelRatio: 2, backgroundColor: t.surface } },
  iconStyle: { borderColor: t.muted },
})

/** Wykorzystanie pięciu warunków w kolejnych iteracjach na tle zakresu docelowego. */
export function IterationLines({ progress, height = 380 }: { progress: Progress; height?: number }) {
  const t = useChartTokens()
  const narrow = useIsMobile()
  const colors = seriesColors(t)
  const values = progress.iterations.flatMap(m => Object.values(m.u) as number[])
  const minU = values.length ? Math.min(...values) : 0, maxU = values.length ? Math.max(...values) : 100
  const yMin = Math.max(0, Math.floor((Math.min(minU, TARGET_MIN) - 10) / 10) * 10)
  const yMax = Math.max(110, Math.ceil((maxU + 5) / 10) * 10)
  const last = progress.iterations.length - 1
  const best = progress.best ? progress.best.index - 1 : -1
  const option: EChartsOption = {
    ...baseOption(t),
    color: colors,
    toolbox: saveImage(t, "wykorzystanie-iteracje"),
    legend: { top: 0, left: 0, right: 28, textStyle: { color: t.muted }, icon: "roundRect", itemWidth: 14, itemHeight: 4 },
    grid: { left: 8, right: narrow ? 16 : 120, top: narrow ? 92 : 56, bottom: 8, containLabel: true },
    tooltip: {
      ...baseOption(t).tooltip, trigger: "axis",
      axisPointer: { type: "line", lineStyle: { color: t.axis } },
      formatter: (params: unknown) => {
        const list = params as Array<{ dataIndex: number; seriesName: string; value: number | null; color: string; seriesIndex: number }>
        const i = list[0]?.dataIndex ?? 0
        const rows = list.map(p => {
          const key = CONDITION_KEYS[p.seriesIndex]
          const prev = i > 0 ? progress.iterations[i - 1].u[key] : undefined
          const d = p.value != null && prev != null ? p.value - prev : null
          return `<div style="display:flex;gap:12px;justify-content:space-between"><span><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${p.color};margin-right:6px"></span>${p.seriesName}</span><b>${p.value == null ? "—" : fmt(p.value) + " %"}</b>${d == null ? "" : `<span style="color:${t.dim}">${d > 0 ? "+" : ""}${fmt(d)}</span>`}</div>`
        }).join("")
        const m = progress.iterations[i]
        return `<div style="min-width:220px"><b>${label(progress, i)}</b>${rows}<div style="margin-top:6px;color:${t.dim}">w zakresie ${m.inBand}/5 · odległość od celu ${fmt(m.deviation)} p.p.</div></div>`
      },
    },
    xAxis: {
      type: "category", boundaryGap: false, data: progress.iterations.map((_, i) => label(progress, i)),
      axisLine: { lineStyle: { color: t.axis } }, axisTick: { show: false },
      // Na telefonie same numery iteracji; pełne nazwy są w podpowiedzi i w tabeli poniżej.
      axisLabel: { color: t.muted, fontSize: 11, interval: 0, width: 120, overflow: "truncate", formatter: (v: string, i: number) => narrow ? `${i + 1}${i === best ? "★" : ""}` : i === best ? `${v}\n★ najlepsza` : v },
    },
    yAxis: { type: "value", min: yMin, max: yMax, name: "wykorzystanie [%]", nameTextStyle: { color: t.dim, align: "left" }, axisLabel: { color: t.dim, formatter: "{value} %" }, splitLine: { lineStyle: { color: t.grid } } },
    series: CONDITION_KEYS.map((k, si) => ({
      name: CONDITIONS[k].name,
      type: "line" as const,
      symbol: "circle",
      symbolSize: 8,
      lineStyle: { width: 2 },
      itemStyle: { borderColor: t.surface, borderWidth: 2 },
      emphasis: { focus: "series" as const },
      data: progress.iterations.map((m, i) => ({
        value: m.u[k] ?? null,
        label: i === last && !narrow ? { show: true, position: "right" as const, color: t.text, fontSize: 11, formatter: `${CONDITIONS[k].short} ${fmt(m.u[k])}%` } : undefined,
      })),
      ...(si === 0 ? {
        markArea: { silent: true, itemStyle: { color: BANDS.optimal.color, opacity: 0.12 }, label: { show: true, position: "insideTopLeft" as const, color: t.dim, fontSize: 10, formatter: "cel 75–95%" }, data: [[{ yAxis: TARGET_MIN }, { yAxis: TARGET_MAX }]] as never },
        markLine: { silent: true, symbol: "none", lineStyle: { color: BANDS.fail.color, type: "solid" as const, width: 1.5 }, label: { formatter: "100% granica", color: BANDS.fail.color, fontSize: 10, position: "insideEndTop" as const }, data: [{ yAxis: 100 }] as never },
      } : {}),
    })),
  }
  return <Chart option={option} height={height} />
}

/**
 * Suma odległości od zakresu 75–95% — jedna liczba na iterację; mniej znaczy lepiej.
 * Słupki poziome: pełne nazwy iteracji mieszczą się bez obracania podpisów.
 */
export function DeviationBars({ progress, height }: { progress: Progress; height?: number }) {
  const t = useChartTokens()
  const best = progress.best ? progress.best.index - 1 : -1
  const n = progress.iterations.length
  const many = n > 8
  const option: EChartsOption = {
    ...baseOption(t),
    toolbox: saveImage(t, "odleglosc-od-celu"),
    grid: { left: 8, right: 56, top: 32, bottom: 28, containLabel: true },
    tooltip: {
      ...baseOption(t).tooltip, trigger: "item",
      formatter: (p: unknown) => {
        const i = (p as { dataIndex: number }).dataIndex, m = progress.iterations[i]
        return `<b>${label(progress, i)}</b><br/>odległość od celu: <b>${fmt(m.deviation)} p.p.</b><br/>w zakresie 75–95%: ${m.inBand}/5<br/>niespełnione: ${m.failed}${m.comparable ? "" : "<br/><i>niepełne dane — poza rankingiem</i>"}`
      },
    },
    yAxis: {
      type: "category", inverse: true, data: progress.iterations.map((_, i) => label(progress, i)),
      axisLine: { lineStyle: { color: t.axis } }, axisTick: { show: false },
      axisLabel: { color: t.muted, fontSize: 11, width: 150, overflow: "truncate", formatter: (v: string, i: number) => i === best ? `★ ${v}` : v },
    },
    xAxis: { type: "value", min: 0, name: "suma odchyleń od zakresu 75–95% [p.p.]", nameLocation: "middle", nameGap: 26, nameTextStyle: { color: t.dim }, axisLabel: { color: t.dim }, splitLine: { lineStyle: { color: t.grid } } },
    series: [{
      type: "bar",
      barMaxWidth: 22,
      data: progress.iterations.map((m, i) => ({
        value: Number(m.deviation.toFixed(2)),
        itemStyle: {
          color: m.failed ? BANDS.fail.color : i === best ? (t.dark ? "#338ced" : "#1b64be") : (t.dark ? "#1757ac" : "#84b9f3"),
          borderRadius: [0, 4, 4, 0],
        },
        label: {
          show: !many || i === best || i === n - 1,
          position: "right" as const, color: t.text, fontSize: 11, fontWeight: i === best ? 700 : 500,
          formatter: `${fmt(m.deviation)}${m.failed ? " ⚠" : ""}`,
        },
      })),
    }],
  }
  return <Chart option={option} height={height ?? Math.max(220, 80 + n * 34)} />
}
