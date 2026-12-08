import { AlertTriangle, CheckCircle2, CircleHelp, FileSearch, XCircle } from "lucide-react"
import type { ReactNode } from "react"
import { SourceLink, Sym } from "@/components/common/source"
import { BandPill } from "@/components/common/status"
import { wallContour } from "@/components/common/visuals"
import { Button } from "@/components/ui/button"
import { fmt, pct } from "@/domain/assessment/analysis"
import { symbol, type Walkthrough } from "@/domain/assessment/walkthrough"
import type { Run } from "@/domain/types"
import { cn } from "@/lib/utils"
import { MechanismPlot } from "./ConditionsSchema"

export const STATUS_ICON = {
  ok: <CheckCircle2 className="size-5 text-emerald-600" aria-label="spełniony" />,
  failed: <XCircle className="size-5 text-red-600" aria-label="niespełniony" />,
  missing: <CircleHelp className="size-5 text-muted-foreground" aria-label="brak wyniku" />,
  conflict: <AlertTriangle className="size-5 text-amber-600" aria-label="sprzeczne dane" />,
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="grid grid-cols-[32px_minmax(0,1fr)] gap-x-4">
      <span className="flex size-7 items-center justify-center rounded-full border text-xs font-semibold text-muted-foreground tabular-nums">{n}</span>
      <div className="space-y-2 pb-8">
        <p className="text-[15px] font-semibold">{title}</p>
        <div className="text-[15px] leading-relaxed text-muted-foreground">{children}</div>
      </div>
    </li>
  )
}

/** Jeden warunek rozpisany w sześciu krokach — od tego, co sprawdza GEO5, do wniosku. */
export function ConditionWalkthrough({ run, w, onReview }: { run: Run; w: Walkthrough; onReview: () => void }) {
  const contour = wallContour(run)
  const others = w.cases.filter(c => c !== w.decisive)
  return (
    <div className="@container"><div className="grid gap-10 @3xl:grid-cols-[minmax(0,1fr)_260px]">
      <ol>
        <Step n={1} title="Co sprawdza GEO5">
          <p>{w.what}</p>
          <p className="mt-1 text-xs">Stan graniczny: {w.group}</p>
        </Step>
        <Step n={2} title="Wzór na wykorzystanie">
          <p className="font-mono text-foreground"><Sym text={w.formula} /></p>
          <p>{w.formulaText[0].toLocaleUpperCase("pl") + w.formulaText.slice(1)}. Wynik powyżej 100% oznacza, że warunek nie jest spełniony.</p>
        </Step>
        <Step n={3} title="Liczby z raportu">
          {w.decisive ? <>
            <p>Decyduje przypadek o największym wykorzystaniu: <span className="font-medium text-foreground">{w.decisive.label}</span> <SourceLink runId={run.id} source={w.decisive.source} /></p>
            {w.decisive.acting != null && w.decisive.resisting != null && <ul className="mt-1 grid gap-1 sm:grid-cols-2">
              <li className="rounded-md bg-muted/50 px-3 py-1.5"><span className="text-xs">oddziaływanie</span><br /><span className="text-foreground tabular-nums"><Sym text={symbol(w.decisive.actingLabel)} /> = {fmt(w.decisive.acting, 2)} {w.decisive.unit}</span></li>
              <li className="rounded-md bg-muted/50 px-3 py-1.5"><span className="text-xs">opór / nośność</span><br /><span className="text-foreground tabular-nums"><Sym text={symbol(w.decisive.resistingLabel)} /> = {fmt(w.decisive.resisting, 2)} {w.decisive.unit}</span></li>
            </ul>}
            {others.length > 0 && <p className="mt-1 text-xs">Pozostałe przypadki: {others.map(c => `${c.label} ${pct(c.utilization)}`).join(" · ")}</p>}
          </> : w.manual || run.source === "manual" ? <p>Wartość wpisana ręcznie — bez liczb składowych z PDF.</p> : <p>Brak przypadków w odczycie raportu.</p>}
        </Step>
        <Step n={4} title="Obliczenie">
          <p className="font-mono text-foreground tabular-nums">{w.computation ? <><Sym text={w.computation} /></> : "brak danych"}</p>
          {w.geo5Verdict != null && <p className="mt-1">Werdykt GEO5: „{w.geo5Verdict ? "spełnia" : "nie spełnia"}” {w.verdictAgrees === false ? <span className="font-medium text-amber-700 dark:text-amber-400">— sprzeczny z liczbą</span> : "— zgodny z obliczeniem"}.</p>}
        </Step>
        <Step n={5} title="Ocena względem celu 75–95%">
          {w.u != null && w.band ? <div className="flex flex-wrap items-center gap-2">
            <BandPill band={w.band} />
            <span>zapas do 100%: <span className="font-medium text-foreground tabular-nums">{fmt(w.reserve)} p.p.</span></span>
            <span>· {w.targetText}</span>
            {w.rule && <span className="text-xs">(reguła {w.rule})</span>}
          </div> : <p>Brak wyniku do oceny.</p>}
        </Step>
        <Step n={6} title="Wniosek">
          <p className={cn("text-foreground", w.status === "failed" && "text-red-700 dark:text-red-400")}>{w.conclusion}</p>
        </Step>
      </ol>
      <div className="space-y-3">
        <figure className="rounded-lg border bg-muted/20 p-2 text-foreground"><MechanismPlot contour={contour.length ? contour : undefined} selected={w.key} /><figcaption className="px-1 text-xs text-muted-foreground">{contour.length ? "Przekrój z raportu" : "Przykładowy przekrój"} · mechanizm warunku</figcaption></figure>
        <Button variant="outline" size="sm" className="w-full" onClick={onReview}><FileSearch />Szczegóły odczytu i źródła</Button>
      </div>
    </div></div>
  )
}
