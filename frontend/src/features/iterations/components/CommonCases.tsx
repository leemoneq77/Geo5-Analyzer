import { CONDITIONS } from "@/domain/assessment/conditions"
import { fmt, pct } from "@/domain/assessment/analysis"
import type { ConditionScope } from "@/domain/comparison/caseComparison"
import { openSource } from "@/state/store"
import type { SourceRef } from "@/domain/types"

export function PdfPage({ id, source }: { id: string; source?: SourceRef }) {
  return source ? <button className="ml-1 text-xs underline" onClick={() => openSource(id, source.page, source.text)}>str. {source.page}</button> : null
}

export function CommonCases({ scope, a, b }: { scope: ConditionScope[]; a: string; b: string }) {
  return <div className="space-y-2 text-sm">{scope.map(s => <details key={s.key} className="rounded-md border px-3 py-2">
    <summary className="cursor-pointer">{CONDITIONS[s.key].name} · wspólne przypadki: {s.common.length}{!s.aligned && " · różny lub niepełny zakres"}</summary>
    <ul className="mt-2 space-y-2">
      {s.notes.map(note => <li key={note}>{note}</li>)}
      {s.common.map(pair => <li key={pair.a.id ?? pair.a.label}>{pair.a.label}<br/>
        Przed zmianą {pct(pair.a.utilization, 3)} <PdfPage id={a} source={pair.a.source}/> → Po zmianie {pct(pair.b.utilization, 3)} <PdfPage id={b} source={pair.b.source}/>
        {" · zmiana o "}{fmt(pair.b.utilization - pair.a.utilization, 3)} p.p.
        {s.key === "przesuw" && pair.a.unit === "kN/m" && pair.b.unit === "kN/m" &&
          (["acting", "resisting"] as const).map(field => {
            const left = pair.a[field], right = pair.b[field]
            if (left == null || right == null) return null
            return <div key={field} className="text-muted-foreground">
              {field === "acting" ? "Siła przesuwająca" : "Siła utrzymująca"} · {fmt(left, 2)} → {fmt(right, 2)} kN/m
            </div>
          })}
      </li>)}
    </ul>
  </details>)}</div>
}
