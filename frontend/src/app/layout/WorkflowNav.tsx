import { ArrowLeft, ArrowRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { WORKFLOW } from "@/app/navigation"
import { navigate, type ViewId } from "@/state/store"

/** Pasek „poprzedni / następny krok” na dole strony przepływu pracy. */
export function WorkflowNav({ current, nextHint }: { current: ViewId; nextHint?: string }) {
  const i = WORKFLOW.findIndex(e => e.id === current)
  if (i < 0) return null
  const prev = WORKFLOW[i - 1], next = WORKFLOW[i + 1]
  return (
    <nav aria-label="Kroki pracy" className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t pt-8">
      {prev ? <Button variant="ghost" onClick={() => navigate(prev.id)}><ArrowLeft />{prev.step}. {prev.label}</Button> : <span />}
      {next && <div className="flex flex-wrap items-center gap-3">
        {nextHint && <span className="text-sm text-muted-foreground">{nextHint}</span>}
        <Button onClick={() => navigate(next.id)}>Dalej: {next.step}. {next.label}<ArrowRight /></Button>
      </div>}
    </nav>
  )
}
