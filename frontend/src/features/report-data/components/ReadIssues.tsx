import { ChevronDown, FileSearch } from "lucide-react"
import { Button } from "@/components/ui/button"
import { CONDITIONS } from "@/domain/assessment/conditions"
import { openSource } from "@/state/store"
import { CONDITION_KEYS, type ConditionKey, type IncompleteCase, type Issue, type Run, type SourceRef } from "@/domain/types"

const checkNames: Record<string, string> = {
  "powtórzony opis przypadku": "Do wyjaśnienia · ten sam opis pasuje do kilku wyników",
  "przekrój roboczy trzonu": "Aplikacja rozpoznała nagłówek trzonu, ale nie odczytała sprawdzenia przekroju",
  "poprawna para V_Ed/V_Rd [kN]": "Nie odczytano obu wartości do sprawdzenia ścinania (VEd i VRd w kN)",
  "poprawna para M_Ed/M_Rd [kNm]": "Nie odczytano obu wartości do sprawdzenia zginania (MEd i MRd w kNm)",
  Hact: "W odczycie brakuje siły przesuwającej (Hact)",
  Hres: "W odczycie brakuje siły utrzymującej (Hres)",
  Movr: "W odczycie brakuje momentu obracającego (Movr)",
  Mres: "W odczycie brakuje momentu utrzymującego (Mres)",
  Rd: "W odczycie brakuje nośności obliczeniowej podłoża (Rd)",
  "σ": "W odczycie brakuje naprężenia pod podstawą (σ)",
  "rozpoznano wiersz naprężenia, ale nie odczytano wartości z jednostką": "Aplikacja znalazła wiersz naprężenia, ale nie rozpoznała zapisu wartości lub jednostki",
}

const fieldNames: Record<string, string> = { surcharges: "Obciążenia naziomu", geometry: "Geometria ściany", forces: "Tabela sił" }
const plural = new Intl.PluralRules("pl")
function counted(n: number, one: string, few: string, many: string) {
  const form = plural.select(n)
  return n + " " + (form === "one" ? one : form === "few" ? few : many)
}

function caseLocation(item: IncompleteCase) {
  return item.label.split(" · ")
    .filter(part => !(part === "ścinanie" && item.missing[0]?.startsWith("poprawna para V_")) &&
      !(part === "zginanie" && item.missing[0]?.startsWith("poprawna para M_")))
    .map(part => part.replace(/^trzonu\s*[-–]\s*/i, ""))
    .join(" · ")
}

interface Location { context: string; source?: SourceRef }
interface IssueGroup { field: string; title: string; locations: Location[] }

function groupIssues(run: Run, only?: ConditionKey) {
  const groups = new Map<string, IssueGroup>()
  function add(field: string, title: string, location: Location) {
    const groupKey = field + "\n" + title
    let group = groups.get(groupKey)
    if (!group) {
      group = { field, title, locations: [] }
      groups.set(groupKey, group)
    }
    group.locations.push(location)
  }
  for (const key of only ? [only] : CONDITION_KEYS) {
    for (const item of run.conditions[key].incompleteCases ?? []) {
      const reason = item.missing.join(", ")
      const title = checkNames[reason] ?? "Niepełny lub niejednoznaczny odczyt · " + reason
      const duplicate = reason === "powtórzony opis przypadku" && run.conditions[key].cases.find(c => c.ambiguous && c.label === item.label && c.source?.page === item.source.page && c.source?.text === item.source.text)
      const context = duplicate ? `${caseLocation(item)} · ${duplicate.utilization.toLocaleString("pl-PL")}%` : caseLocation(item)
      add(CONDITIONS[key].name, title, { context, source: item.source })
    }
  }
  for (const issue of run.issues) {
    if (issue.level === "info" || (only && issue.field !== only)) continue
    const key = CONDITION_KEYS.find(k => k === issue.field)
    // Older saved runs also contain a copy of each incomplete case as plain text.
    if (key && run.conditions[key].incompleteCases?.some(item =>
      issue.message.includes(item.label + " (str. " + item.source.page + ")") &&
      item.missing.every(reason => issue.message.includes(reason)))) continue
    const field = key ? CONDITIONS[key].name : fieldNames[issue.field ?? ""] ?? "Raport"
    add(field, issueTitle(issue), { context: "", source: issue.source })
  }
  return [...groups.values()]
}

function issueTitle(issue: Issue) {
  if (/^Nie (?:odczytano|znaleziono) wyniku:/.test(issue.message)) return "Aplikacja nie znalazła wyniku tego warunku w odczytanym tekście"
  if (issue.field === "surcharges") {
    const load = issue.message.match(/^(.+), str\. \d+ — (.+) do sprawdzenia\./)
    if (load) return "Sprawdź " + load[2] + " w wierszu „" + load[1] + "”"
  }
  return issue.message
}

function PageLink({ run, source }: { run: Run; source?: SourceRef }) {
  if (!source || run.source !== "pdf") return null
  return <Button type="button" size="sm" variant="outline" className="shrink-0"
    onClick={() => openSource(run.id, source.page, source.text)}><FileSearch />Str. {source.page}</Button>
}

function IssueRow({ run, group }: { run: Run; group: IssueGroup }) {
  const { field, title, locations } = group
  const heading = <span className="block font-medium leading-snug">{title}</span>
  if (locations.length === 1) {
    const [{ context, source }] = locations
    return <div className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0 flex-1 basis-48">{heading}
        <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{[field, context].filter(Boolean).join(" · ")}</span>
      </div>
      <PageLink run={run} source={source} />
    </div>
  }
  const pages = [...new Set(locations.flatMap(l => l.source ? [l.source.page] : []))].sort((a,b) => a-b)
  return <details className="group">
    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-sm py-3 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
      <span>{heading}<span className="mt-1 block text-xs text-muted-foreground">
        {[field, counted(locations.length, "miejsce", "miejsca", "miejsc"), pages.length && "str. " + pages.join(", ")].filter(Boolean).join(" · ")}
      </span></span>
      <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground group-open:rotate-180" />
    </summary>
    <ul className="mb-3 divide-y rounded-md border bg-muted/30 px-3">
      {locations.map(({ context, source }, i) => <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-2">
        <span className="min-w-0 flex-1 basis-44">{context || source?.text || field}</span><PageLink run={run} source={source} />
      </li>)}
    </ul>
  </details>
}

export function reportIssueCount(run: Run) {
  return groupIssues(run).reduce((n, group) => n + group.locations.length, 0)
}

export function ReadIssues({ run, only }: { run: Run; only?: ConditionKey }) {
  const groups = groupIssues(run, only)
  if (!groups.length) return null
  const count = groups.reduce((n, group) => n + group.locations.length, 0)
  const heading = only ? "Do sprawdzenia w odczycie" : "Uwagi do odczytu raportu"
  return <section aria-label={heading} className="rounded-xl border bg-card px-4 py-1 text-sm sm:px-5">
    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b py-3">
      <h2 className="font-semibold">{heading}</h2>
      <span className="text-xs font-medium text-amber-700 dark:text-amber-400">{counted(count, "uwaga", "uwagi", "uwag")}</span>
    </div>
    <ul className="divide-y">{groups.map(group => <li key={group.field + group.title}><IssueRow run={run} group={group}/></li>)}</ul>
  </section>
}
