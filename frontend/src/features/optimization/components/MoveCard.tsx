import { ArrowDown, ArrowUp, ChevronRight, Lightbulb, TriangleAlert, Unlock } from "lucide-react"
import { ElementDiagram, InfoTip } from "@/components/common/visuals"
import { Badge } from "@/components/ui/badge"
import { fmt } from "@/domain/assessment/analysis"
import { CONDITIONS } from "@/domain/assessment/conditions"
import type { ConditionGoal, Move } from "@/domain/optimization/strategy"
import { CONDITION_KEYS } from "@/domain/types"
import { cn } from "@/lib/utils"
import { ElementInfo, ElementReasons, hasElementInfo } from "../elementInfo"

export const SERVES = { fix: "Naprawa przekroczenia", lower: "Odciążenie warunku", raise: "Wykorzystanie rezerwy", keep: "Utrzymanie" }

function Arrows({ e }: { e: number }) {
  const Icon = e > 0 ? ArrowUp : ArrowDown
  return <span className="inline-flex" aria-label={`${e > 0 ? "wzrost" : "spadek"} wykorzystania${Math.abs(e) > 1 ? ", silny" : ""}`}>
    {Array.from({ length: Math.abs(e) }, (_, i) => <Icon key={i} className="-mx-0.5 size-3.5" aria-hidden="true" />)}
  </span>
}

/** Siatka efektów: dla każdego warunku obecne wykorzystanie i spodziewany kierunek zmiany. */
function Effects({ move, goals }: { move: Move; goals: ConditionGoal[] }) {
  return (
    <ul className="grid grid-cols-2 gap-2.5 @lg:grid-cols-5">
      {CONDITION_KEYS.map(k => {
        const e = move.effect[k], g = goals.find(x => x.key === k)
        const risk = move.risks.find(r => r.key === k)
        const tone = move.helps.includes(k) ? "help" : move.hurts.includes(k) ? "hurt" : risk ? risk.level : e ? "neutral" : "none"
        const text = { help: "zbliża do celu", hurt: "oddala od celu", risk: "ryzyko > 95%", caution: "kontroluj", neutral: "pozostaje w zakresie", none: "bez wpływu" }[tone]
        return (
          <li key={k} className={cn("space-y-0.5 rounded-lg border px-3 py-3 text-xs",
            tone === "help" && "border-emerald-600/30 bg-emerald-500/10",
            tone === "hurt" && "border-red-600/30 bg-red-500/10",
            tone === "risk" && "border-amber-500/50 bg-amber-500/10",
            tone === "caution" && "border-amber-500/30 bg-amber-500/5",
            tone === "none" && "opacity-60")}>
            <p className="font-medium text-foreground">{CONDITIONS[k].short}</p>
            <p className="flex items-center gap-1 tabular-nums">{g ? `${fmt(g.u)}%` : "—"} {e !== 0 && <Arrows e={e} />}</p>
            <p className="text-muted-foreground">{text}</p>
          </li>
        )
      })}
    </ul>
  )
}

export function MoveCard({ move, index, goals }: { move: Move; index: number; goals: ConditionGoal[] }) {
  const est = move.estimate
  return (
    <article className="@container space-y-8 rounded-xl border bg-card px-6 py-7 md:px-8">
      {/* Układ zależy od szerokości karty, nie okna — karta bywa obok listy kroków. */}
      <div className="grid gap-8 @xl:grid-cols-[minmax(0,1fr)_190px]">
        <div className="min-w-0 space-y-5">
          <header className="flex flex-wrap items-center gap-3">
            <span className="flex size-8 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">{index}</span>
            <h3 className="text-xl font-semibold tracking-tight">{move.title}</h3>
            {hasElementInfo(move.element) && <InfoTip className="max-w-sm"><ElementInfo move={move} /></InfoTip>}
            <Badge variant="outline">{SERVES[move.serves]}</Badge>
          </header>
          <div className="space-y-2 text-[15px] leading-relaxed">
            <p><span className="text-muted-foreground">Gdzie w GEO5: </span><span className="font-medium">{move.path}</span></p>
            {move.current && <p><span className="text-muted-foreground">Obecnie: </span><span className="font-medium tabular-nums">{move.current.label} {fmt(move.current.value, 2)} {move.current.unit}</span></p>}
            <p>{move.action}</p>
          </div>
          {move.enabler && <p className="flex items-start gap-2 rounded-lg border border-sky-600/30 bg-sky-500/5 p-3 text-sm">
            <Unlock className="mt-0.5 size-4 shrink-0 text-sky-700 dark:text-sky-400" />
            <span>Najpierw rozważ: <span className="font-medium">{move.enabler.title.toLowerCase()}</span>. Obniży wykorzystanie warunku {move.enabler.blockers.map(b => CONDITIONS[b].name.toLowerCase()).join(", ")}, który blokuje tę zmianę.</span>
          </p>}
        </div>
        <ElementDiagram element={move.element} direction={move.direction} className="max-w-[200px] justify-self-center text-foreground" />
      </div>

      <div className="space-y-3">
        <p className="font-semibold">Co ta zmiana poprawi, a co może pogorszyć</p>
        <Effects move={move} goals={goals} />
      </div>

      {move.risks.length > 0 && <ul className="space-y-2 text-sm">
        {move.risks.map(r => <li key={r.key} className="flex items-start gap-2"><TriangleAlert className={cn("mt-0.5 size-4 shrink-0", r.level === "risk" ? "text-amber-600" : "text-muted-foreground")} />{r.text}</li>)}
      </ul>}

      <details open={index === 1} className="group rounded-lg border">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-3 text-sm font-medium text-muted-foreground hover:text-foreground">
          <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden="true" />Szczegóły: {est ? "szacunek z iteracji, " : ""}kierunek wpływu i kontrola po przeliczeniu
        </summary>
        <div className="space-y-5 border-t px-5 py-5">
      <p className="text-xs text-muted-foreground">Kierunek wg reguł inżynierskich: {move.note}. Strzałka ↑ oznacza wzrost wykorzystania, ↑↑ — silny wzrost.</p>
      <ElementReasons move={move} />
      {est && <div className="space-y-1.5 rounded-lg border bg-muted/30 p-5 text-sm">
        <p className="flex items-center gap-2 font-medium"><Lightbulb className="size-4" />Z Twoich iteracji</p>
        <p className="text-muted-foreground">{est.basedOn}</p>
        <p className="tabular-nums">Zmiana na 0,1 {est.unit} w tym kierunku: {CONDITION_KEYS.filter(k => est.perUnit[k] != null && Math.abs(est.perUnit[k]!) >= 0.05).map(k => `${CONDITIONS[k].short} ${est.perUnit[k]! > 0 ? "+" : ""}${fmt(est.perUnit[k]! * 0.1)} p.p.`).join(" · ") || "bez zmian"}</p>
        {est.needed.map(n => <p key={n.key}>Potrzeba: {n.text}.</p>)}
        {est.limits.map(l => <p key={l.key}>Ograniczenie: {l.text}.</p>)}
        {est.suggestion && <p className="font-medium">{est.suggestion}</p>}
        {est.contradictions.map(c => <p key={c} className="text-amber-700 dark:text-amber-400">{c}</p>)}
        <p className="text-xs text-muted-foreground">Szacunek liniowy z dwóch raportów — po przeliczeniu w GEO5 wczytaj nowy raport, aby go zweryfikować.</p>
      </div>}

      <p className="text-sm text-muted-foreground">Po przeliczeniu sprawdź: {move.checks.join(", ").toLowerCase()}.</p>
        </div>
      </details>
    </article>
  )
}
