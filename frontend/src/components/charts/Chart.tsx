import * as echarts from "echarts"
import type { EChartsOption, EChartsType as EChartsInstance } from "echarts"
import { useEffect, useMemo, useRef } from "react"
import { useTheme } from "@/state/store"

/** Tokeny wykresów dla obu motywów (tekst w kolorach tekstu, siatka jako cienka linia). */
export function useChartTokens() {
  const theme = useTheme()
  return useMemo(() => {
    const dark = theme === "dark"
    return {
      dark,
      text: dark ? "#fafafa" : "#0a0a0a",
      muted: dark ? "#a1a1a1" : "#525252",
      dim: dark ? "#8a8a8a" : "#737373",
      grid: dark ? "rgba(255,255,255,0.08)" : "#ececec",
      axis: dark ? "rgba(255,255,255,0.18)" : "#d4d4d4",
      // Pole celu 75–95%: wyraźniejsze wypełnienie i obrys, osobno dla każdego motywu.
      targetFill: dark ? "#0ca30c52" : "#0ca30c3d",
      targetEdge: dark ? "#3ddc3d" : "#0a8a0a",
      surface: dark ? "#171717" : "#ffffff",
      tooltipBg: dark ? "#171717" : "#ffffff",
      primary: dark ? "#e5e5e5" : "#171717",
      seriesA: dark ? "#3987e5" : "#2a78d6",
      seriesB: dark ? "#d95926" : "#eb6834",
      seriesC: dark ? "#199e70" : "#1baf7a",
      divNeg: dark ? "#3987e5" : "#2a78d6",
      divPos: dark ? "#e66767" : "#d03b3b",
      divMid: dark ? "#2a2a2a" : "#f0efec",
      font: "Manrope Variable, system-ui, sans-serif",
    }
  }, [theme])
}

export type ChartTokens = ReturnType<typeof useChartTokens>

export function baseOption(t: ChartTokens): EChartsOption {
  return {
    backgroundColor: "transparent",
    textStyle: { fontFamily: t.font, color: t.muted },
    animationDuration: 500,
    animationEasing: "cubicOut",
    tooltip: {
      backgroundColor: t.tooltipBg,
      borderColor: t.grid,
      borderWidth: 1,
      padding: [10, 14],
      textStyle: { color: t.text, fontFamily: t.font, fontSize: 12 },
      extraCssText: "border-radius:8px;box-shadow:0 4px 12px rgba(0,0,0,0.08);",
    },
  }
}

type ChartClick = { data?: unknown; name?: string; seriesName?: string; value?: unknown }

/**
 * Wykres ECharts (SVG). Instancja powstaje raz na montaż, więc animacja wejścia
 * odtwarza się jeden raz. Biblioteka echarts-for-react tworzyła instancję dwa razy
 * (pusta, potem ponownie po zdarzeniu "finished"), przez co wykres rysował się podwójnie.
 */
export function Chart({ option, height = 320, className = "", onClick, onReady }: { option: EChartsOption; height?: number; className?: string; onReady?: (chart: EChartsInstance) => void; onClick?: (p: ChartClick) => void }) {
  const theme = useTheme()
  const host = useRef<HTMLDivElement>(null)
  const chart = useRef<EChartsInstance | null>(null)
  const handlers = useRef({ onClick, onReady })
  const drawn = useRef("")
  useEffect(() => { handlers.current = { onClick, onReady } })

  // Nowa instancja przy montażu i przy zmianie motywu.
  useEffect(() => {
    const el = host.current
    if (!el) return
    const instance = echarts.init(el, undefined, { renderer: "svg" })
    chart.current = instance
    drawn.current = ""
    instance.on("click", p => handlers.current.onClick?.(p as ChartClick))
    const observer = new ResizeObserver(() => instance.resize())
    observer.observe(el)
    return () => { observer.disconnect(); instance.dispose(); chart.current = null }
  }, [theme])

  // Opcje ustawiamy tylko wtedy, gdy faktycznie się zmieniły (funkcje nie są porównywane),
  // żeby ponowny render rodzica nie uruchamiał animacji od nowa.
  useEffect(() => {
    const instance = chart.current
    if (!instance) return
    const key = theme + JSON.stringify(option)
    if (key === drawn.current) return
    const first = drawn.current === ""
    drawn.current = key
    instance.setOption(option, { notMerge: true, lazyUpdate: true })
    if (first) handlers.current.onReady?.(instance)
  }, [option, theme])

  return <div ref={host} className={className} style={{ height, width: "100%" }} />
}
