import { fmt } from "@/domain/assessment/analysis"
import { BANDS, bandOf, TARGET_MAX, TARGET_MIN, type Band } from "@/domain/assessment/conditions"
import type { ConditionGoal } from "@/domain/optimization/strategy"
import type { ConditionKey } from "@/domain/types"
import { BandPill } from "@/components/common/status"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import { useTheme } from "@/state/store"

export interface BandRow { key: ConditionKey; name: string; u: number | null }

const ZONES: Array<{ band: Band; from: number; to: number }> = [
  { band: "strong", from: 0, to: 60 }, { band: "moderate", from: 60, to: 75 }, { band: "optimal", from: 75, to: 95 },
  { band: "near", from: 95, to: 100 }, { band: "fail", from: 100, to: Infinity },
]
const TICKS = [60, TARGET_MIN, TARGET_MAX, 100]
/** Telefon: nazwa i wynik w pierwszym wierszu, pasek pod spodem. Od `sm`: jeden wiersz w czterech kolumnach. */
const ROW = "grid grid-cols-[minmax(0,1fr)_72px] gap-x-3 sm:grid-cols-[minmax(130px,190px)_minmax(0,1fr)_72px_160px]"
const LEGEND: Record<Band, string> = {
  strong: "Silne przewymiarowanie (< 60%)", moderate: "Umiarkowane przewymiarowanie (60–75%)", optimal: "Zakres docelowy (75–95%)",
  near: "Blisko granicy (95–100%)", fail: "Warunek niespełniony (> 100%)",
}

/**
 * Wykres pociskowy: każdy warunek na tle pięciu pasm oceny. Słupek kończy się na
 * wykorzystaniu; czerwona linia to granica spełnienia 100%. Opcjonalnie strzałka
 * pokazuje, o ile trzeba przesunąć wynik do zakresu 75–95%.
 */
export function UtilizationBands({ rows, goals, onSelect, highlight }: { rows: BandRow[]; goals?: ConditionGoal[]; onSelect?: (key: ConditionKey) => void; highlight?: ConditionKey }) {
  const dark = useTheme() === "dark"
  const max = Math.min(150, Math.max(110, ...rows.map(r => r.u == null ? 0 : Math.ceil((r.u + 5) / 10) * 10)))
  const pos = (u: number) => `${Math.min(Math.max(u, 0), max) / max * 100}%`
  return (
    <figure className="space-y-3">
      <div className={cn(ROW, "items-end")}>
        <span className="hidden sm:block" />
        <div className="relative col-span-2 h-5 text-[11px] font-medium text-muted-foreground tabular-nums sm:col-span-1" aria-hidden="true">
          {/* 95% i 100% leżą blisko siebie: pierwszy kończy się na swojej kresce, drugi od niej zaczyna. */}
          {TICKS.map(t => <span key={t} className={cn("absolute", t === TARGET_MAX ? "-translate-x-full pr-1" : t === 100 ? "pl-1 text-red-600 dark:text-red-400" : "-translate-x-1/2", t === TARGET_MAX && "hidden sm:inline")} style={{ left: pos(t) }}>{t}%</span>)}
        </div>
        <span className="hidden sm:block" /><span className="hidden sm:block" />
      </div>
      <ul className="space-y-2">
        {rows.map(row => {
          const goal = goals?.find(g => g.key === row.key)
          const band = row.u != null ? bandOf(row.u) : null
          const target = goal && goal.goal !== "keep" ? (goal.goal === "raise" ? TARGET_MIN : TARGET_MAX) : null
          const label = row.u == null ? `${row.name}: brak wyniku` : `${row.name}: ${fmt(row.u)}% — ${BANDS[band!].label}, zapas do 100%: ${fmt(100 - row.u)} p.p.`
          const content = (
            <div className="relative h-7 rounded-md bg-muted/40">
              {ZONES.map(z => z.from < max && <span key={z.band} aria-hidden="true" className="absolute inset-y-0"
                style={{ left: pos(z.from), width: `calc(${pos(Math.min(z.to, max))} - ${pos(z.from)})`, background: BANDS[z.band].color, opacity: z.band === "optimal" ? (dark ? 0.45 : 0.35) : 0.12, boxShadow: z.band === "optimal" ? `inset 1.5px 0 0 ${BANDS.optimal.color}, inset -1.5px 0 0 ${BANDS.optimal.color}` : undefined }} />)}
              {row.u != null && <span aria-hidden="true" className="absolute top-1/2 left-0 h-2.5 -translate-y-1/2 rounded-r-[4px] bg-foreground/85" style={{ width: pos(row.u) }} />}
              {target != null && row.u != null && <span aria-hidden="true" className="absolute top-1/2 h-0 -translate-y-1/2 border-t-2 border-dotted border-foreground/60"
                style={{ left: pos(Math.min(row.u, target)), width: `calc(${pos(Math.max(row.u, target))} - ${pos(Math.min(row.u, target))})` }}>
                <span className={cn("absolute -top-[5px] size-0 border-y-[4px] border-y-transparent", target > row.u ? "-right-1 border-l-[6px] border-l-foreground/70" : "-left-1 border-r-[6px] border-r-foreground/70")} />
              </span>}
              <span aria-hidden="true" className="absolute -inset-y-1 w-0.5 rounded bg-red-600 dark:bg-red-400" style={{ left: pos(100) }} />
              {row.u != null && row.u > max && <span className="absolute top-1/2 right-0 size-0 -translate-y-1/2 border-y-[6px] border-l-[8px] border-y-transparent border-l-red-600" aria-hidden="true" />}
            </div>
          )
          return (
            <li key={row.key} className={cn(ROW, "items-center gap-y-1 rounded-lg py-0.5", highlight === row.key && "bg-muted/60")} aria-label={label}>
              {onSelect ? <button type="button" onClick={() => onSelect(row.key)} className="col-start-1 row-start-1 truncate text-left text-sm font-medium hover:underline">{row.name}</button>
                : <span className="col-start-1 row-start-1 truncate text-sm font-medium">{row.name}</span>}
              <Tooltip>
                <TooltipTrigger asChild><div tabIndex={0} className="col-span-2 row-start-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring sm:col-span-1 sm:col-start-2 sm:row-start-1">{content}</div></TooltipTrigger>
                <TooltipContent className="max-w-xs">
                  <p className="font-semibold">{row.name}</p>
                  {row.u == null ? <p>Brak wyniku</p> : <>
                    <p>Wykorzystanie {fmt(row.u)}% · {BANDS[band!].label}</p>
                    <p>Zapas do 100%: {fmt(100 - row.u)} p.p.</p>
                    {goal && goal.goal !== "keep" && <p>Do zakresu 75–95%: {goal.goal === "raise" ? "+" : "−"}{fmt(goal.gap)} p.p.</p>}
                  </>}
                </TooltipContent>
              </Tooltip>
              <span className="col-start-2 row-start-1 text-right text-base font-semibold tabular-nums sm:col-start-3">{row.u == null ? "—" : `${fmt(row.u)}%`}</span>
              <span className="hidden sm:col-start-4 sm:row-start-1 sm:block">{band ? <BandPill band={band} short /> : <span className="text-xs text-muted-foreground">brak wyniku</span>}
                {goal && goal.goal !== "keep" && <span className="ml-1.5 text-xs text-muted-foreground tabular-nums">{goal.goal === "raise" ? "↑" : "↓"} {fmt(goal.gap)} p.p.</span>}
              </span>
            </li>
          )
        })}
      </ul>
      <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-xs text-muted-foreground">
        {(["strong", "moderate", "optimal", "near", "fail"] as const).map(b => <span key={b} className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-sm" style={{ background: BANDS[b].color, opacity: b === "optimal" ? 0.8 : 0.35 }} />{LEGEND[b]}
        </span>)}
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-0.5 bg-red-600 dark:bg-red-400" />granica spełnienia 100%</span>
        {goals && <span className="inline-flex items-center gap-1.5"><span className="w-4 border-t-2 border-dotted border-foreground/60" />potrzebna zmiana do zakresu 75–95%</span>}
      </figcaption>
    </figure>
  )
}
