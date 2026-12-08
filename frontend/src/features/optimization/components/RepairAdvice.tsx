import type { ReactNode } from "react"
import type { PlanStep } from "@/domain/assessment/analysis"
import { dimensioningRow } from "@/domain/report/dimensioning"
import { dimensioningAdvice } from "@/domain/optimization/dimensioningAdvice"
import { geo5Guide } from "@/domain/geo5/geo5Guide"
import { wallAdvice, type WallOption } from "@/domain/optimization/wallAdvice"
import { openSource } from "@/state/store"
import type { Run, SourceRef } from "@/domain/types"
import { Geo5Guide } from "./Geo5Guide"
import { Geo5Screen } from "./Geo5Screen"
import { Section } from "@/components/common/page"

type FailedSection = NonNullable<Run["failedDimensioningRows"]>[number]

function ReportPage({ id, source, label }: { id: string; source: SourceRef; label?: string }) {
  return <button type="button" className="whitespace-nowrap text-xs underline underline-offset-2"
    aria-label={label} onClick={() => openSource(id, source.page, source.text)}>str. {source.page}</button>
}

function References({ sources }: { sources: {title: string; url: string}[] }) {
  return <details className="text-xs text-muted-foreground">
    <summary className="w-fit cursor-pointer">Podstawa wskazówek</summary>
    <ul className="mt-1.5 space-y-1">{sources.map(s =>
      <li key={s.url}><a className="underline" href={s.url} target="_blank" rel="noreferrer">{s.title}</a></li>)}</ul>
  </details>
}

function Geo5Path({ path }: { path?: string }) {
  return path ? <p data-geo5-path="" className="border-l-2 border-primary/50 pl-2.5 text-sm font-medium leading-relaxed">{path}</p> : null
}

function SectionFindings({ run, item }: { run: Run; item: FailedSection }) {
  return <div className="space-y-2">{/trzonu.*zbrojenie/i.test(item.row) && !/pionow|poziom/i.test(item.row) &&
    <p className="text-xs text-muted-foreground">Raport nie podaje kierunku prętów dla tego wiersza.</p>}
    <ul className="space-y-3">{dimensioningAdvice(item).map((finding, i) =>
    <li key={i} data-geo5-operation={item.row} className="space-y-1.5">
      <p className="text-sm">{finding.reason}{" "}{finding.sources.map(src =>
        <span className="mr-1" key={src.page}><ReportPage id={run.id} source={src}/></span>)}</p>
      <Geo5Path path={finding.path}/>
      <p className="text-sm leading-relaxed">{finding.action}</p>
      {finding.setup && <p className="text-sm">{finding.setup.text}{" "}{finding.setup.sources.map(src =>
        <span className="mr-1" key={src.page}><ReportPage id={run.id} source={src} label={`Parametry przekroju, strona ${src.page}`}/></span>)}</p>}
      {finding.help && <p className="max-w-prose text-sm text-muted-foreground">{finding.help.text}{" "}
        <a className="underline underline-offset-2" href={finding.help.url} target="_blank" rel="noreferrer">{finding.help.title}</a></p>}
    </li>)}</ul></div>
}

export function FailedSections({ run, action }: { run: Run; action?: ReactNode }) {
  if (!run.failedDimensioningRows?.length) return null
  return <Section title={<h2>Niespełnione przekroje według PDF</h2>} action={action}>
    <ul className="divide-y">{run.failedDimensioningRows.map((item, index) =>
      <li key={item.scope + item.row} data-dimensioning-row={item.row} id={`failed-section-${index}`} tabIndex={-1} className="scroll-mt-16 space-y-2 py-4 first:pt-0">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h3 className="font-semibold">{item.row}</h3>
          <span className="space-x-2 text-xs text-muted-foreground"><span>{item.scope}</span>
            <ReportPage id={run.id} source={item.source} label={`${item.row}, werdykt na stronie ${item.source.page}`}/></span>
        </div>
        <SectionFindings run={run} item={item}/>
        <div className="max-w-4xl"><Geo5Screen screen="wymiarowanie" row={item.row}/></div>
      </li>)}</ul>
    <References sources={[{title:"GEO5 · Wymiarowanie trzonu, odsadzek i żeber", url:"https://www.finesoftware.eu/help/geo5/en/dimensioning-01/"},
      {title:"GEO5 · Siły w przekrojach ściany i fundamentu", url:"https://www.finesoftware.eu/help/geo5/en/wall-dimensioning-01/"}]}/>
  </Section>
}

function WallOperation({ option, preview }: { option: WallOption; preview?: boolean }) {
  return <div data-geo5-operation={option.title} className="min-w-0 space-y-1.5">
    <Geo5Path path={option.path}/>
    <p className="whitespace-pre-line text-sm leading-relaxed">{option.text}</p>
    {!preview && option.screen && <div className="max-w-4xl"><Geo5Screen screen={option.screen} field={option.screenField}/></div>}
  </div>
}

export function TrialAdvice({ run, step, expanded = false, preview = false }: { run: Run; step: PlanStep; expanded?: boolean; preview?: boolean }) {
  const wall = step.kind === "fix" ? wallAdvice(run, step.key) : null
  if (wall) {
    return <div data-wall-advice={step.key} id={preview ? undefined : `wall-${step.key}-case-0`} tabIndex={-1} className="scroll-mt-16 space-y-2">
      <p className="text-sm text-muted-foreground">{wall.basis}{" "}{wall.source && <ReportPage id={run.id} source={wall.source}/>}</p>
      <ul className="divide-y">{wall.options.map(option => <li key={option.title} className="py-2">
        <details><summary className="cursor-pointer font-medium">{option.title}</summary>
          <div className="mt-2"><WallOperation option={option} preview={preview}/></div>
        </details>
      </li>)}</ul>
      {!preview && !!wall.otherCases?.length && <details className="rounded-md border px-3 py-2 text-sm">
        <summary className="cursor-pointer font-medium">Pozostałe niespełnione przypadki ({wall.otherCases.length})</summary>
        <ul className="mt-2 divide-y">{wall.otherCases.map((other, i) =>
          <li key={i} id={`wall-${step.key}-case-${i + 1}`} tabIndex={-1} className="scroll-mt-16 space-y-2 py-2">
            <p>{other.basis}{" "}{other.source && <ReportPage id={run.id} source={other.source}/>}</p>
            {other.options.map(o => <details key={o.title}>
              <summary className="cursor-pointer font-medium">{o.title}</summary>
              <WallOperation option={o}/>
            </details>)}
          </li>)}</ul>
      </details>}
      {!preview && <References sources={wall.sources}/>}
    </div>
  }
  if (step.kind === "fix" && step.key !== "trzon") return <p className="text-sm">{step.why} Dane dla tego warunku są niepełne lub rozbieżne. Na ich podstawie trudno wybrać wymiar do zmiany.</p>
  const name = step.key === "trzon" && step.kind === "fix" && dimensioningRow(step.caseLabel ?? "")
  const index = name ? run.failedDimensioningRows?.findIndex(item => item.row === name && step.caseLabel?.startsWith(item.scope + " · ")) : undefined
  const item = index != null && index >= 0 ? run.failedDimensioningRows?.[index] : undefined
  const instructions = geo5Guide(step)
  const operation = !item && instructions[0]
  return <>
    <p className="text-sm">{step.why}{" "}{step.source && <ReportPage id={run.id} source={step.source}/>}</p>
    {item ? preview ? <SectionFindings run={run} item={item}/> :
      <a className="text-sm underline" href={`#failed-section-${index}`}>Zobacz przyczynę i możliwą zmianę dla tego przekroju</a> :
      operation ? <div data-geo5-operation={step.element} className="space-y-1.5">
        <Geo5Path path={operation.path}/>
        <p className="whitespace-pre-line text-sm leading-relaxed">{operation.text}</p>
        {!preview && operation.screen && <div className="max-w-4xl"><Geo5Screen screen={operation.screen} row={operation.row} field={operation.field}/></div>}
      </div> : <p>{step.action}</p>}
    {item && !preview && <Geo5Guide steps={[{path:`Tryby → Wymiarowanie → Miejsce wymiarowania → ${item.row}`, text:"", row:item.row, screen:"wymiarowanie"}]} expanded={expanded}/>}
  </>
}
