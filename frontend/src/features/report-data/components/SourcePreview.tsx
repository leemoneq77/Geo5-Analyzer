import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { renderPage } from "@/domain/report/pdf"
import { loadPdf } from "@/state/pdfstore"
import { closeSource, useStore } from "@/state/store"

/** Podgląd strony źródłowej raportu dla odczytanej liczby (M3B). */
export function SourcePreview() {
  const preview = useStore(s => s.preview)
  const run = useStore(s => s.runs.find(r => r.id === s.preview?.runId))
  const canvas = useRef<HTMLCanvasElement>(null)
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(0)
  const [state, setState] = useState<"loading" | "ready" | "missing">("loading")
  const [opened, setOpened] = useState<typeof preview>(null)

  if (preview !== opened) {
    setOpened(preview)
    if (preview) { setPage(preview.page); setPages(0); setState("loading") }
  }

  useEffect(() => {
    if (!preview) return
    let cancelled = false
    const draw = async () => {
      const data = await loadPdf(preview.runId)
      if (cancelled) return
      if (!data || !canvas.current) { setState("missing"); return }
      const n = await renderPage(data, page, canvas.current, 680)
      if (!cancelled) { setPages(n); setState("ready") }
    }
    // Canvas pojawia się po otwarciu okna — rysujemy w następnej klatce.
    const id = requestAnimationFrame(() => void draw().catch(() => { if (!cancelled) setState("missing") }))
    return () => { cancelled = true; cancelAnimationFrame(id) }
  }, [preview, page])

  return (
    <Dialog open={!!preview} onOpenChange={o => { if (!o) closeSource() }}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-4 sm:max-w-[760px]">
        <DialogHeader>
          <DialogTitle>Strona {page}{pages ? ` z ${pages}` : ""} · {run?.fileName}</DialogTitle>
          <DialogDescription className="font-mono text-xs">{preview?.text ? `Cytat ze str. ${preview.page}: „${preview.text}”` : "Źródło odczytanej wartości"}</DialogDescription>
        </DialogHeader>
        <div className="relative min-h-[300px] flex-1 overflow-auto rounded-md border bg-white p-4">
          {state === "loading" && <div className="absolute inset-0 grid place-items-center text-neutral-500"><Loader2 className="size-5 animate-spin" /></div>}
          {state === "missing" && <p className="py-16 text-center text-sm text-neutral-500">Plik PDF nie jest dostępny w tej przeglądarce — wczytaj raport ponownie.</p>}
          <canvas key={`${preview?.runId}-${page}`} ref={canvas} className={`mx-auto ${state !== "ready" ? "hidden" : ""}`} />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => { setState("loading"); setPage(p => p - 1) }}><ChevronLeft />Poprzednia</Button>
          <Button variant="outline" size="sm" disabled={state !== "ready" || !pages || page >= pages} onClick={() => { setState("loading"); setPage(p => p + 1) }}>Następna<ChevronRight /></Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
