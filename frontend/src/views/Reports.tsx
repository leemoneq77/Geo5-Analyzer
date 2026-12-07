import { Copy, FilePlus2, Loader2, MoreHorizontal, PencilLine, Trash2, Upload } from "lucide-react"
import { useRef, useState } from "react"
import { NextStep, PageHeader, Section } from "@/components/app"
import { RunEditor } from "@/components/RunEditor"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { analyze, fmt, utilizations } from "@/lib/analysis"
import { MiniBars } from "@/components/visuals"
import { CONDITIONS } from "@/lib/conditions"
import { importFiles } from "@/lib/importer"
import { deletePdf } from "@/lib/pdfstore"
import { addRuns, navigate, removeRun, setActive, useActiveRun, useRuns } from "@/lib/store"
import { CONDITION_KEYS, type Run } from "@/lib/types"
import { cn } from "@/lib/utils"

export function Reports() {
  const runs = useRuns()
  const active = useActiveRun()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)
  const [editor, setEditor] = useState<{ run: Run | null } | null>(null)

  const load = async (files: FileList) => {
    setBusy(true)
    const ok = await importFiles(files)
    setBusy(false)
    if (ok.length === 1) navigate("results")
  }

  const duplicate = (run: Run) => {
    const copy = structuredClone(run)
    copy.id = crypto.randomUUID()
    copy.source = "manual"
    copy.meta.variant = `${run.meta.variant || run.fileName} (kopia)`
    copy.importedAt = new Date().toISOString()
    copy.scenario = "none"
    copy.parentId = run.id
    addRuns([copy])
    setEditor({ run: copy })
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Raporty" description="Jeden raport GEO5 = jeden wariant projektu." />

      <Section title="Dodaj wariant">
        <input ref={input} type="file" accept="application/pdf,.pdf" multiple hidden onChange={e => { if (e.target.files) void load(e.target.files); e.target.value = "" }} />
        <div className="grid gap-4 md:grid-cols-[1fr_auto]">
          <button type="button" onClick={() => input.current?.click()}
            onDragOver={e => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)}
            onDrop={e => { e.preventDefault(); e.stopPropagation(); setDrag(false); void load(e.dataTransfer.files) }}
            className={cn("flex items-center justify-center gap-3 rounded-lg border-2 border-dashed px-6 py-8 text-sm transition-colors hover:bg-muted/50", drag && "border-foreground/40 bg-muted/50")}>
            {busy ? <Loader2 className="size-5 animate-spin text-muted-foreground" /> : <Upload className="size-5 text-muted-foreground" />}
            <span className="font-medium">{busy ? "Odczytywanie raportu…" : "Przeciągnij PDF tutaj lub kliknij, aby wybrać"}</span>
          </button>
          <Button variant="outline" className="h-auto md:px-6" onClick={() => setEditor({ run: null })}><FilePlus2 />Wpisz wyniki ręcznie</Button>
        </div>
      </Section>

      {runs.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {runs.map(r => {
            const a = analyze(r)
            const parent = r.parentId ? runs.find(x => x.id === r.parentId) : null
            const lim = a.limiting[0]
            return (
              <div key={r.id} role="button" tabIndex={0} onClick={() => setActive(r.id)} onKeyDown={e => { if (e.key === "Enter") setActive(r.id) }}
                className={cn("group cursor-pointer rounded-xl border bg-card p-4 transition-colors hover:bg-muted/30", r.id === active?.id && "ring-2 ring-foreground/70")}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{r.meta.variant || r.fileName}</p>
                    <p className="truncate text-xs text-muted-foreground">{r.source === "pdf" ? "PDF" : "ręcznie"}{r.meta.date && ` · ${r.meta.date}`}{parent && ` · po „${parent.meta.variant || parent.fileName}”`}</p>
                  </div>
                  <div onClick={e => e.stopPropagation()}>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="size-7" aria-label="Akcje"><MoreHorizontal /></Button></DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => { setActive(r.id); navigate("results") }}>Pokaż wyniki</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setEditor({ run: r })}><PencilLine />Edytuj</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => duplicate(r)}><Copy />Duplikuj</DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onClick={() => { if (confirm(`Usunąć wariant „${r.meta.variant || r.fileName}”?`)) { removeRun(r.id); void deletePdf(r.id) } }}><Trash2 />Usuń</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
                <div className="my-4"><MiniBars values={utilizations(r)} height={72} /></div>
                <div className="flex justify-between gap-1.5 text-[10px] text-muted-foreground">{CONDITION_KEYS.map(k => <span key={k} className="flex-1 text-center">{CONDITIONS[k].short.slice(0, 4)}</span>)}</div>
                <div className="mt-3 flex items-center justify-between border-t pt-3 text-xs">
                  {!a.complete ? <Badge variant="outline">niekompletny</Badge> : a.satisfied ? <Badge variant="secondary">spełnia</Badge> : <Badge variant="destructive">nie spełnia</Badge>}
                  <span className="text-muted-foreground tabular-nums">{lim ? `${CONDITIONS[lim.key].short} ${fmt(lim.u)} %` : "—"} · rozrzut {fmt(a.spread)}</span>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {active && <NextStep text={<>Wybrany: <span className="font-medium text-foreground">{active.meta.variant || active.fileName}</span></>} label="Dalej: Wyniki" onClick={() => navigate("results")} />}

      {editor && <RunEditor key={editor.run?.id ?? "new"} open onOpenChange={o => { if (!o) setEditor(null) }} run={editor.run} onSaved={r => setActive(r.id)} />}
    </div>
  )
}
