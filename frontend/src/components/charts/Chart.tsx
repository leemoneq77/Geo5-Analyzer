import ReactECharts from "echarts-for-react"
import type { EChartsOption, EChartsType as EChartsInstance } from "echarts"
import { useMemo } from "react"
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

export function Chart({ option, height = 320, className = "", onClick, onReady }: { option: EChartsOption; height?: number; className?: string; onReady?: (chart: EChartsInstance) => void; onClick?: (p: { data?: unknown; name?: string; seriesName?: string; value?: unknown }) => void }) {
  const theme = useTheme()
  return (
    <ReactECharts
      key={theme}
      option={option}
      notMerge
      lazyUpdate
      style={{ height, width: "100%" }}
      className={className}
      opts={{ renderer: "svg" }}
      onEvents={onClick ? { click: onClick } : undefined}
      onChartReady={onReady}
    />
  )
}
