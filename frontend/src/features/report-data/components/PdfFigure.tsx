import { FileSearch, ImageOff, Loader2 } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { renderCrop } from "@/domain/report/pdf"
import { loadPdf } from "@/state/pdfstore"
import { openSource } from "@/state/store"
import type { Figure, Run } from "@/domain/types"

/** Wycinek oryginalnej strony PDF — rysunek wykonany przez GEO5, nie przez aplikację. */
export function PdfFigure({ run, figure, width = 460 }: { run: Run; figure: Figure; width?: number }) {
  const holder = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading")

  useEffect(() => {
    let cancelled = false
    setState("loading")
    const draw = async () => {
      const data = await loadPdf(run.id)
      if (cancelled) return
      if (!data || !canvas.current) { setState("missing"); return }
      const w = Math.min(width, holder.current?.clientWidth ?? width)
      await renderCrop(data, figure.page, figure.box, canvas.current, w)
      if (!cancelled) setState("ready")
    }
    void draw().catch(() => { if (!cancelled) setState("error") })
    return () => { cancelled = true }
  }, [run.id, figure, width])

  return (
    <div ref={holder} className="space-y-2">
      <div className="relative flex min-h-40 items-center justify-center overflow-hidden rounded-lg border bg-white p-2">
        {state === "loading" && <Loader2 className="absolute size-5 animate-spin text-neutral-400" />}
        {state === "missing" && <p className="flex items-center gap-2 text-sm text-neutral-500"><ImageOff className="size-4" />PDF niedostępny w tej przeglądarce</p>}
        {state === "error" && <p className="text-sm text-neutral-500">Błąd renderowania wycinka. Otwórz pełną stronę poniżej.</p>}
        <canvas ref={canvas} aria-label={figure.label} className={state === "ready" ? "max-w-full" : "hidden"} />
      </div>
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>{figure.label} · raport GEO5, str. {figure.page}</span>
        <Button variant="ghost" size="sm" onClick={() => openSource(run.id, figure.page)}><FileSearch />Strona</Button>
      </div>
    </div>
  )
}
