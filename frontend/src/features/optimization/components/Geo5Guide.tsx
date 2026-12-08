import { ChevronDown, MousePointer2 } from "lucide-react"
import type { Geo5Instruction } from "@/domain/geo5/geo5Guide"
import { Geo5Screen } from "./Geo5Screen"

export function Geo5Guide({ steps, title = "Gdzie zmienić parametr w GEO5", expanded = false }: {
  steps: Geo5Instruction[]
  title?: string
  expanded?: boolean
}) {
  if (!steps.length) return null
  return <details open={expanded} className="geo5-guide group/guide mt-3 min-w-0 rounded-lg border bg-background text-sm">
    <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg px-3 py-2.5 font-semibold focus-visible:ring-2 focus-visible:ring-ring">
      <MousePointer2 aria-hidden="true" className="size-4 shrink-0 text-primary" />
      {title}
      <ChevronDown aria-hidden="true" className="ml-auto size-4 shrink-0 transition-transform group-open/guide:rotate-180" />
    </summary>
    <ol className="mx-3 mb-3 list-decimal space-y-3 border-t pt-3 pl-6 marker:font-semibold marker:text-muted-foreground">
      {steps.map(({ path, text, screen, row, field }, i) => <li key={i} className="min-w-0 ps-1">
        <p className="font-semibold">{path}</p>
        <p className="mt-0.5 max-w-prose leading-relaxed">{text}</p>
        {screen && steps.findIndex(item => item.screen === screen && item.row === row && item.field === field) === i &&
          <div className="mt-1.5 max-w-4xl"><Geo5Screen screen={screen} row={row} field={field} /></div>}
      </li>)}
    </ol>
  </details>
}
