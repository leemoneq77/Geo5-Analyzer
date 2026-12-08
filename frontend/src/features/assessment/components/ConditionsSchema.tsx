import { useId, useState } from "react"
import { FileSearch } from "lucide-react"
import { pct, type Analysis } from "@/domain/assessment/analysis"
import { BANDS, CONDITIONS } from "@/domain/assessment/conditions"
import { CONDITION_KEYS, type ConditionKey, type Run, type SectionPoint } from "@/domain/types"
import { Button } from "@/components/ui/button"
import { wallContour } from "@/components/common/visuals"

const exampleWall: SectionPoint[] = [[-.3,0], [0,0], [0,2.6], [1.5,2.6], [1.5,3], [-.9,3], [-.9,2.6], [-.3,2.6]]

const mechanism: Record<ConditionKey, { symbol: string; description: string }> = {
  obrot: {
    symbol: "Krawędź obrotu",
    description: "Okrąg wskazuje przednią krawędź stopy. Wokół niej parcie może obracać całą ścianę. GEO5 porównuje momenty wywracające i utrzymujące.",
  },
  przesuw: {
    symbol: "Kierunek przesuwu",
    description: "Strzałka pokazuje możliwy ruch całej ściany wzdłuż podłoża. Warunek porównuje siły przesuwające z oporem pod fundamentem i innymi oporami uwzględnionymi w modelu.",
  },
  nosnosc: {
    symbol: "Kontakt stopy z gruntem",
    description: "Strzałki wskazują grunt przenoszący nacisk fundamentu. GEO5 sprawdza nacisk na podłoże względem jego nośności. Rozkład naprężeń zależy m.in. od położenia wypadkowej.",
  },
  trzon: {
    symbol: "Przykładowy przekrój trzonu",
    description: "Kreska wskazuje przekrój pionowej części ściany. Parcie zgina trzon i wywołuje ścinanie. Szczegóły odczytu pokazują, które sprawdzenia zawiera raport.",
  },
  statecznosc: {
    symbol: "Przykładowa powierzchnia poślizgu",
    description: "Po przerywanej krzywej może przesunąć się masa gruntu wraz ze ścianą. Jej przebieg jest poglądowy. Powierzchnię krytyczną wyznacza analiza stateczności.",
  },
}

/** Intersections with a vertical (axis 0) or horizontal (axis 1) section. */
function crossings(points: SectionPoint[], axis: 0 | 1, at: number): number[] {
  const other = axis === 0 ? 1 : 0
  const hits: number[] = []
  points.forEach((start, i) => {
    const end = points[(i + 1) % points.length]
    if ((start[axis] <= at && end[axis] > at) || (end[axis] <= at && start[axis] > at)) {
      const fraction = (at - start[axis]) / (end[axis] - start[axis])
      hits.push(start[other] + fraction * (end[other] - start[other]))
    }
  })
  return hits
}

export function MechanismPlot({ contour = exampleWall, selected, compact = false }: { contour?: SectionPoint[]; selected: ConditionKey; compact?: boolean }) {
  const arrow = useId()
  const xs = contour.map(p => p[0]), zs = contour.map(p => p[1])
  const minX = Math.min(...xs), minZ = Math.min(...zs)
  const width = Math.max(...xs) - minX, depth = Math.max(...zs) - minZ
  const scale = Math.min(205 / width, 136 / depth)
  const left = (420 - width * scale) / 2, right = 420 - left, bottom = 158
  const top = bottom - depth * scale
  const points: SectionPoint[] = contour.map(([x,z]) => [left + (x - minX) * scale, top + (z - minZ) * scale])
  const toe = Math.max(...points.filter(([x]) => x === left).map(([,y]) => y))
  const cutY = top + (bottom - top) * .65
  const stem = crossings(points, 1, cutY)
  const arrowEnd = "url(#" + arrow + ")"

  const viewBox = compact ? [left - 64, top - 8, right - left + 124, 210 - top].join(" ") : "0 0 420 210"
  return <svg viewBox={viewBox} role="img" aria-label={"Schemat warunku: " + CONDITIONS[selected].name}
    className={compact ? "block size-full" : "mx-auto block max-h-56 w-full"}>
    <defs>
      <marker id={arrow} viewBox="0 0 8 8" refX="6.5" refY="4" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
        <path d="M0 0L8 4 0 8 2 4Z" fill="context-stroke"/>
      </marker>
    </defs>
    <polygon points={points.map(p => p.join(",")).join(" ")} fill="currentColor" fillOpacity={compact ? .28 : .12} stroke="currentColor" strokeWidth={compact ? 4 : 2} strokeLinejoin="round"/>
    <g data-mechanizm={selected} className="text-sky-700 dark:text-sky-400" fill="none" stroke="currentColor" strokeWidth={compact ? 5 : 2.8} strokeLinecap="round" strokeLinejoin="round">
      {selected === "obrot" && <>
        <path d={`M ${left + 43} ${toe - 5} Q ${left + 43} ${toe - 45} ${left + 1} ${toe - 46}`} markerEnd={arrowEnd}/>
        <circle cx={left} cy={toe} r="5" fill="var(--background)"/>
      </>}
      {selected === "przesuw" && <>
        <path d={`M ${left + 13} ${toe + 12} H ${left - 52}`} markerEnd={arrowEnd}/>
        <path d={`M ${left} ${toe + 3} v17`} strokeWidth="1.2" strokeDasharray="2 3"/>
      </>}
      {selected === "nosnosc" && [.10,.30,.50,.70,.90].map(fraction => {
        const x = left + fraction * (right - left)
        const surface = Math.max(...crossings(points, 0, x))
        return Number.isFinite(surface) && <path key={fraction} d={`M ${x} ${surface + 24} V ${surface + 3}`} markerEnd={arrowEnd}/>
      })}
      {selected === "trzon" && stem.length >= 2 && <>
        <path d={`M ${Math.min(...stem) - 17} ${cutY} H ${Math.max(...stem) + 17}`} strokeDasharray="5 3"/>
        <path d={`M ${Math.min(...stem)} ${cutY} H ${Math.max(...stem)}`} strokeWidth="5"/>
      </>}
      {selected === "statecznosc" && <path
        d={`M ${right + 46} ${top + 4} C ${right + 40} 208, ${left - 10} 228, ${left - 54} ${toe - 19}`}
        strokeDasharray="6 5" markerEnd={arrowEnd}/>}
    </g>
  </svg>
}

export function ConditionsSchema({ run, analysis, onDetails }: {
  run: Run; analysis: Analysis; onDetails: (key: ConditionKey) => void
}) {
  const preferred = analysis.ranking.find(row => analysis.failedKeys.includes(row.key))?.key
    ?? analysis.failedKeys[0] ?? analysis.ranking[0]?.key ?? "obrot"
  const [choice, setChoice] = useState<ConditionKey | null>(null)
  const selected = choice ?? preferred
  const contour = wallContour(run)
  const source = !contour.length ? "Przykładowa ściana · brak geometrii wariantu"
    : run.source === "manual" ? "Szkic z danych wariantu" : "Obrys z punktów geometrii GEO5"
  const row = analysis.rows.find(r => r.key === selected)
  const failed = analysis.failedKeys.includes(selected)
  return <div className="space-y-4">
    <div role="group" aria-label="Wybierz warunek na przekroju" className="flex flex-wrap gap-1.5">
      {CONDITION_KEYS.map(key => <Button key={key} type="button" size="sm" variant={selected === key ? "default" : "outline"}
        aria-label={CONDITIONS[key].name} aria-pressed={selected === key} onClick={() => setChoice(key)}>
        {CONDITIONS[key].name}
      </Button>)}
    </div>
    <figure className="overflow-hidden rounded-lg border">
      <div className="bg-muted/30 px-3 pt-3">
        <p className="text-xs text-muted-foreground">{source}</p>
        <MechanismPlot contour={contour.length ? contour : exampleWall} selected={selected}/>
      </div>
      <figcaption aria-live="polite" className="space-y-1.5 border-t px-4 py-3">
        <p className="text-sm font-semibold">{mechanism[selected].symbol}</p>
        <p className="text-sm text-muted-foreground">{mechanism[selected].description}</p>
      </figcaption>
    </figure>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="inline-flex items-center gap-2 text-sm">
        <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: failed ? BANDS.fail.color : row ? BANDS[row.band].color : "var(--muted-foreground)" }}/>
        {failed && "Warunek niespełniony · "}{row ? "U = " + pct(row.u) : "Brak wyniku U"}
      </span>
      <Button type="button" size="sm" variant="outline" aria-label="Szczegóły odczytu warunku" onClick={() => onDetails(selected)}><FileSearch/>Szczegóły odczytu</Button>
    </div>
  </div>
}
