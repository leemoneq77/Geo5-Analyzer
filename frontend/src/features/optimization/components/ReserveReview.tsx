import { ArrowRight, TriangleAlert } from "lucide-react"
import { Section } from "@/components/common/page"
import { PdfPage } from "@/features/iterations/components/CommonCases"
import { Geo5Screen } from "./Geo5Screen"
import { Badge } from "@/components/ui/badge"
import { fmt, pct, type Analysis } from "@/domain/assessment/analysis"
import { reserveReview } from "@/domain/optimization/reserveReview"
import { BANDS, bandOf, CONDITIONS, TARGET_MIN } from "@/domain/assessment/conditions"
import type { Run } from "@/domain/types"

/** Pierwsze zdanie na wierzchu, reszta w szczegółach. */
function splitLead(text: string): [string, string] {
  const parts = text.split(/(?<=[.!?])\s+(?=[A-ZĄĆĘŁŃÓŚŹŻ„(])/)
  return [parts[0], parts.slice(1).join(" ")]
}

export function ReserveReview({ run, analysis, previousSpread, summary = true }: {
  run: Run
  analysis: Analysis
  previousSpread?: number | null
  /** Jednowierszowe podsumowanie najwyższego wyniku. Optymalizacja pokazuje je w kafelkach. */
  summary?: boolean
}) {
  const { reserves, notes, geometryContext, trials } = reserveReview(run, analysis)
  if (!analysis.satisfied) return analysis.status === "failed" && analysis.complete && reserves.length ?
    <p className="text-sm">Poniżej 75% wykorzystania są {reserves.map(row => row.name.toLocaleLowerCase("pl") + " (" + pct(row.u) + ")").join(", ")}. Zmniejszanie wymiarów lub ilości stali odłóż do wariantu, który spełnia wszystkie sprawdzenia.</p> : null
  const spread = analysis.spread
  const direction = previousSpread == null ? "" : spread < previousSpread ? "zmalała" : spread > previousSpread ? "wzrosła" : ""
  const largest = analysis.limiting.map(row => row.name).join(", ")
  const band = bandOf(analysis.max)
  const reserveKeys = new Set(reserves.map(row => row.key))

  return <Section title={trials.length ? "Co można zmienić w GEO5" : "Gdzie pozostał zapas"}
    description={trials.length ? "Wszystkie warunki są spełnione. Poniżej propozycje oszczędności — każdą przelicz w osobnej kopii wariantu." : run.meta.variant || run.fileName}>
    <div data-reserve-review className="space-y-5 text-sm">
      {summary && <p>
        Najwyżej: <strong>{largest} {pct(analysis.max)}</strong> · {BANDS[band].label.toLocaleLowerCase("pl")} · zapas do 100%: {fmt(100 - analysis.max)} p.p.
      </p>}

      {geometryContext && <p className="flex gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2">
        <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-amber-600"/>{geometryContext}
      </p>}

      {reserves.length > 0 && <div>
        <h3 className="mb-2 font-semibold">Wyniki poniżej celu 75%</h3>
        <ul className="divide-y rounded-lg border">{reserves.map(row => {
          const links = trials.map((trial, i) => ({ trial, i })).filter(({ trial }) => trial.forConditions.includes(row.key))
          return <li key={row.key} data-reserve={row.key} className="space-y-1.5 px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <span className="min-w-40 font-semibold">{row.name}</span>
              <span className="w-16 font-semibold tabular-nums">{pct(row.u)}</span>
              <Badge variant="outline" className="tabular-nums" style={{ borderColor: BANDS[row.band].color, color: BANDS[row.band].color }}>
                {fmt(TARGET_MIN - row.u)} p.p. poniżej celu
              </Badge>
              {links.map(({ trial, i }) =>
                <a key={trial.title} href={`#reserve-trial-${i}`}
                  className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium hover:bg-accent">
                  <ArrowRight aria-hidden="true" className="size-3"/>{trial.title}
                </a>)}
            </div>
            {notes[row.key] && (links.length
              ? <details className="text-xs text-muted-foreground"><summary className="w-fit cursor-pointer">Dlaczego?</summary><p className="mt-1 max-w-prose">{notes[row.key]}</p></details>
              : <p className="max-w-prose text-xs text-muted-foreground">{notes[row.key]}</p>)}
          </li>
        })}</ul>
      </div>}

      {trials.length > 0 && <div className="grid gap-3 xl:grid-cols-2">{trials.map((trial, i) => {
        const [action, actionRest] = splitLead(trial.action)
        const [coupling, couplingRest] = trial.coupling ? splitLead(trial.coupling) : ["", ""]
        const forReserves = trial.forConditions.filter(key => reserveKeys.has(key))
        return <div data-reserve-trial id={`reserve-trial-${i}`} tabIndex={-1} key={trial.title}
          className="scroll-mt-20 space-y-2.5 rounded-lg border p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold">{trial.title}</h3>
            {forReserves.map(key => <Badge key={key} variant="secondary">{CONDITIONS[key].short}</Badge>)}
          </div>
          <p>{action}</p>
          <p data-geo5-path="" className="w-fit rounded-md bg-muted px-2.5 py-1 text-xs font-medium">{trial.path}</p>
          {coupling && <p data-reserve-coupling className="flex gap-2 text-amber-700 dark:text-amber-400">
            <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0"/>{coupling}
          </p>}
          <details className="text-muted-foreground">
            <summary className="w-fit cursor-pointer font-medium text-foreground">Szczegóły</summary>
            <div className="mt-2 space-y-2">
              {actionRest && <p>{actionRest}</p>}
              {couplingRest && <p>{couplingRest}</p>}
              <p>{trial.explanation} <PdfPage id={run.id} source={trial.source}/></p>
              <div className="max-w-4xl text-foreground"><Geo5Screen screen={trial.field === "surchargeStart" ? "obciazenie" : trial.row ? "wymiarowanie" : "geometria"} field={trial.field} row={trial.row}/></div>
            </div>
          </details>
        </div>
      })}</div>}

      {previousSpread != null && <p>Różnica między najwyższym a najniższym wynikiem {direction
        ? <>{direction} z {fmt(previousSpread)} do <strong>{fmt(spread)} p.p.</strong></>
        : <>w obu wariantach wynosi {fmt(spread)} p.p.</>}{spread > 30 && " Przekracza 30 p.p., więc sprawdzenia są nierównomiernie wykorzystane."}</p>}

      {trials.length > 0 && <details className="text-xs text-muted-foreground">
        <summary className="w-fit cursor-pointer">Skąd te wskazówki?</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li><a href="https://www.finesoftware.eu/help/geo5/pl/analiza-stany-graniczne-01/" className="underline underline-offset-2" target="_blank" rel="noreferrer">Pomoc GEO5 · Obrót i przesuw</a></li>
          <li><a href="https://www.finesoftware.pl/pomoc/geo5/pl/nosnosc-01/" className="underline underline-offset-2" target="_blank" rel="noreferrer">Pomoc GEO5 · Nośność podłoża</a></li>
          <li><a href="https://www.finesoftware.eu/help/geo5/pl/wymiarowanie-sciany-01/" className="underline underline-offset-2" target="_blank" rel="noreferrer">Pomoc GEO5 · Wymiarowanie ściany</a></li>
        </ul>
      </details>}
    </div>
  </Section>
}
