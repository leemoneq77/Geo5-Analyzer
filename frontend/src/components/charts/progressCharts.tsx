import type { EChartsOption } from "echarts"
import { Download } from "lucide-react"
import { useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { InfoTip } from "@/components/common/visuals"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { fmt } from "@/domain/assessment/analysis"
import { BANDS, CONDITIONS, TARGET_MAX, TARGET_MIN } from "@/domain/assessment/conditions"
import { runName, type Progress } from "@/domain/iterations/progress"
import { CONDITION_KEYS, type ConditionKey } from "@/domain/types"
import { useIsMobile } from "@/hooks/use-mobile"
import { baseOption, Chart, useChartTokens, type ChartTokens } from "./Chart"
import type { EChartsType } from "echarts"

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

/** Kształt punktu i styl linii: warunków nie odróżnia już tylko kolor. */
const SYMBOLS = ["circle", "rect", "triangle", "diamond", "roundRect"] as const
const DASHES = ["solid", "dashed", "dotted", "solid", "dashed"] as const
/** Minimalny odstęp pionowy podpisów na końcu linii [px]. */
const LABEL_GAP = 16

/** Zapisuje wykres jako PNG: wykresy są rysowane jako SVG, więc obraz rasteryzujemy na płótnie. */
async function downloadPng(chart: EChartsType, fileName: string, background: string) {
  const svg = chart.getDataURL({ type: "svg" as never })
  const img = new Image()
  await new Promise<void>((resolve, reject) => { img.onload = () => resolve(); img.onerror = () => reject(new Error("Nie udało się odczytać wykresu")); img.src = svg })
  const scale = 2
  const canvas = document.createElement("canvas")
  canvas.width = chart.getWidth() * scale
  canvas.height = chart.getHeight() * scale
  const ctx = canvas.getContext("2d")
  if (!ctx) return
  ctx.fillStyle = background
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  const link = document.createElement("a")
  link.href = canvas.toDataURL("image/png")
  link.download = fileName + ".png"
  link.click()
}

type LinesMode = "one" | "split"

/** Wykorzystanie pięciu warunków w kolejnych iteracjach: jeden wspólny wykres albo osobny dla każdego warunku. */
export function IterationLines({ progress, height = 380 }: { progress: Progress; height?: number }) {
  const t = useChartTokens()
  const narrow = useIsMobile()
  const [mode, setMode] = useState<LinesMode>("one")
  const panels = useRef<Partial<Record<ConditionKey, EChartsType>>>({})
  const colors = seriesColors(t)
  const values = progress.iterations.flatMap(m => Object.values(m.u) as number[])
  const minU = values.length ? Math.min(...values) : 0, maxU = values.length ? Math.max(...values) : 100
  const yMin = Math.max(0, Math.floor((Math.min(minU, TARGET_MIN) - 10) / 10) * 10)
  const yMax = Math.max(110, Math.ceil((maxU + 5) / 10) * 10)
  const last = progress.iterations.length - 1
  const best = progress.best ? progress.best.index - 1 : -1
  // Podpisy po prawej: wartości bliskie sobie rozsuwamy w pionie o stałą odległość w pikselach.
  const pxPerPoint = Math.max(1, height - 56 - 40) / (yMax - yMin)
  const labelShift: Partial<Record<ConditionKey, number>> = {}
  let prevY = -Infinity
  for (const { k, v } of CONDITION_KEYS.flatMap(k => { const v = progress.iterations[last]?.u[k]; return v == null ? [] : [{ k, v }] }).sort((a, b) => b.v - a.v)) {
    const y = Math.max((yMax - v) * pxPerPoint, prevY + LABEL_GAP)
    labelShift[k] = y - (yMax - v) * pxPerPoint
    prevY = y
  }
  const keyOf = (name: string) => CONDITION_KEYS.find(k => CONDITIONS[k].name === name)

  const tooltip = {
    ...baseOption(t).tooltip, trigger: "axis" as const,
    axisPointer: { type: "line" as const, lineStyle: { color: t.axis } },
    formatter: (params: unknown) => {
      const list = params as Array<{ dataIndex: number; seriesName: string; value: number | null; color: string }>
      const i = list[0]?.dataIndex ?? 0
      const rows = list.map(p => {
        const key = keyOf(p.seriesName)
        const prev = key && i > 0 ? progress.iterations[i - 1].u[key] : undefined
        const d = p.value != null && prev != null ? p.value - prev : null
        return `<div style="display:flex;gap:12px;justify-content:space-between"><span><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${p.color};margin-right:6px"></span>${p.seriesName}</span><b>${p.value == null ? "—" : fmt(p.value) + " %"}</b>${d == null ? "" : `<span style="color:${t.dim}">${d > 0 ? "+" : ""}${fmt(d)}</span>`}</div>`
      }).join("")
      const m = progress.iterations[i]
      return `<div style="min-width:220px"><b>${label(progress, i)}</b>${rows}<div style="margin-top:6px;color:${t.dim}">w zakresie ${m.inBand}/5 · odległość od celu ${fmt(m.deviation)} p.p.</div></div>`
    },
  }

  /** Jedna seria warunku; pas celu i linia 100% rysuje tylko pierwsza seria wykresu. */
  const lineSeries = (k: ConditionKey, withMarks: boolean, endLabel: boolean) => {
    const si = CONDITION_KEYS.indexOf(k)
    return {
      name: CONDITIONS[k].name,
      type: "line" as const,
      symbol: SYMBOLS[si],
      symbolSize: 9,
      lineStyle: { width: 2, type: DASHES[si] },
      itemStyle: { borderColor: t.surface, borderWidth: 2 },
      emphasis: { focus: "series" as const },
      data: progress.iterations.map((m, i) => ({
        value: m.u[k] ?? null,
        label: endLabel && i === last ? { show: true, position: "right" as const, distance: 10, offset: [0, labelShift[k] ?? 0], color: colors[si], fontWeight: 600, fontSize: 11, formatter: `${CONDITIONS[k].short} ${fmt(m.u[k])}%` } : undefined,
      })),
      ...(withMarks ? {
        markArea: { silent: true, itemStyle: { color: BANDS.optimal.color, opacity: 0.12 }, label: { show: true, position: "insideTopLeft" as const, color: t.dim, fontSize: 10, formatter: "cel 75–95%" }, data: [[{ yAxis: TARGET_MIN }, { yAxis: TARGET_MAX }]] as never },
        markLine: { silent: true, symbol: "none", lineStyle: { color: BANDS.fail.color, type: "solid" as const, width: 1.5 }, label: { formatter: "100% granica", color: BANDS.fail.color, fontSize: 10, position: "insideEndTop" as const }, data: [{ yAxis: 100 }] as never },
      } : {}),
    }
  }

  const yAxis = (named: boolean) => ({ type: "value" as const, min: yMin, max: yMax, name: named ? "wykorzystanie [%]" : undefined, nameTextStyle: { color: t.dim, align: "left" as const }, axisLabel: { color: t.dim, formatter: "{value} %" }, splitLine: { lineStyle: { color: t.grid } } })

  const onePanel: EChartsOption = {
    ...baseOption(t),
    color: colors,
    toolbox: saveImage(t, "wykorzystanie-iteracje"),
    legend: { top: 0, left: 0, right: 28, textStyle: { color: t.muted }, icon: "roundRect", itemWidth: 14, itemHeight: 4 },
    grid: { left: 8, right: narrow ? 16 : 130, top: narrow ? 92 : 56, bottom: 8, containLabel: true },
    tooltip,
    xAxis: {
      type: "category", boundaryGap: false, data: progress.iterations.map((_, i) => label(progress, i)),
      axisLine: { lineStyle: { color: t.axis } }, axisTick: { show: false },
      // Na telefonie same numery iteracji; pełne nazwy są w podpowiedzi i w tabeli poniżej.
      axisLabel: { color: t.muted, fontSize: 11, interval: 0, width: 120, overflow: "truncate", formatter: (v: string, i: number) => narrow ? `${i + 1}${i === best ? "★" : ""}` : i === best ? `${v}\n★ najlepsza` : v },
    },
    yAxis: yAxis(true),
    series: CONDITION_KEYS.map((k, si) => lineSeries(k, si === 0, !narrow)),
  }

  /** Osobny, mały wykres jednego warunku — ta sama skala, pas celu i granica 100%. */
  const panel = (k: ConditionKey): EChartsOption => ({
    ...baseOption(t),
    color: [colors[CONDITION_KEYS.indexOf(k)]],
    title: { text: `${CONDITIONS[k].name} ${fmt(progress.iterations[last]?.u[k])}%`, left: 0, top: 0, textStyle: { color: t.text, fontSize: 13, fontWeight: 600, fontFamily: t.font } },
    grid: { left: 8, right: 16, top: 36, bottom: 8, containLabel: true },
    tooltip,
    xAxis: {
      type: "category", boundaryGap: false, data: progress.iterations.map((_, i) => label(progress, i)),
      axisLine: { lineStyle: { color: t.axis } }, axisTick: { show: false },
      axisLabel: { color: t.muted, fontSize: 11, interval: 0, formatter: (_: string, i: number) => `${i + 1}${i === best ? "★" : ""}` },
    },
    yAxis: yAxis(false),
    series: [lineSeries(k, true, false)],
  })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Widok wykresu">
        <Button size="sm" variant={mode === "one" ? "default" : "outline"} aria-pressed={mode === "one"} onClick={() => setMode("one")}>Jeden wykres</Button>
        <Button size="sm" variant={mode === "split" ? "default" : "outline"} aria-pressed={mode === "split"} onClick={() => setMode("split")}>Osobne wykresy</Button>
        {mode === "split" && <DropdownMenu>
          <DropdownMenuTrigger asChild><Button size="sm" variant="outline" className="ml-auto"><Download />Pobierz PNG</Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {CONDITION_KEYS.map(k => <DropdownMenuItem key={k} onSelect={() => { const c = panels.current[k]; if (c) void downloadPng(c, "wykorzystanie-" + CONDITIONS[k].short.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ł/g, "l"), t.surface) }}>{CONDITIONS[k].name}</DropdownMenuItem>)}
          </DropdownMenuContent>
        </DropdownMenu>}
      </div>
      {mode === "one" ? <Chart option={onePanel} height={height} /> : <>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {CONDITION_KEYS.map(k => <div key={k} className="rounded-lg border p-3"><Chart option={panel(k)} height={Math.round(height * 0.55)} onReady={c => { panels.current[k] = c }} /></div>)}
        </div>
        <ol className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
          {progress.iterations.map((_, i) => <li key={i}>{label(progress, i)}{i === best ? " ★ najlepsza" : ""}</li>)}
        </ol>
      </>}
      <ul className="flex flex-wrap items-start gap-x-8 gap-y-3 rounded-lg border bg-muted/20 px-4 py-3 text-sm" aria-label="Objaśnienie pasów na wykresie">
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="inline-block h-4 w-8 rounded-sm border" style={{ background: BANDS.optimal.color + "33", borderColor: BANDS.optimal.color }} />
          <span><b>Zielone pole — cel 75–95%.</b> Zakres, w którym warunek jest bezpieczny i nie ma zbędnego zapasu materiału.</span>
          <InfoTip>Wykorzystanie poniżej 75% oznacza przewymiarowanie (nośność jest niewykorzystana). Powyżej 95% zapas do granicy jest mały. Optymalizacja dąży do tego, aby wszystkie pięć linii leżało w zielonym polu.</InfoTip>
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="inline-block h-0 w-8 border-t-2" style={{ borderColor: BANDS.fail.color }} />
          <span><b>Czerwona linia — granica 100%.</b> Powyżej niej warunek jest niespełniony.</span>
        </li>
      </ul>
    </div>
  )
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
