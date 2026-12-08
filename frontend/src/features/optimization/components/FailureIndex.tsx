import { Section } from "@/components/common/page"
import { analyze, pct, type Analysis, type Plan } from "@/domain/assessment/analysis"
import { CONDITIONS } from "@/domain/assessment/conditions"
import { hasFailedSectionForCase } from "@/domain/report/dimensioning"
import { navigate, openSource, setActive } from "@/state/store"
import type { Run, SourceRef } from "@/domain/types"
import { wallAdvice } from "@/domain/optimization/wallAdvice"

interface FailureLink {
  name: string
  finding?: string
  detail?: string
  target?: string
  source?: SourceRef
}

function showAdvice(runId: string, target: string) {
  setActive(runId)
  navigate("optimization")
  requestAnimationFrame(() => {
    const element = document.getElementById(target)
    if (!element) return
    let details = element.closest("details")
    while (details) {
      details.open = true
      details = details.parentElement?.closest("details") ?? null
    }
    element.scrollIntoView({ block: "start" })
    element.focus({ preventScroll: true })
  })
}

export function FailureIndex({ run, analysis, plan, comparison = false }: { run: Run; analysis?: Analysis; plan: Plan; comparison?: boolean }) {
  const assessment = analysis ?? analyze(run)
  if (assessment.status !== "failed") return null
  const groups: Array<{ title: string; links: FailureLink[] }> = []
  for (const key of assessment.failedKeys) {
    const step = plan.steps.find(s => s.key === key && s.kind === "fix")
    const wall = step && wallAdvice(run, key)
    let links: FailureLink[]
    if (wall) {
      links = [wall, ...(wall.otherCases ?? [])].map((c, i) => ({
        name: c.label || "Wynik warunku", source: c.source, target: `wall-${key}-case-${i}`,
        finding: c.finding, detail: c.detail,
      }))
    } else {
      links = run.conditions[key].cases.filter(c => !c.ambiguous && c.utilization > 100 &&
        (key !== "trzon" || !hasFailedSectionForCase(c.label, assessment.failedSections))).map(c => ({
        name: c.label, source: c.source, target: step?.caseLabel === c.label ? `step-${key}` : undefined,
        detail: `Wykorzystanie wynosi ${pct(c.utilization)}.`,
      }))
      if (!links.length) {
        if (key === "trzon" && assessment.failedSections.some(item => /^Sprawdzenie (trzonu|ściany)\b/i.test(item.row))) continue
        links.push({ name: step?.caseLabel || "Wynik warunku", source: step?.source ?? run.conditions[key].source, target: step ? `step-${key}` : undefined })
      }
    }
    groups.push({ title: CONDITIONS[key].name, links })
  }
  if (assessment.failedSections.length) {
    groups.push({ title: "Przekroje konstrukcji", links: assessment.failedSections.map((item, i) => ({
      name: item.row.replace(/^Sprawdzenie /i, "") + " · " + item.scope,
      source: item.source, target: `failed-section-${i}`,
    })) })
  }
  const count = groups.reduce((sum, group) => sum + group.links.length, 0)
  const singleFinding = count === 1 ? groups[0].links[0].finding : undefined
  const title = singleFinding || (count === 1 ? `Do poprawy · ${groups[0].title}` : `Co wymaga poprawy (${count})`)
  return <Section title={<h2>{title}</h2>} description={comparison ? `Wariant po zmianie · ${run.meta.variant || run.fileName}` : undefined}>
    <div className={groups.length > 1 ? "grid gap-4 md:grid-cols-2" : undefined}>{groups.map(group => <div key={group.title}>
      {count > 1 && <h3 className="font-medium">{group.title} ({group.links.length})</h3>}
      <ul className="mt-1 space-y-1.5">{group.links.map((item, i) => <li key={i} className="flex flex-wrap items-baseline gap-x-2 text-sm">
        {item.target ? <button className="text-left underline underline-offset-2" onClick={() => showAdvice(run.id, item.target!)}>{item.name}</button> : <span>{item.name}</span>}
        {item.source && <button className="text-xs text-muted-foreground underline" aria-label={`${group.title}, ${item.name}, strona ${item.source.page}`}
          onClick={() => openSource(run.id, item.source!.page, item.source!.text)}>str. {item.source.page}</button>}
        {item.detail && <p className="w-full">{item.detail}</p>}
      </li>)}</ul>
    </div>)}</div>
    {assessment.complete && assessment.failedKeys.length === 1 && !assessment.failedSections.length &&
      <p className="mt-4 text-sm">Pozostałe cztery warunki są spełnione.</p>}
  </Section>
}
