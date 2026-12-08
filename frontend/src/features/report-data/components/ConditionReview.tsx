import { CaseExplanation } from "./CaseExplanation"
import { ReadReview, type ReviewSelection } from "./ReadReview"
import { Geo5Guide } from "@/features/optimization/components/Geo5Guide"
import { analyze } from "@/domain/assessment/analysis"
import { geo5Verification } from "@/domain/geo5/geo5Guide"
import type { Run } from "@/domain/types"

export type { ReviewSelection }

/** Okno „Sprawdź odczyt”: wszystkie przypadki warunku z odnośnikami do PDF i wyjaśnieniem rozbieżności. */
export function ConditionReview({ run, selection, onSelect }: { run: Run; selection: ReviewSelection; onSelect: (s: ReviewSelection) => void }) {
  return <ReadReview run={run} selection={selection} onSelect={onSelect}
    explanation={selection && selection !== "overview" ? <>
      <Geo5Guide key={selection} title="Co wymaga wyjaśnienia" steps={geo5Verification(run, selection, analyze(run))} />
      <CaseExplanation run={run} conditionKey={selection} />
    </> : undefined} />
}
