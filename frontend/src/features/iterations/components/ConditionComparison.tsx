import { CheckCircle2, CircleAlert, CircleDashed, CircleEqual } from "lucide-react"
import { pct, type Analysis } from "@/domain/assessment/analysis"
import type { Comparison } from "@/domain/comparison/compare"
import { BANDS, bandOf } from "@/domain/assessment/conditions"
import type { ConditionKey } from "@/domain/types"
import { MechanismPlot } from "@/features/assessment/components/ConditionsSchema"

const mechanisms: Record<ConditionKey, string> = {
  obrot: "Obrót ściany wokół krawędzi stopy",
  przesuw: "Przesunięcie ściany po podłożu",
  nosnosc: "Nacisk fundamentu na grunt",
  trzon: "Zginanie i ścinanie pionowej części ściany",
  statecznosc: "Poślizg ściany razem z gruntem",
}

type Row = Comparison["rows"][number]

function outcomeLabel(row: Row, after: Analysis) {
  const { a, b, scope } = row
  const failed = after.failedKeys.includes(row.key)
  const warning = { Icon: CircleAlert, color: "text-red-700 dark:text-red-400" }
  const neutral = { Icon: CircleDashed, color: "text-muted-foreground" }
  if (b == null) return failed ? { ...warning, text: "Warunek niespełniony" } : { ...neutral, text: "Brak wyniku po zmianie" }
  if (b > 100) return { ...warning, text: scope.aligned && a != null && a <= 100 ? "Nowe przekroczenie" : "Powyżej granicy 100%" }
  if (failed) return { ...warning, text: "Niespełnione sprawdzenie" }
  if (!scope.aligned) return { ...neutral, text: "Różny zakres sprawdzeń" }
  if (b === 100) return { Icon: CircleEqual, color: "text-foreground", text: "Na granicy 100%" }
  if (a != null && a > 100) return { Icon: CheckCircle2, color: "rounded-md bg-emerald-500/10 px-2 py-1 text-emerald-800 dark:text-emerald-300", text: "Powrót poniżej 100%" }
  return { Icon: CheckCircle2, color: "text-muted-foreground", text: BANDS[bandOf(b)].label }
}

function UtilizationBar({ label, value, max, current }: { label: string; value: number | null; max: number; current?: boolean }) {
  return <>
    <dt className={current ? "font-semibold" : "text-muted-foreground"}>{label}</dt>
    <dd className="contents">
      <span aria-hidden="true" className="relative block h-2 rounded-sm bg-muted">
        {value != null && <span className="absolute inset-y-0 left-0 flex overflow-hidden rounded-sm"
          style={{ width: `${Math.max(0, value) / max * 100}%` }}>
          <span className={current ? "grow bg-sky-600 dark:bg-sky-400" : "grow bg-neutral-400"}/>
          {value > 100 && <span className="bg-red-600 dark:bg-red-400" style={{ width: `${(value - 100) / value * 100}%` }}/>}
        </span>}
        <span className="absolute -inset-y-1 w-px bg-foreground/80" style={{ left: `${100 / max * 100}%` }}/>
      </span>
      <span className={`text-right tabular-nums ${value != null && value > 100 ? "font-semibold text-red-700 dark:text-red-400" : current ? "font-semibold" : "text-muted-foreground"}`}>
        {value == null ? "Brak danych" : pct(value)}
      </span>
    </dd>
  </>
}

export function ConditionComparison({ rows, after }: { rows: Row[]; after: Analysis }) {
  const max = Math.max(120, ...rows.flatMap(r => [r.a ?? 0, r.b ?? 0]))
  return <ul aria-label="Wykorzystanie warunków przed i po zmianie" className="divide-y">
    {rows.map(row => {
      const { Icon, color, text } = outcomeLabel(row, after)
      return <li key={row.key} className="space-y-2 py-4 first:pt-0 last:pb-0">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <div className="flex min-w-0 items-center gap-2">
            <div className="h-11 w-14 shrink-0 text-foreground/80" aria-hidden="true"><MechanismPlot selected={row.key} compact/></div>
            <div><h3 className="text-sm font-bold">{row.name}</h3>
              <p className="text-xs text-muted-foreground">{mechanisms[row.key]}</p></div>
          </div>
          <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${color}`}><Icon aria-hidden="true" className="size-4 shrink-0"/>{text}</span>
        </div>
        <dl className="grid grid-cols-[max-content_minmax(0,1fr)_minmax(4.5rem,max-content)] items-center gap-x-3 gap-y-1.5 text-sm">
          <UtilizationBar label="Przed" value={row.a} max={max}/>
          <UtilizationBar label="Po zmianie" value={row.b} max={max} current/>
        </dl>
        {!row.scope.aligned && text !== "Różny zakres sprawdzeń" &&
          <p className="text-xs text-muted-foreground">Różny zakres sprawdzeń w obu wariantach.</p>}
      </li>
    })}
  </ul>
}
