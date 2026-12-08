import { ArrowRight, Copy, FilePlus2, Loader2, MoreHorizontal, PencilLine, RotateCcw, ShieldCheck, Trash2, Upload } from "lucide-react"
import { useRef, useState } from "react"
import { PageHeader } from "@/components/common/page"
import { PageTabs, TabIntro } from "@/components/common/PageTabs"
import { BandPill } from "@/components/common/status"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { WorkflowNav } from "@/app/layout/WorkflowNav"
import { WORKFLOW } from "@/app/navigation"
import { analyze, analysisStatusLabel, fmt } from "@/domain/assessment/analysis"
import { BANDS, bandOf, CONDITIONS } from "@/domain/assessment/conditions"
import { iterationChain, runName } from "@/domain/iterations/progress"
import { CONDITION_KEYS, type Run } from "@/domain/types"
import { importFiles } from "@/state/importer"
import { deletePdf } from "@/state/pdfstore"
import { navigate, removeRun, setActive, useActiveRun, useRuns, useSubTab } from "@/state/store"
import { cn } from "@/lib/utils"
import { RunEditor } from "./components/RunEditor"

/** Pięć kroków pracy z pętlą „zmiana w GEO5 → kolejny raport”. */
function WorkflowGuide() {
  return (
    <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5" aria-label="Przepływ pracy">
      {WORKFLOW.map((e, i) => (
        <li key={e.id}>
          <button type="button" onClick={() => navigate(e.id)} className="group flex h-full w-full flex-col gap-3 rounded-xl border bg-card px-5 py-6 text-left transition-colors hover:bg-muted/40">
            <span className="flex items-center justify-between">
              <span className="flex size-7 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{e.step}</span>
              <e.icon className="size-4 text-muted-foreground" />
            </span>
            <span className="font-semibold">{e.label}</span>
            <span className="text-sm leading-relaxed text-muted-foreground">{[
              "Wczytaj raport PDF wygenerowany w GEO5 (moduł Ściana kątowa).",
              "Sprawdź, co program odczytał: geometria, grunty, woda, obciążenia, wyniki.",
              "Zobacz pięć warunków nośności krok po kroku, na liczbach z raportu.",
              "Dostań kolejność zmian w GEO5 i informację, co każda poprawi.",
              "Przelicz w GEO5, wczytaj kolejny raport i śledź postęp na wykresie.",
            ][i]}</span>
            {i === WORKFLOW.length - 1 && <span className="mt-auto inline-flex items-center gap-1 text-xs font-medium text-muted-foreground"><RotateCcw className="size-3" />powtarzaj kroki 4–5</span>}
          </button>
        </li>
      ))}
    </ol>
  )
}

function UtilCell({ u }: { u: number | undefined }) {
  if (u == null) return <span className="text-muted-foreground">—</span>
  const band = bandOf(u)
  return <span className="inline-flex items-center gap-1.5 tabular-nums" title={BANDS[band].label}>
    <span className="size-2 rounded-full" style={{ background: BANDS[band].color }} aria-hidden="true" />{fmt(u)}%
  </span>
}

function ReportRow({ run, runs, active, onEdit, onDerive }: { run: Run; runs: Run[]; active: boolean; onEdit: () => void; onDerive: () => void }) {
  const a = analyze(run)
  const chain = iterationChain(runs, run.id)
  const position = chain.findIndex(r => r.id === run.id) + 1
  const u = Object.fromEntries(a.rows.map(r => [r.key, r.u]))
  const open = () => { setActive(run.id); navigate("assessment") }
  return (
    <TableRow data-state={active ? "selected" : undefined} className="cursor-pointer" onClick={open}>
      <TableCell className="max-w-[260px]">
        <p className="truncate font-medium">{runName(run)}</p>
        <p className="truncate text-xs text-muted-foreground">
          {run.source === "pdf" ? `PDF · ${run.pageCount} str.` : "wpis ręczny"}{run.meta.date && ` · ${run.meta.date}`}
          {chain.length > 1 && ` · iteracja ${position} z ${chain.length}`}
        </p>
      </TableCell>
      {CONDITION_KEYS.map(k => <TableCell key={k} className="text-right"><UtilCell u={u[k]} /></TableCell>)}
      <TableCell>
        <Badge variant={a.status === "failed" ? "destructive" : a.status === "passed" ? "secondary" : "outline"}>{analysisStatusLabel[a.status]}</Badge>
      </TableCell>
      <TableCell className="text-right tabular-nums">{a.inTarget}/5</TableCell>
      <TableCell onClick={e => e.stopPropagation()} className="w-10">
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="size-7" aria-label={`Akcje: ${runName(run)}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={open}><ArrowRight />Oceń warunki</DropdownMenuItem>
            <DropdownMenuItem onClick={() => { setActive(run.id); navigate("data") }}>Pokaż dane z raportu</DropdownMenuItem>
            <DropdownMenuItem onClick={onEdit}><PencilLine />Edytuj</DropdownMenuItem>
            <DropdownMenuItem onClick={onDerive}><Copy />Nowy wariant na podstawie</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={() => { if (confirm(`Usunąć raport „${runName(run)}”? Tej operacji nie można cofnąć.`)) { if (removeRun(run.id)) void deletePdf(run.id) } }}><Trash2 />Usuń</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </TableCell>
    </TableRow>
  )
}

const TABS = ["lista", "wczytaj", "jak-pracowac"] as const

export function ReportsPage() {
  const runs = useRuns()
  const active = useActiveRun()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)
  const [editor, setEditor] = useState<{ run: Run | null; base?: Run } | null>(null)
  const empty = runs.length === 0

  const [tab, setTab] = useSubTab(TABS, "lista")

  const load = async (files: FileList) => {
    setBusy(true)
    const ok = await importFiles(files)
    setBusy(false)
    if (ok.length === 1) navigate("data")
    else if (ok.length) setTab("lista")
  }

  const uploader = (
    <section aria-label="Wczytaj raport" className="space-y-4">
      <input ref={input} type="file" accept="application/pdf,.pdf" multiple hidden onChange={e => { if (e.target.files) void load(e.target.files); e.target.value = "" }} />
      <div className="grid gap-4 md:grid-cols-[1fr_auto]">
        <button type="button" onClick={() => input.current?.click()}
          onDragOver={e => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)}
          onDrop={e => { e.preventDefault(); e.stopPropagation(); setDrag(false); void load(e.dataTransfer.files) }}
          className={cn("flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-8 py-16 text-sm transition-colors hover:bg-muted/50", drag && "border-foreground/40 bg-muted/50")}>
          {busy ? <Loader2 className="size-7 animate-spin text-muted-foreground" /> : <Upload className="size-7 text-muted-foreground" />}
          <span className="text-lg font-medium">{busy ? "Odczytywanie raportu…" : "Przeciągnij raport PDF z GEO5 lub kliknij, aby wybrać"}</span>
          <span className="text-muted-foreground">Możesz wybrać kilka plików naraz. Kolejne iteracje dodasz w kroku 5.</span>
        </button>
        <Button variant="outline" className="h-auto py-4 md:px-8" onClick={() => setEditor({ run: null })}><FilePlus2 />Wpisz wyniki ręcznie</Button>
      </div>
      <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><ShieldCheck className="size-4" />Pliki zostają w tej przeglądarce. Aplikacja działa offline i niczego nie wysyła.</p>
    </section>
  )

  const list = (
    <section className="space-y-5">
      <TabIntro title={<>Wczytane raporty <span className="font-normal text-muted-foreground">({runs.length})</span></>}
        action={<Button variant="outline" onClick={() => setTab("wczytaj")}><Upload />Wczytaj kolejne</Button>}>
        Kliknij wiersz, aby ocenić raport. Kolumny pokazują wykorzystanie warunków; „W celu” to liczba warunków w zakresie 75–95%.
      </TabIntro>
      <div className="rounded-xl border bg-card px-2 py-2">
        <Table className="[&_td]:py-3.5 [&_th]:h-12">
          <TableHeader>
            <TableRow>
              <TableHead>Raport</TableHead>
              {CONDITION_KEYS.map(k => <TableHead key={k} className="text-right">{CONDITIONS[k].short}</TableHead>)}
              <TableHead>Ocena</TableHead>
              <TableHead className="text-right">W celu</TableHead>
              <TableHead><span className="sr-only">Akcje</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {runs.map(r => <ReportRow key={r.id} run={r} runs={runs} active={r.id === active?.id}
              onEdit={() => setEditor({ run: r })} onDerive={() => setEditor({ run: null, base: r })} />)}
          </TableBody>
        </Table>
      </div>
      <div className="flex flex-wrap gap-2">{(["strong", "moderate", "optimal", "near", "fail"] as const).map(b => <BandPill key={b} band={b} />)}</div>
    </section>
  )

  return (
    <div className="space-y-10">
      <PageHeader eyebrow="Krok 1 z 5" title={empty ? "Optymalizacja ściany kątowej na podstawie raportów GEO5" : "Raporty GEO5"}
        description="Każdy raport PDF z GEO5 to jeden wariant ściany. Program odczytuje z niego liczby, ocenia pięć warunków nośności i podpowiada kolejną zmianę. Celem jest wykorzystanie każdego warunku w zakresie 75–95%." />

      {empty ? <>
        <WorkflowGuide />
        {uploader}
      </> : <PageTabs label="Raporty" value={tab} onChange={setTab} tabs={[
        { id: "lista", label: "Wczytane raporty", badge: runs.length },
        { id: "wczytaj", label: "Wczytaj raporty" },
        { id: "jak-pracowac", label: "Jak pracować" },
      ]}>
        {tab === "lista" && list}
        {tab === "wczytaj" && uploader}
        {tab === "jak-pracowac" && <>
          <TabIntro title="Pięć kroków pracy">Kroki 4 i 5 powtarzasz, aż wszystkie warunki trafią do zakresu 75–95%. Kliknij krok, aby do niego przejść.</TabIntro>
          <WorkflowGuide />
        </>}
      </PageTabs>}

      {active && <WorkflowNav current="start" nextHint={`Wybrany raport: ${runName(active)}`} />}

      {editor && <RunEditor key={editor.run?.id ?? "new"} open onOpenChange={o => { if (!o) setEditor(null) }} run={editor.run} base={editor.base} onSaved={r => setActive(r.id)} />}
    </div>
  )
}
