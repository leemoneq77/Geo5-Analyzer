import { FileText } from "lucide-react"
import { Fragment } from "react"
import { openSource } from "@/state/store"
import type { SourceRef } from "@/domain/types"
import { cn } from "@/lib/utils"

/** Odnośnik do strony raportu PDF, z której pochodzi liczba. */
export function SourceLink({ runId, source, className }: { runId: string; source?: SourceRef | null; className?: string }) {
  if (!source) return null
  return (
    <button type="button" onClick={() => openSource(runId, source.page, source.text)} title={source.text}
      className={cn("inline-flex items-center gap-1 rounded px-1 text-xs whitespace-nowrap text-muted-foreground underline-offset-2 hover:bg-muted hover:text-foreground hover:underline", className)}>
      <FileText className="size-3" aria-hidden="true" />str. {source.page}
    </button>
  )
}

/** Symbol z indeksem dolnym: „H_act” → H<sub>act</sub>, „M_Ed” → M<sub>Ed</sub>. */
export function Sym({ text }: { text: string }) {
  const parts = text.split(/(\b[A-Za-zσ]+_[A-Za-z0-9]+\b)/u)
  return <>{parts.map((part, i) => {
    const m = /^([A-Za-zσ]+)_([A-Za-z0-9]+)$/u.exec(part)
    return m ? <Fragment key={i}><i>{m[1]}</i><sub>{m[2]}</sub></Fragment> : <Fragment key={i}>{part}</Fragment>
  })}</>
}
