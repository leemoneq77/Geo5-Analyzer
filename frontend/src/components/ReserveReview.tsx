import { Section } from "./app"
import { PdfPage } from "./CommonCases"
import { Geo5Screen } from "./Geo5Screen"
import { fmt, pct, type Analysis } from "@/lib/analysis"
import { reserveReview } from "@/lib/reserveReview"
import { BANDS, bandOf, TARGET_MAX, TARGET_MIN } from "@/lib/conditions"
import type { Run } from "@/lib/types"

export function ReserveReview({ run, analysis, previousSpread }: { run: Run; analysis: Analysis; previousSpread?: number | null }) {
  const { reserves, notes, geometryContext, trials } = reserveReview(run, analysis)
  if (!analysis.satisfied) return analysis.status === "failed" && analysis.complete && reserves.length ?
    <p className="text-sm">Poniżej 75% wykorzystania są {reserves.map(row => row.name.toLocaleLowerCase("pl") + " (" + pct(row.u) + ")").join(", ")}. Zmniejszanie wymiarów lub ilości stali odłóż do wariantu, który spełnia wszystkie sprawdzenia.</p> : null
  const spread = analysis.spread
  const direction = previousSpread == null ? "" : spread < previousSpread ? "zmalała" : spread > previousSpread ? "wzrosła" : ""
  const largest = analysis.limiting.map(row => row.name).join(", ")
  const band = bandOf(analysis.max)
  return <Section title={trials.length ? "Co można zmienić w GEO5" : "Gdzie pozostał zapas"} description={run.meta.variant || run.fileName}>
    <div data-reserve-review className="space-y-4 text-sm">
      <div>
        <p>Najwyższe wykorzystanie · <strong>{largest} ({pct(analysis.max)})</strong> · {analysis.limiting.length === 1 ? "warunek spełniony" : "warunki spełnione"} · {BANDS[band].label.toLocaleLowerCase("pl")}.</p>
        <p>{band === "optimal" && <>Do górnego progu celu (95%) pozostaje {fmt(TARGET_MAX - analysis.max)} p.p. </>}
          Zapas do granicy spełnienia (100%) wynosi {fmt(100 - analysis.max)} p.p.</p>
        {analysis.inTarget === 5 && <p>Wszystkie pięć wyników mieści się w zakresie docelowym.</p>}
      </div>
      {geometryContext && <p>{geometryContext}</p>}
      {reserves.length > 0 && <div>
        <h3 className="font-semibold">Wyniki poniżej celu 75% i możliwe zmiany</h3>
        <ul className="divide-y">{reserves.map(row => <li key={row.key} data-reserve={row.key} className="py-2">
          <strong>{row.name} · {pct(row.u)}</strong> · {BANDS[row.band].label.toLocaleLowerCase("pl")} · {fmt(TARGET_MIN - row.u)} p.p. poniżej 75%.
          {notes[row.key] && <p className="mt-1 text-muted-foreground">{notes[row.key]}</p>}
          {trials.map((trial, i) => trial.forConditions.includes(row.key) &&
            <a key={trial.title} className="mt-1 block w-fit underline underline-offset-2" href={`#reserve-trial-${i}`}>{trial.title}</a>)}
        </li>)}</ul>
      </div>}
      {trials.length > 1 && <p>Każdą propozycję możesz przeliczyć w osobnej kopii wariantu. Porównanie raportów pokaże wpływ wybranej zmiany.</p>}
      {trials.map((trial, i) => <div data-reserve-trial id={`reserve-trial-${i}`} tabIndex={-1} key={trial.title} className="scroll-mt-20 space-y-2 rounded-lg border p-4">
        <h3 className="font-semibold">{trial.title}</h3>
        <p>{trial.action}</p>
        {trial.coupling && <p data-reserve-coupling className="rounded-md bg-muted px-3 py-2 font-medium">{trial.coupling}</p>}
        <p data-geo5-path="" className="border-l-2 border-primary/50 pl-2.5 font-medium">{trial.path}</p>
        <p className="text-muted-foreground">{trial.explanation} <PdfPage id={run.id} source={trial.source}/></p>
        <div className="max-w-4xl"><Geo5Screen screen={trial.field === "surchargeStart" ? "obciazenie" : trial.row ? "wymiarowanie" : "geometria"} field={trial.field} row={trial.row}/></div>
      </div>)}
      <p>Różnica między najwyższym a najniższym wynikiem {previousSpread != null && direction
        ? <>{direction} z {fmt(previousSpread)} do <strong>{fmt(spread)} p.p.</strong></>
        : previousSpread != null ? <>w obu wariantach wynosi {fmt(spread)} p.p.</> : <>wynosi {fmt(spread)} p.p.</>}{spread > 30 && " Przekracza 30 p.p., więc sprawdzenia są nierównomiernie wykorzystane."}</p>
      {trials.length > 0 && <details>
        <summary className="w-fit cursor-pointer font-medium">Skąd te wskazówki?</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
          <li><a href="https://www.finesoftware.eu/help/geo5/pl/analiza-stany-graniczne-01/" className="underline underline-offset-2" target="_blank" rel="noreferrer">Pomoc GEO5 · Obrót i przesuw</a></li>
          <li><a href="https://www.finesoftware.pl/pomoc/geo5/pl/nosnosc-01/" className="underline underline-offset-2" target="_blank" rel="noreferrer">Pomoc GEO5 · Nośność podłoża</a></li>
          <li><a href="https://www.finesoftware.eu/help/geo5/pl/wymiarowanie-sciany-01/" className="underline underline-offset-2" target="_blank" rel="noreferrer">Pomoc GEO5 · Wymiarowanie ściany</a></li>
        </ul>
      </details>}
    </div>
  </Section>
}
