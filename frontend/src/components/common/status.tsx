import { ArrowDownRight, ArrowUpRight, CircleHelp, Minus } from "lucide-react"
import type { ReactNode } from "react"
import { InfoTip } from "@/components/common/visuals"
import { fmt } from "@/domain/assessment/analysis"
import { BANDS, type Band } from "@/domain/assessment/conditions"
import { TREND_LABEL, type Trend } from "@/domain/iterations/progress"
import { cn } from "@/lib/utils"

/** Pasmo wykorzystania jako pigułka: kolorowa kropka + nazwa (kolor nigdy nie jest jedyną informacją). */
export function BandPill({ band, short = false, className }: { band: Band; short?: boolean; className?: string }) {
  const label = short ? { strong: "< 60%", moderate: "60–75%", optimal: "75–95%", near: "95–100%", fail: "> 100%" }[band] : BANDS[band].label
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap", className)}>
      <span className="size-2 shrink-0 rounded-full" style={{ background: BANDS[band].color }} aria-hidden="true" />
      {label}
    </span>
  )
}

export const TREND_STYLE: Record<Trend, string> = {
  better: "text-emerald-700 bg-emerald-500/10 dark:text-emerald-400",
  worse: "text-red-700 bg-red-500/10 dark:text-red-400",
  same: "text-muted-foreground bg-muted",
  unknown: "text-muted-foreground bg-muted",
}

const TREND_ICON = { better: ArrowUpRight, worse: ArrowDownRight, same: Minus, unknown: CircleHelp }

/** Ocena zmiany: ikona + słowo + opcjonalnie różnica w p.p. */
export function TrendBadge({ trend, delta, label, className }: { trend: Trend; delta?: number | null; label?: string; className?: string }) {
  const Icon = TREND_ICON[trend]
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium whitespace-nowrap", TREND_STYLE[trend], className)}>
      <Icon className="size-3.5" aria-hidden="true" />
      {label ?? TREND_LABEL[trend]}
      {delta != null && <span className="tabular-nums">({delta > 0 ? "+" : ""}{fmt(delta)} p.p.)</span>}
    </span>
  )
}

const TONE = {
  good: "border-emerald-600/30 bg-emerald-500/5",
  bad: "border-red-600/40 bg-red-500/5",
  warn: "border-amber-500/40 bg-amber-500/5",
  info: "border-border bg-card",
}

/** Główny werdykt strony: ikona, tytuł i jedno zdanie wyjaśnienia. */
export function Verdict({ tone, icon, title, children, aside }: { tone: keyof typeof TONE; icon: ReactNode; title: ReactNode; children?: ReactNode; aside?: ReactNode }) {
  return (
    <div className={cn("flex flex-wrap items-start gap-5 rounded-xl border px-6 py-6 md:px-8", TONE[tone])}>
      <div className="mt-0.5 shrink-0">{icon}</div>
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="text-lg font-semibold leading-snug text-balance">{title}</p>
        {children && <div className="max-w-3xl text-[15px] leading-relaxed text-muted-foreground">{children}</div>}
      </div>
      {aside}
    </div>
  )
}

/** Kafelek z jedną liczbą (proporcjonalne cyfry, etykieta nad wartością). */
export function Metric({ label, value, hint, icon, info }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode; info?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-xl border bg-card px-5 py-5 md:px-6">
      <p className="flex items-center gap-1.5 text-sm text-muted-foreground">{icon}{label}{info && <InfoTip>{info}</InfoTip>}</p>
      <p className="text-2xl font-semibold leading-tight">{value}</p>
      {hint && <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>}
    </div>
  )
}
